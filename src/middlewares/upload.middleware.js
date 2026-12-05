const path = require('path');
const multer = require('multer');
const { AppError } = require('../utils/app-error');

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;
const MAX_QUESTION_IMAGE_BYTES = 1.5 * 1024 * 1024;
const EXAM_IMAGES_DIR = path.resolve(__dirname, '../../public/exam-images');

function imageFileFilter(_req, file, cb) {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    return cb(new AppError('صيغة الصورة غير مدعومة. المسموح: JPG, PNG, WEBP فقط', 400, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

const memoryStorage = multer.memoryStorage();

const uploadReceipt = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
  fileFilter: imageFileFilter
});

const uploadQuestionImage = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_QUESTION_IMAGE_BYTES },
  fileFilter: imageFileFilter
});

module.exports = {
  uploadReceipt,
  uploadQuestionImage,
  EXAM_IMAGES_DIR,
  MAX_IMAGE_SIZE_BYTES,
  MAX_QUESTION_IMAGE_BYTES
};
