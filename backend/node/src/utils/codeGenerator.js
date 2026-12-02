// src/utils/codeGenerator.js
// Shared sequential document code generator: PREFIX-YYYYMMDD-XXXX

function formatYmd(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const effective = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = effective.getFullYear();
  const month = String(effective.getMonth() + 1).padStart(2, '0');
  const day = String(effective.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

async function generateSequentialCode(connection, { table, column, prefix, date = new Date() }) {
  const ymd = formatYmd(date);
  const basePrefix = `${prefix}-${ymd}-`;
  const [rows] = await connection.execute(
    `SELECT ${column} AS code FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 50`,
    [`${basePrefix}%`],
  );

  let maxSeq = 0;
  const existing = new Set();
  const matcher = new RegExp(`^${prefix}-${ymd}-(\\d{4,})$`);
  for (const row of rows || []) {
    if (!row || !row.code) continue;
    existing.add(row.code);
    const match = String(row.code).match(matcher);
    if (match) {
      const seq = Number(match[1]);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  let candidateSeq = maxSeq + 1;
  let candidate = `${basePrefix}${String(candidateSeq).padStart(4, '0')}`;
  while (existing.has(candidate)) {
    candidateSeq += 1;
    candidate = `${basePrefix}${String(candidateSeq).padStart(4, '0')}`;
  }
  return candidate;
}

module.exports = {
  formatYmd,
  generateSequentialCode,
};
