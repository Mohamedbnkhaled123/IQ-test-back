const express = require('express');
const courseController = require('../controllers/course.controller');
const { requireUser, optionalUser } = require('../middlewares/auth.middleware');
const { uploadReceipt } = require('../middlewares/upload.middleware');

const router = express.Router();

router.get('/config', courseController.getConfig);
router.get('/', optionalUser, courseController.listPublic);
router.get('/:slug', optionalUser, courseController.getBySlug);
router.post('/:courseId/lectures/:lectureId/playback', optionalUser, courseController.requestPlayback);
router.post('/:courseId/purchase', requireUser, uploadReceipt.single('receipt'), courseController.purchase);

module.exports = router;
