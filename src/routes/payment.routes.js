const express = require('express');
const paymentController = require('../controllers/payment.controller');
const { requireUser } = require('../middlewares/auth.middleware');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { uploadReceipt } = require('../middlewares/upload.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { verifySelfSchema, verifyBulkSchema } = require('../validators/payment.validator');

const router = express.Router();
const receiptLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15 });

router.get('/info', paymentController.getPaymentInfo);
router.post(
  '/verify-self',
  requireUser,
  receiptLimiter,
  uploadReceipt.single('receipt'),
  validate(verifySelfSchema),
  paymentController.verifySelf
);
router.post(
  '/verify-bulk',
  requireUser,
  receiptLimiter,
  uploadReceipt.single('receipt'),
  validate(verifyBulkSchema),
  paymentController.verifyBulk
);

module.exports = router;
