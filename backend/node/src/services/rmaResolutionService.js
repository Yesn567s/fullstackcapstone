// src/services/rmaResolutionService.js
// Penyelesaian klaim RMA saat stok bahan kurang (Credit Note / Replacement).
const db = require('../config/db');
const { evaluateOrderMaterialSufficiency } = require('./materialShortageService');

/**
 * Stok real-time untuk modal approve RMA:
 * saldo konsinyasi customer per material PO + offcut internal yang cocok.
 */
async function getRmaStockContext(rmaId) {
  const [[rma]] = await db.execute(
    `SELECT r.id, r.order_id, r.customer_id, r.claim_reason, r.credit_note_amount,
            o.order_number, oi.material_id, oi.unit_price, m.material_name,
            oi.finished_length_mm, oi.finished_width_mm
     FROM rma_requests r
     JOIN orders o ON o.id = r.order_id
     LEFT JOIN order_items oi ON oi.order_id = r.order_id
     LEFT JOIN materials m ON m.id = oi.material_id
     WHERE r.id = ?
     LIMIT 1`,
    [rmaId],
  );
  if (!rma) throw Object.assign(new Error('Tiket RMA tidak ditemukan.'), { statusCode: 404 });

  const [consignment] = await db.execute(
    `SELECT m.material_name, COALESCE(SUM(cr.remaining_quantity), 0) AS balance
     FROM consignment_receipts cr
     JOIN materials m ON m.id = cr.material_id
     WHERE cr.customer_id = ? AND cr.remaining_quantity > 0
     GROUP BY cr.material_id, m.material_name`,
    [rma.customer_id],
  );

  const [offcuts] = await db.execute(
    `SELECT o.id, o.length_mm, o.width_mm, o.grain_orientation, m.material_name
     FROM offcuts o
     JOIN materials m ON m.id = o.material_id
     WHERE o.status = 'available'
       AND (o.customer_id = ? OR o.customer_id IS NULL)
       AND o.material_id = COALESCE(?, o.material_id)
     ORDER BY o.length_mm * o.width_mm DESC`,
    [rma.customer_id, rma.material_id],
  );

  return { rma, consignment, offcuts };
}

/**
 * Selesaikan RMA yang sudah di-acknowledge dengan salah satu opsi:
 * - material_source = 'internal_offcut'  -> kunci offcut + cutting job pengganti (consignment tidak berkurang)
 * - material_source = 'customer_consignment' -> catat consignment_usage usage_type='rma_replacement'
 * - material_source = 'company_expense'  -> cutting job pengganti, bahan tanggungan pabrik
 * - resolution_type = 'credit_note'      -> nilai cacat -> invoices.credit_note_deduction
 */
async function resolveRma(rmaId, { resolution_type: resolutionType, material_source: materialSource, admin_notes: adminNotes }) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [[rma]] = await connection.execute(
      `SELECT r.*, o.order_number, o.total_order_value
       FROM rma_requests r JOIN orders o ON o.id = r.order_id
       WHERE r.id = ? FOR UPDATE`,
      [rmaId],
    );
    if (!rma) throw Object.assign(new Error('Tiket RMA tidak ditemukan.'), { statusCode: 404 });
    if (rma.verification_status !== 'verified') {
      throw Object.assign(
        new Error('RMA harus di-acknowledge (verified) sebelum diselesaikan.'),
        { statusCode: 409 },
      );
    }
    if (rma.resolution_type) {
      throw Object.assign(
        new Error('RMA ini sudah memiliki penanganan retur.'),
        { statusCode: 409 },
      );
    }

    // Nilai barang cacat: defect_quantity dari claim_reason (ditulis customerController)
    // dikali unit_price item pertama PO.
    const qtyMatch = /\[defect_quantity:\s*(\d+)\]/.exec(rma.claim_reason || '');
    const qtyDefect = qtyMatch ? Number(qtyMatch[1]) : 1;

    // Nilai barang cacat: qty_defect * unit_price item pertama PO.
    const [[item]] = await connection.execute(
      'SELECT unit_price FROM order_items WHERE order_id = ? ORDER BY id ASC LIMIT 1',
      [rma.order_id],
    );
    const unitPrice = Number(item?.unit_price || 0);
    const creditNoteAmount = Math.round(unitPrice * qtyDefect * 100) / 100;

    if (resolutionType === 'credit_note') {
      // Opsi Credit Note: potong tagihan invoice PO terkait.
      await connection.execute(
        `UPDATE invoices
         SET credit_note_deduction = credit_note_deduction + ?
         WHERE order_id = ?`,
        [creditNoteAmount, rma.order_id],
      );
      await connection.execute(
        `UPDATE invoices
         SET status = CASE
             WHEN total_amount - paid_amount - credit_note_deduction <= 0 THEN 'paid'
             WHEN paid_amount > 0 OR credit_note_deduction > 0 THEN 'partially_paid'
             ELSE status END
         WHERE order_id = ?`,
        [rma.order_id],
      );
      await connection.execute(
        `UPDATE rma_requests
         SET resolution_type = 'credit_note', material_source = 'none',
             action_type = 'credit_note', credit_note_amount = ?
         WHERE id = ?`,
        [creditNoteAmount, rmaId],
      );
    } else {
      // Opsi Replacement: buat cutting job pengganti + PO pengganti terpisah (nomor RMA, qty cacat).
      const [[orderItem]] = await connection.execute(
        `SELECT oi.material_id, oi.drawer_type_code,
                oi.finished_length_mm, oi.finished_width_mm, oi.finished_height_mm,
                m.default_length_mm, m.default_width_mm
         FROM order_items oi LEFT JOIN materials m ON m.id = oi.material_id
         WHERE oi.order_id = ? ORDER BY oi.id ASC LIMIT 1`,
        [rma.order_id],
      );
      if (!orderItem) {
        throw Object.assign(new Error('PO asli belum memiliki item untuk produksi ulang.'), { statusCode: 409 });
      }
      let materialId = orderItem?.material_id;
      let sheetLen = Number(orderItem?.default_length_mm) || 2440;
      let sheetWid = Number(orderItem?.default_width_mm) || 1220;
      if (!materialId) {
        const [[fb]] = await connection.execute(
          'SELECT id, default_length_mm, default_width_mm FROM materials ORDER BY id ASC LIMIT 1',
        );
        materialId = fb?.id;
        sheetLen = Number(fb?.default_length_mm) || 2440;
        sheetWid = Number(fb?.default_width_mm) || 1220;
      }
      if (!materialId) {
        throw Object.assign(new Error('Material tersedia tidak ditemukan.'), { statusCode: 409 });
      }

      // PO pengganti sendiri agar surat jalan pengganti memakai nomor RMA & qty klaim customer.
      const replacementOrderNumber = `ORD-${rma.rma_number}`.slice(0, 50);
      const [replacementOrderRes] = await connection.execute(
        `INSERT INTO orders (
           order_number, customer_id, po_number, order_date, top_days,
           total_order_value, required_dp_percent, negotiation_round, notes, status,
           po_category, parent_order_id
         ) VALUES (?, ?, ?, CURDATE(), 0, 0.00, 0.00, 1, ?, 'in_production', 'rma_replacement', ?)`,
        [
          replacementOrderNumber,
          rma.customer_id,
          rma.rma_number,
          `Surat jalan pengganti untuk ${rma.rma_number} (PO asli ${rma.order_number}).`,
          rma.order_id,
        ],
      );
      const replacementOrderId = replacementOrderRes.insertId;
      await connection.execute(
        `INSERT INTO order_items (
           order_id, material_id, drawer_type_code,
           finished_length_mm, finished_width_mm, finished_height_mm, quantity, unit_price
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.00)`,
        [
          replacementOrderId,
          materialId,
          orderItem.drawer_type_code,
          orderItem.finished_length_mm,
          orderItem.finished_width_mm,
          orderItem.finished_height_mm,
          qtyDefect,
        ],
      );

      const jobNumber = `CJ-RMA-${rmaId}-${String(Date.now()).slice(-4)}`;
      await connection.execute(
        `INSERT INTO cutting_jobs (
           order_id, material_id, job_number, source_type,
           source_sheet_length, source_sheet_width,
           kerf_thickness_mm, dovetail_allowance_mm,
           yield_rate_percent, waste_rate_percent, operator_id, status
         ) VALUES (?, ?, ?, 'full_sheet', ?, ?, 3.00, 4.00, 0.00, 0.00, NULL, 'pending')`,
        [replacementOrderId, materialId, jobNumber, sheetLen, sheetWid],
      );

      let source = 'company_expense';
      if (materialSource === 'internal_offcut') {
        // Kunci satu offcut terbesar yang cocok untuk job ini.
        const [[offcut]] = await connection.execute(
          `SELECT id FROM offcuts
           WHERE material_id = ? AND status = 'available'
             AND (customer_id = ? OR customer_id IS NULL)
           ORDER BY length_mm * width_mm DESC LIMIT 1`,
          [materialId, rma.customer_id],
        );
        if (!offcut) {
          throw Object.assign(
            new Error('Tidak ada offcut internal yang cocok. Gunakan opsi tanggungan pabrik atau credit note.'),
            { statusCode: 409 },
          );
        }
        await connection.execute(
          `UPDATE offcuts SET status = 'reserved', allocated_to_rma_id = ? WHERE id = ?`,
          [rmaId, offcut.id],
        );
        source = 'internal_offcut';
      } else if (materialSource === 'customer_consignment') {
        // Kurangi saldo konsinyasi batch dengan saldo > 0.
        const [[receipt]] = await connection.execute(
          `SELECT id, remaining_quantity FROM consignment_receipts
           WHERE customer_id = ? AND material_id = ? AND remaining_quantity > 0
           ORDER BY received_date ASC LIMIT 1 FOR UPDATE`,
          [rma.customer_id, materialId],
        );
        if (!receipt || Number(receipt.remaining_quantity) < qtyDefect) {
          throw Object.assign(
            new Error('Saldo konsinyasi customer tidak mencukupi untuk replacement.'),
            { statusCode: 409 },
          );
        }
        await connection.execute(
          `UPDATE consignment_receipts SET remaining_quantity = remaining_quantity - ? WHERE id = ?`,
          [qtyDefect, receipt.id],
        );
        await connection.execute(
          `INSERT INTO consignment_usage
             (consignment_receipt_id, order_id, used_quantity, usage_type, rma_request_id)
           VALUES (?, ?, ?, 'rma_replacement', ?)`,
          [receipt.id, replacementOrderId, qtyDefect, rmaId],
        );
        source = 'customer_consignment';
      }

      await connection.execute(
        `UPDATE rma_requests
         SET resolution_type = ?, material_source = ?, action_type = 'replacement',
             credit_note_amount = 0.00
         WHERE id = ?`,
        [resolutionType || 'replacement', source, rmaId],
      );
    }

    await connection.execute(
      `INSERT INTO po_tracking_logs (order_id, stage, status_description)
       VALUES (?, 'QC_Inspection', ?)`,
      [
        rma.order_id,
        resolutionType === 'credit_note'
          ? `Klaim ${rma.rma_number} diselesaikan dengan Credit Note sebesar Rp ${creditNoteAmount.toLocaleString('id-ID')} (potongan tagihan).`
          : `Klaim ${rma.rma_number} diselesaikan dengan Replacement (sumber bahan: ${materialSource}).`,
      ],
    );

    await connection.commit();
    return {
      rma_id: rmaId,
      resolution_type: resolutionType,
      credit_note_amount: resolutionType === 'credit_note' ? creditNoteAmount : 0,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { getRmaStockContext, resolveRma };
