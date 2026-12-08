// Self-check murni (tanpa DB): logika kecukupan lembaran & credit note.
// Jalankan: node test/materialShortageLogic.test.js
const assert = require('assert');

// Replika logika evaluateOrderMaterialSufficiency (bagian komputasi saja)
function computeShortages(needs, balanceByMaterial, offcutCountByMaterial) {
  return needs
    .map((need) => {
      const required = Number(need.required_sheets);
      const balance = balanceByMaterial.get(Number(need.material_id)) || 0;
      const offcuts = offcutCountByMaterial.get(Number(need.material_id)) || 0;
      return {
        material_id: need.material_id,
        required_sheets: required,
        consignment_balance: balance,
        available_offcuts: offcuts,
        deficit_sheets: Math.max(0, required - balance - offcuts),
      };
    })
    .filter((s) => s.deficit_sheets > 0);
}

// Case 1: bahan cukup -> tidak ada shortage
const needs1 = [{ material_id: 1, required_sheets: 10 }];
assert.deepStrictEqual(computeShortages(needs1, new Map([[1, 8]]), new Map([[1, 2]])), []);

// Case 2: kurang 18 lembar (PO 11 seeder)
const s2 = computeShortages(
  [{ material_id: 5, required_sheets: 58 }],
  new Map([[5, 40]]),
  new Map([[5, 0]]),
);
assert.strictEqual(s2.length, 1);
assert.strictEqual(s2[0].deficit_sheets, 18);

// Case 3: saldo habis & tidak ada offcut
const s3 = computeShortages(
  [{ material_id: 3, required_sheets: 25 }],
  new Map(),
  new Map(),
);
assert.strictEqual(s3[0].deficit_sheets, 25);

// Case 4: hitungan sisa tagihan dengan credit note
function remaining(total, paid, creditNote) {
  return Math.max(Number(total) - Number(paid) - Number(creditNote || 0), 0);
}
assert.strictEqual(remaining(33000000, 13200000, 330000), 19470000);
assert.strictEqual(remaining(75000000, 75000000, 1500000), 0); // lunas via credit note

// Case 5: status invoice setelah credit note
function nextInvoiceStatus(total, paid, creditNote) {
  const net = total - paid - creditNote;
  if (net <= 0) return 'paid';
  if (paid > 0 || creditNote > 0) return 'partially_paid';
  return 'unpaid';
}
assert.strictEqual(nextInvoiceStatus(33000000, 33000000, 0), 'paid');
assert.strictEqual(nextInvoiceStatus(33000000, 13200000, 330000), 'partially_paid');

console.log('Semua 5 grup kasus material-shortage & credit-note lulus.');
