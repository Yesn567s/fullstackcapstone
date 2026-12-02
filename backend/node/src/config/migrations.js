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

async function runStartupMigrations() {
  try {
    const hasStartedAt = await columnExists('cutting_jobs', 'started_at');
    if (!hasStartedAt) {
      await db.execute(
        'ALTER TABLE cutting_jobs ADD COLUMN started_at TIMESTAMP NULL AFTER operator_id',
      );
      console.log('✅ Migration applied: cutting_jobs.started_at added.');
    }
  } catch (error) {
    console.warn('⚠️ Startup migration skipped/warning:', error.message);
  }
}

module.exports = {
  columnExists,
  runStartupMigrations,
};
