const { asyncHandler } = require('../utils/async-handler');
const courseService = require('../services/course.service');

const getConfig = asyncHandler(async (_req, res) => {
  const data = await courseService.getCoursesPublicConfig();
  res.json({ success: true, data });
});

const listPublic = asyncHandler(async (req, res) => {
  const data = await courseService.listPublicCourses(req.user || null);
  res.json({ success: true, data });
});

const getBySlug = asyncHandler(async (req, res) => {
  const data = await courseService.getPublicCourseBySlug(req.params.slug, req.user || null);
  res.json({ success: true, data });
});

const requestPlayback = asyncHandler(async (req, res) => {
  const data = await courseService.issueLecturePlayback(
    req.params.courseId,
    req.params.lectureId,
    req.user || null
  );
  res.json({ success: true, data });
});

const purchase = asyncHandler(async (req, res) => {
  const data = await courseService.purchaseCourse(req.user, req.params.courseId, req.file);
  res.status(201).json({ success: true, data });
});

module.exports = {
  getConfig,
  listPublic,
  getBySlug,
  requestPlayback,
  purchase
};
