const express = require("express");
const Joi = require("joi");

const ctrl = require("../controllers/adminInvoiceController");
const { authMiddleware } = require("../middleware/auth");
const requireAdmin = require("../middleware/requireAdmin");
const validateBody = require("../middleware/validateBody");

const router = express.Router();

const createInvoiceSchema = Joi.object({
  order_id: Joi.number().integer().positive().required(),
  invoice_number: Joi.string().trim().max(50).allow("", null).optional(),
  invoice_date: Joi.date().iso().required(),
  due_date: Joi.date().iso().greater(Joi.ref("invoice_date")).required(),
  total_amount: Joi.number().positive().precision(2).required(),
}).unknown(false);

const paymentSchema = Joi.object({
  amount_paid: Joi.number().positive().precision(2).required(),
  payment_date: Joi.date().iso().required(),
  payment_method: Joi.string()
    .valid("bank_transfer", "giro", "cash")
    .required(),
  notes: Joi.string().trim().max(65535).allow("").default(""),
}).unknown(false);

const verifyPaymentSchema = Joi.object({
  action: Joi.string().valid("verify", "reject").required(),
  rejection_notes: Joi.when("action", {
    is: "reject",
    then: Joi.string().trim().min(3).max(1000).required(),
    otherwise: Joi.string().trim().max(1000).allow("", null).optional(),
  }),
}).unknown(false);

router.use(authMiddleware, requireAdmin);

router.get("/orders", ctrl.listAvailableOrders);
router.get("/", ctrl.listInvoices);
router.get("/:id/payments", ctrl.listInvoicePayments);
router.post(
  "/",
  validateBody(
    createInvoiceSchema,
    "Periksa kembali nomor invoice, PO, tanggal, dan total tagihan.",
  ),
  ctrl.createInvoice,
);
router.post(
  "/:id/payments",
  validateBody(
    paymentSchema,
    "Periksa kembali jumlah, tanggal, dan metode pembayaran.",
  ),
  ctrl.recordPayment,
);
router.patch(
  "/payments/:paymentId/verify",
  validateBody(verifyPaymentSchema, "Data verifikasi pembayaran tidak valid."),
  ctrl.verifyInvoicePayment,
);

module.exports = router;
