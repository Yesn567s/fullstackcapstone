const express = require("express");
const Joi = require("joi");

const ctrl = require("../controllers/adminRmaController");
const rmaResolution = require("../services/rmaResolutionService");
const { authMiddleware } = require("../middleware/auth");
const requireAdmin = require("../middleware/requireAdmin");
const validateBody = require("../middleware/validateBody");

const router = express.Router();

const acknowledgeSchema = Joi.object({
  action: Joi.string().valid("acknowledge", "reject").required(),
  admin_notes: Joi.string().trim().max(500).allow("", null).default(""),
}).unknown(false);

const resolveSchema = Joi.object({
  resolution_type: Joi.string().valid("replacement", "credit_note", "rework_resize").required(),
  material_source: Joi.string()
    .valid("customer_consignment", "internal_offcut", "company_expense", "none")
    .default("none"),
  admin_notes: Joi.string().trim().max(500).allow("", null).default(""),
}).unknown(false);

router.use(authMiddleware, requireAdmin);

router.get("/", ctrl.listRmaRequests);
router.patch(
  "/:id/acknowledge",
  validateBody(acknowledgeSchema, "Aksi verifikasi RMA tidak valid."),
  ctrl.acknowledgeRma,
);
router.post("/:id/send-to-operator", ctrl.sendRmaToOperator);

// Indikator stok real-time untuk modal approve (saldo konsinyasi + offcut cocok).
router.get("/:id/stock-context", async (req, res) => {
  try {
    const data = await rmaResolution.getRmaStockContext(Number(req.params.id));
    return res.json({ success: true, data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("RMA stock context error:", error);
    return res.status(500).json({ success: false, message: "Gagal memuat konteks stok RMA." });
  }
});

// Penyelesaian klaim: replacement (offcut/konsinyasi/pabrik) atau credit note.
router.post(
  "/:id/resolve",
  validateBody(resolveSchema, "Pilihan penyelesaian RMA tidak valid."),
  async (req, res) => {
    try {
      const data = await rmaResolution.resolveRma(Number(req.params.id), req.body);
      return res.json({ success: true, message: "Klaim RMA berhasil diselesaikan.", data });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
      console.error("RMA resolve error:", error);
      return res.status(500).json({ success: false, message: "Gagal menyelesaikan klaim RMA." });
    }
  },
);

module.exports = router;
