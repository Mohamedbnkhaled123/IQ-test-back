const express = require('express');
const worksheetController = require('../controllers/worksheet.controller');
const { requireUser } = require('../middlewares/auth.middleware');
const { uploadReceipt } = require('../middlewares/upload.middleware');

const router = express.Router();

router.get('/', worksheetController.listPublic);
router.get('/my-grants', requireUser, worksheetController.listMyGrants);
router.post('/:id/purchase', requireUser, uploadReceipt.single('receipt'), worksheetController.purchase);
router.get('/:id/download', requireUser, worksheetController.download);

module.exports = router;
