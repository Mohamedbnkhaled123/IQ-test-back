const express = require('express');
const worksheetController = require('../controllers/worksheet.controller');
const { requireUser } = require('../middlewares/auth.middleware');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { uploadReceipt } = require('../middlewares/upload.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { worksheetQuerySchema } = require('../validators/worksheet.validator');

const router = express.Router();
const receiptLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15 });

router.get('/', validate(worksheetQuerySchema, 'query'), worksheetController.listPublic);
router.get('/my-grants', requireUser, worksheetController.listMyGrants);
router.post('/:id/purchase', requireUser, receiptLimiter, uploadReceipt.single('receipt'), worksheetController.purchase);
router.get('/:id/download', requireUser, worksheetController.download);

module.exports = router;
