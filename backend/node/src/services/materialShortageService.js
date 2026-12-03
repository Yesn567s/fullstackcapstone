// src/services/materialShortageService.js
// Penanganan kekurangan bahan baku (waiting_for_material) & top-up konsinyasi.
// YAGNI ponytail: cek kecukupan dilakukan saat generate cutting plan (optimizeOrder
// sudah menyediakan offcut-first). Service ini cukup untuk: bandingkan kebutuhan
// lembaran vs saldo konsinyasi, tandai PO shortage, konfirmasi top-up, dan ekspor
// ringkasan kebutuhan potong 2D (CSV siap jadi lampiran permintaan top-up).
const db = require('../config/db');

// Kebutuhan lembar utuh per material untuk 1 order (komponen sudah termasuk kerf
// dan dovetail karena component_items dibuat oleh ensureOrderComponents).
async function computeOrderSheetNeeds(orderId) {
  const [rows] = await db.execute(
    `SELECT ci.material_id, m.material_name,
            CEIL(SUM(ci.raw_length_mm * ci.raw_width_mm * ci.quantity) /
                 (m.default_length_mm * m.default_width_mm)) AS required_sheets
     FROM component_items ci
     JOIN order_items oi ON oi.id = ci.order_item_id
     JOIN materials m ON m.id = ci.material_id
     WHERE oi.order_id = ?
     GROUP BY ci.material_id, m.material_name, m.default_length_mm, m.default_width_mm`,
    [orderId],
  );
  return rows;
}

// Saldo lembaran konsinyasi per material milik customer.
async function getConsignmentBalance(customerId, materialId = null) {
  const params = [customerId];
  let materialFilter = '';
  if (materialId) {
    materialFilter = ' AND material_id = ?';
    params.push(materialId);
  }
  const [rows] = await db.execute(
    `SELECT material_id, COALESCE(SUM(remaining_quantity), 0) AS balance
     FROM consignment_receipts WHERE customer_id = ?${materialFilter}
     GROUP BY material_id`,
    params,
  );
  return rows;
}

// Offcut internal yang cocok (available, bukan milik customer lain) per material.
async function getAvailableOffcutCount(materialId, customerId) {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS cnt FROM offcuts
     WHERE material_id = ? AND status = 'available'
       AND (customer_id = ? OR customer_id IS NULL)`,
    [materialId, customerId],
  );
  return Number(row.cnt);
}

/**
 * Evaluasi kecukupan bahan 1 order.
 * Return { isSufficient, shortages: [{material_id, material_name, required_sheets,
 *          consignment_balance, available_offcuts, deficit_sheets}] }
 */
async function evaluateOrderMaterialSufficiency(orderId) {
  const [[order]] = await db.execute(
    'SELECT id, customer_id FROM orders WHERE id = ? LIMIT 1',
    [orderId],
  );
  if (!order) throw Object.assign(new Error('Order tidak ditemukan.'), { statusCode: 404 });

  const needs = await computeOrderSheetNeeds(orderId);
  const balances = await getConsignmentBalance(order.customer_id);
  const balanceMap = new Map(balances.map((b) => [Number(b.material_id), Number(b.balance)]));

  const shortages = [];
  for (const need of needs) {
    const required = Number(need.required_sheets);
    const balance = balanceMap.get(Number(need.material_id)) || 0;
    const offcuts = await getAvailableOffcutCount(need.material_id, order.customer_id);
    const available = balance + offcuts;
    if (available < required) {
      shortages.push({
        material_id: need.material_id,
        material_name: need.material_name,
        required_sheets: required,
        consignment_balance: balance,
        available_offcuts: offcuts,
        deficit_sheets: required - available,
      });
    }
  }

  return { isSufficient: shortages.length === 0, shortages };
}

/**
 * Tandai PO sebagai waiting_for_material + catat selisih kekurangan.
 * Dipanggil ketika admin/operator mencoba memulai produksi dan bahan kurang.
 */
async function markOrderWaitingForMaterial(orderId, shortages) {
  const primary = shortages[0];
  const totalDeficit = shortages.reduce((sum, s) => sum + s.deficit_sheets, 0);
  const note = shortages
    .map((s) => `${s.material_name}: kurang ${s.deficit_sheets} lembar`)
    .join('; ')
    .slice(0, 255);

  await db.execute(
    `UPDATE orders
     SET status = 'waiting_for_material',
         material_shortage_sheets = ?,
         material_shortage_note = ?
     WHERE id = ?`,
    [totalDeficit, note, orderId],
  );

  await db.execute(
    `INSERT INTO po_tracking_logs (order_id, stage, status_description)
     VALUES (?, 'PO_Created', ?)`,
    [
      orderId,
      `PO ditandai waiting_for_material. Kekurangan bahan: ${note}. Menunggu pengiriman bahan susulan dari Customer.`,
    ],
  );

  return { status: 'waiting_for_material', shortage_sheets: totalDeficit, note };
}

/**
 * Konfirmasi penerimaan bahan susulan (top-up): saldo konsinyasi bertambah dan
 * PO kembali terbuka ke ready_for_production.
 * Body: { material_id, quantity, receipt_number?, notes? }
 */
async function confirmMaterialTopUp(orderId, { materialId, quantity, receiptNumber, notes }) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    throw Object.assign(new Error('Jumlah lembar susulan tidak valid.'), { statusCode: 422 });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [[order]] = await connection.execute(
      'SELECT id, customer_id, status, order_number FROM orders WHERE id = ? FOR UPDATE',
      [orderId],
    );
    if (!order) throw Object.assign(new Error('PO tidak ditemukan.'), { statusCode: 404 });
    if (order.status !== 'waiting_for_material') {
      throw Object.assign(
        new Error('Top-up hanya berlaku untuk PO berstatus waiting_for_material.'),
        { statusCode: 409 },
      );
    }

    const receiptNo =
      receiptNumber || `CR-TOPUP-${order.order_number}-${String(Date.now()).slice(-6)}`;
    const [receiptRes] = await connection.execute(
      `INSERT INTO consignment_receipts
        (customer_id, receipt_number, material_id, received_quantity,
         remaining_quantity, received_date, notes)
       VALUES (?, ?, ?, ?, ?, CURDATE(), ?)`,
      [order.customer_id, receiptNo, materialId, qty, qty, notes || 'Bahan susulan atas kekurangan material PO.'],
    );

    await connection.execute(
      `UPDATE orders
       SET status = 'ready_for_production',
           material_shortage_sheets = NULL,
           material_shortage_note = NULL
       WHERE id = ?`,
      [orderId],
    );

    await connection.execute(
      `INSERT INTO po_tracking_logs (order_id, stage, status_description)
       VALUES (?, 'PO_Created', ?)`,
      [
        orderId,
        `Bahan susulan ${qty} lembar diterima (${receiptNo}). PO kembali ready_for_production.`,
      ],
    );

    await connection.commit();
    return {
      receipt_id: receiptRes.insertId,
      receipt_number: receiptNo,
      status: 'ready_for_production',
      top_up_quantity: qty,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Ringkasan bukti kebutuhan potong 2D untuk lampiran permintaan top-up.
 * Dipakai endpoint GET /api/admin/orders/:id/material-shortage-report.
 */
async function buildShortageReport(orderId) {
  const { shortages } = await evaluateOrderMaterialSufficiency(orderId);
  const [[order]] = await db.execute(
    'SELECT order_number, po_number, customer_id FROM orders WHERE id = ? LIMIT 1',
    [orderId],
  );
  const patterns = await db.execute(
    `SELECT cp.label, cp.width_mm, cp.height_mm, cp.cut_step_order, cj.job_number
     FROM cutting_jobs cj
     JOIN cutting_patterns cp ON cp.cut_step_order IS NOT NULL AND cp.cutting_job_id = cj.id
     WHERE cj.order_id = ?
     ORDER BY cj.id, cp.cut_step_order`,
    [orderId],
  );
  return {
    order: order || null,
    shortages,
    cutting_pattern_summary: patterns[0] || [],
    generated_at: new Date().toISOString(),
  };
}

module.exports = {
  computeOrderSheetNeeds,
  evaluateOrderMaterialSufficiency,
  markOrderWaitingForMaterial,
  confirmMaterialTopUp,
  buildShortageReport,
};
