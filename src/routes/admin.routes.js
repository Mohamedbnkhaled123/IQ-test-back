const express = require('express');
const adminController = require('../controllers/admin.controller');
const adminCourseController = require('../controllers/admin-course.controller');
const { requireAdmin } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { uploadQuestionImage } = require('../middlewares/upload.middleware');
const {
  questionPayloadSchema,
  updateQuestionSchema,
  updateSettingsSchema,
  createGrantSchema
} = require('../validators/admin.validator');
const {
  adminWorksheetSchema,
  updateWorksheetSchema,
  grantWorksheetSchema
} = require('../validators/worksheet.validator');
const {
  adminCourseSchema,
  updateCourseSchema,
  adminLectureSchema,
  updateLectureSchema,
  grantCourseSchema,
  toggleCoursesVisibilitySchema
} = require('../validators/course.validator');

const router = express.Router();

router.use(requireAdmin);

router.get('/overview', adminController.getOverview);
router.get('/questions', adminController.listQuestions);
router.post('/questions', validate(questionPayloadSchema), adminController.createQuestion);
router.put('/questions/:id', validate(updateQuestionSchema), adminController.updateQuestion);
router.delete('/questions/:id', adminController.deleteQuestion);
router.post('/questions/upload-image', uploadQuestionImage.single('image'), adminController.uploadQuestionImage);
router.get('/settings', adminController.getSettings);
router.put('/settings', validate(updateSettingsSchema), adminController.updateSettings);
router.post('/grants', validate(createGrantSchema), adminController.createGrant);
router.delete('/grants/:id', adminController.deleteGrant);
router.get('/worksheets', adminController.listWorksheets);
router.post('/worksheets', validate(adminWorksheetSchema), adminController.createWorksheet);
router.put('/worksheets/:id', validate(updateWorksheetSchema), adminController.updateWorksheet);
router.delete('/worksheets/:id', adminController.deleteWorksheet);
router.post('/worksheets/grant', validate(grantWorksheetSchema), adminController.grantWorksheet);

router.get('/courses', adminCourseController.listOverview);
router.patch('/courses/visibility', validate(toggleCoursesVisibilitySchema), adminCourseController.setVisibility);
router.post('/courses/grants', validate(grantCourseSchema), adminCourseController.grantCourse);
router.delete('/courses/grants/:grantId', adminCourseController.revokeGrant);
router.put('/courses/lectures/:lectureId', validate(updateLectureSchema), adminCourseController.updateLecture);
router.delete('/courses/lectures/:lectureId', adminCourseController.deleteLecture);
router.post('/courses', validate(adminCourseSchema), adminCourseController.createCourse);
router.put('/courses/:id', validate(updateCourseSchema), adminCourseController.updateCourse);
router.delete('/courses/:id', adminCourseController.deleteCourse);
router.post('/courses/:courseId/lectures', validate(adminLectureSchema), adminCourseController.createLecture);

module.exports = router;
