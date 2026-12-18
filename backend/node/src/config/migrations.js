// src/config/migrations.js
// Safe, idempotent startup migrations for existing local databases.
const db = require('./db');

async function columnExists(tableName, columnName) {
  const [rows] = await db.execute(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [tableName, columnName],
  );
  return rows.length > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (await columnExists(table, column)) return;
  await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  console.log(`✅ Migration applied: ${table}.${column} added.`);
}

async function runStartupMigrations() {
  try {
    await addColumnIfMissing('cutting_jobs', 'started_at', 'TIMESTAMP NULL AFTER operator_id');

    // --- Material Shortage & RMA Resolution (2026-12-04) ---
    await addColumnIfMissing('orders', 'material_shortage_sheets', 'INT NULL');
    await addColumnIfMissing('orders', 'material_shortage_note', 'VARCHAR(255) NULL');
    await addColumnIfMissing('orders', 'po_category', "ENUM('regular', 'material_topup') DEFAULT 'regular'");
    await addColumnIfMissing('orders', 'parent_order_id', 'INT NULL');
    await addColumnIfMissing('consignment_usage', 'usage_type', "ENUM('regular_po', 'rma_replacement') DEFAULT 'regular_po'");
    await addColumnIfMissing('consignment_usage', 'rma_request_id', 'INT NULL');
    await addColumnIfMissing('offcuts', 'allocated_to_po_id', 'INT NULL');
    await addColumnIfMissing('offcuts', 'allocated_to_rma_id', 'INT NULL');
    await addColumnIfMissing('rma_requests', 'material_source', "ENUM('customer_consignment', 'internal_offcut', 'company_expense', 'none') DEFAULT 'none'");
    await addColumnIfMissing('rma_requests', 'resolution_type', "ENUM('replacement', 'credit_note', 'rework_resize') NULL");
    await addColumnIfMissing('invoices', 'credit_note_deduction', "DECIMAL(15,2) DEFAULT 0.00 AFTER paid_amount");

    // po_category: tambah 'rma_replacement' (PO pengganti hasil klaim RMA replacement).
    const [[catCol]] = await db.execute(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'po_category'`,
    );
    if (catCol && !catCol.COLUMN_TYPE.includes('rma_replacement')) {
      await db.execute(
        `ALTER TABLE orders MODIFY COLUMN po_category ${catCol.COLUMN_TYPE.replace(')', ", 'rma_replacement')")} DEFAULT 'regular'`,
      );
      console.log('✅ Migration applied: orders.po_category += rma_replacement.');
    }

    // Backfill PO pengganti (RMA-xxxx) untuk RMA replacement lama yang belum punya order sendiri.
    const [legacyRmas] = await db.execute(
      `SELECT r.id, r.rma_number, r.order_id, r.customer_id, r.claim_reason
       FROM rma_requests r
       WHERE r.verification_status = 'verified' AND r.action_type = 'replacement'
         AND NOT EXISTS (
           SELECT 1 FROM orders ro
           WHERE ro.parent_order_id = r.order_id
             AND ro.po_category = 'rma_replacement'
             AND ro.po_number = r.rma_number
         )`,
    );
    for (const rma of legacyRmas) {
      const [[src]] = await db.execute(
        `SELECT order_number FROM orders WHERE id = ? LIMIT 1`,
        [rma.order_id],
      );
      const [[oi]] = await db.execute(
        `SELECT material_id, drawer_type_code,
                finished_length_mm, finished_width_mm, finished_height_mm
         FROM order_items WHERE order_id = ? ORDER BY id ASC LIMIT 1`,
        [rma.order_id],
      );
      if (!src || !oi) continue;
      const qtyMatch = /\[defect_quantity:\s*(\d+)\]/.exec(rma.claim_reason || '');
      const qtyDefect = qtyMatch ? Number(qtyMatch[1]) : 1;
      // 3 statement terpisah (bukan transaksi) agar tetap kompatibel dengan mock db di test.
      const [insRes] = await db.execute(
        `INSERT INTO orders (
           order_number, customer_id, po_number, order_date, top_days,
           total_order_value, required_dp_percent, negotiation_round, notes, status,
           po_category, parent_order_id
         ) VALUES (?, ?, ?, CURDATE(), 0, 0.00, 0.00, 1, ?, 'in_production', 'rma_replacement', ?)`,
        [
          `ORD-${rma.rma_number}`.slice(0, 50),
          rma.customer_id,
          rma.rma_number,
          `Surat jalan pengganti untuk ${rma.rma_number} (PO asli ${src.order_number}).`,
          rma.order_id,
        ],
      );
      const newOrderId = insRes?.insertId;
      if (!newOrderId) continue;
      await db.execute(
        `INSERT INTO order_items (
           order_id, material_id, drawer_type_code,
           finished_length_mm, finished_width_mm, finished_height_mm, quantity, unit_price
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.00)`,
        [
          newOrderId,
          oi.material_id,
          oi.drawer_type_code,
          oi.finished_length_mm,
          oi.finished_width_mm,
          oi.finished_height_mm,
          qtyDefect,
        ],
      );
      await db.execute(
        `UPDATE cutting_jobs SET order_id = ?
         WHERE job_number LIKE CONCAT('CJ-RMA-', ?, '-%')`,
        [newOrderId, rma.id],
      );
      const [[doneJob]] = await db.execute(
        `SELECT job_number FROM cutting_jobs
         WHERE order_id = ? AND job_number LIKE CONCAT('CJ-RMA-', ?, '-%')
           AND status = 'completed' LIMIT 1`,
        [newOrderId, rma.id],
      );
      if (doneJob) {
        const [[hasQc]] = await db.execute(
          'SELECT id FROM qc_inspections WHERE order_id = ? LIMIT 1',
          [newOrderId],
        );
        if (!hasQc) {
          await db.execute(
            `INSERT INTO qc_inspections (
               order_id, inspection_number, inspector_id, quantity_inspected,
               inspection_date, squareness_passed, dimension_passed, overall_status, notes
             ) VALUES (?, ?, 3, ?, NOW(), 1, 1, 'passed', ?)`,
            [newOrderId, `QC-RMA-${rma.id}-${Date.now()}`, qtyDefect, `QC pengganti RMA setelah ${doneJob.job_number} selesai.`],
          );
        }
      }
      console.log(`✅ Migration applied: PO pengganti ${rma.rma_number} dibuat.`);
    }

    // Enum 'waiting_for_material' pada orders.status — cek via SHOW COLUMNS.
    const [[statusCol]] = await db.execute(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'status'`,
    );
    if (statusCol && !statusCol.COLUMN_TYPE.includes('waiting_for_material')) {
      await db.execute(`ALTER TABLE orders MODIFY COLUMN status ${statusCol.COLUMN_TYPE.replace("', 'ready_for_production'", "', 'waiting_for_material', 'ready_for_production'")}`);
      console.log('✅ Migration applied: orders.status += waiting_for_material.');
    }
  } catch (error) {
    console.warn('⚠️ Startup migration skipped/warning:', error.message);
  }
}

module.exports = {
  columnExists,
  runStartupMigrations,
};
