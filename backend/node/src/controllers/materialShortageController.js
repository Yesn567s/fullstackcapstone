// src/controllers/materialShortageController.js
// Endpoint Material Shortage & Top-Up (RBAC: admin).
const db = require('../config/db');
const {
  evaluateOrderMaterialSufficiency,
  markOrderWaitingForMaterial,
  confirmMaterialTopUp,
  buildShortageReport,
} = require('../services/materialShortageService');

// GET /api/admin/orders/:id/material-check -> cek kecukupan bahan real-time
exports.checkMaterial = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId < 1) {
      return res.status(422).json({ success: false, message: 'ID PO tidak valid.' });
    }
    const result = await evaluateOrderMaterialSufficiency(orderId);
    return res.json({ success: true, data: result });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error('Material check error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengecek kecukupan bahan.' });
  }
};

// POST /api/admin/orders/:id/mark-waiting-material
exports.markWaiting = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId < 1) {
      return res.status(422).json({ success: false, message: 'ID PO tidak valid.' });
    }
    const { shortages } = await evaluateOrderMaterialSufficiency(orderId);
    if (shortages.length === 0) {
      return res.status(409).json({ success: false, message: 'Bahan PO ini sudah mencukupi.' });
    }
    const result = await markOrderWaitingForMaterial(orderId, shortages);
    return res.json({ success: true, message: `PO ditandai waiting_for_material (${result.shortage_sheets} lembar kurang).`, data: result });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error('Mark waiting material error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menandai kekurangan bahan.' });
  }
};

// POST /api/admin/orders/:id/material-topup
// Body: { material_id, quantity, receipt_number?, notes? }
exports.topUp = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const materialId = Number(req.body.material_id);
    if (!Number.isInteger(orderId) || orderId < 1) {
      return res.status(422).json({ success: false, message: 'ID PO tidak valid.' });
    }
    if (!Number.isInteger(materialId) || materialId < 1) {
      // ponytail: fallback — ambil material pertama pada kebutuhan PO (UI bebas teks).
      const [[firstMaterial]] = await db.execute(
        `SELECT ci.material_id FROM component_items ci
         JOIN order_items oi ON oi.id = ci.order_item_id
         WHERE oi.order_id = ? LIMIT 1`,
        [orderId],
      );
      if (!firstMaterial) {
        return res.status(422).json({ success: false, message: 'Material_id tidak valid dan PO belum punya komponen.' });
      }
      return finishTopUp(orderId, firstMaterial.material_id);
    }
    return finishTopUp(orderId, materialId);

    async function finishTopUp(id, resolvedMaterialId) {
      const result = await confirmMaterialTopUp(id, {
        materialId: resolvedMaterialId,
        quantity: req.body.quantity,
        receiptNumber: req.body.receipt_number,
        notes: req.body.notes,
      });
      return res.json({
        success: true,
        message: `Bahan susulan ${result.top_up_quantity} lembar tercatat. PO kembali ready_for_production.`,
        data: result,
      });
    }
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error('Material top-up error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengonfirmasi bahan susulan.' });
  }
};

// GET /api/admin/orders/:id/material-shortage-report -> ringkasan bukti potong 2D (JSON; unduh sebagai CSV/PDF lampiran)
exports.shortageReport = async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId < 1) {
      return res.status(422).json({ success: false, message: 'ID PO tidak valid.' });
    }
    const report = await buildShortageReport(orderId);
    return res.json({ success: true, data: report });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error('Shortage report error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyusun laporan kekurangan bahan.' });
  }
};
