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
