const { asyncHandler } = require('../utils/async-handler');
const adminCourseService = require('../services/admin-course.service');

const listOverview = asyncHandler(async (_req, res) => {
  const data = await adminCourseService.listAdminCourses();
  res.json({ success: true, data });
});

const setVisibility = asyncHandler(async (req, res) => {
  const data = await adminCourseService.setCoursesSectionVisible(req.body.visible);
  res.json({ success: true, data });
});

const createCourse = asyncHandler(async (req, res) => {
  const data = await adminCourseService.createAdminCourse(req.body);
  res.status(201).json({ success: true, data });
});

const updateCourse = asyncHandler(async (req, res) => {
  const data = await adminCourseService.updateAdminCourse(req.params.id, req.body);
  res.json({ success: true, data });
});

const deleteCourse = asyncHandler(async (req, res) => {
  const data = await adminCourseService.deleteAdminCourse(req.params.id);
  res.json({ success: true, data });
});

const createLecture = asyncHandler(async (req, res) => {
  const data = await adminCourseService.createAdminLecture(req.params.courseId, req.body);
  res.status(201).json({ success: true, data });
});

const updateLecture = asyncHandler(async (req, res) => {
  const data = await adminCourseService.updateAdminLecture(req.params.lectureId, req.body);
  res.json({ success: true, data });
});

const deleteLecture = asyncHandler(async (req, res) => {
  const data = await adminCourseService.deleteAdminLecture(req.params.lectureId);
  res.json({ success: true, data });
});

const grantCourse = asyncHandler(async (req, res) => {
  const data = await adminCourseService.grantCourseAccess(req.body);
  res.status(201).json({ success: true, data });
});

const revokeGrant = asyncHandler(async (req, res) => {
  const data = await adminCourseService.revokeCourseGrant(req.params.grantId);
  res.json({ success: true, data });
});

module.exports = {
  listOverview,
  setVisibility,
  createCourse,
  updateCourse,
  deleteCourse,
  createLecture,
  updateLecture,
  deleteLecture,
  grantCourse,
  revokeGrant
};
