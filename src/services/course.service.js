const mongoose = require('mongoose');
const Course = require('../models/course.model');
const Lecture = require('../models/lecture.model');
const CourseGrant = require('../models/course-grant.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { normalizePhone } = require('../utils/normalize.util');
const { getYoutubeThumbnailUrl } = require('../utils/youtube.util');
const { toPublicCourseDTO, toPublicLectureDTO } = require('../utils/sanitizer.util');
const { getOrCreateSettings } = require('./grant.service');
const { evaluateAndRecordPayment } = require('./payment.service');
const { store } = require('./demo-store.service');

function isValidId(id, demoMode) {
  if (!id) return false;
  if (demoMode) return true;
  return mongoose.Types.ObjectId.isValid(String(id));
}

function buildGrantUserConditions(user) {
  const conditions = [];
  if (user._id && mongoose.Types.ObjectId.isValid(String(user._id))) {
    conditions.push({ userId: user._id });
  }
  const normPhone = user.normalizedPhone || normalizePhone(user.phone);
  if (normPhone) {
    conditions.push({ userId: null, normalizedPhone: normPhone });
  }
  return conditions;
}

function matchesDemoGrant(grant, user, normPhone) {
  if (grant.userId) {
    return Boolean(user._id) && String(grant.userId) === String(user._id);
  }
  return Boolean(normPhone) && grant.normalizedPhone === normPhone;
}

async function getCoursesPublicConfig(deps = {}) {
  const getSettings = deps.getOrCreateSettings || getOrCreateSettings;
  const settings = await getSettings();
  return { visible: Boolean(settings && settings.coursesSectionVisible) };
}

async function assertCoursesVisible(deps = {}) {
  const { visible } = await getCoursesPublicConfig(deps);
  if (!visible) {
    throw new AppError('قسم الكورسات غير متاح حالياً', 404, 'COURSES_DISABLED');
  }
}

async function hasActiveCourseGrant(courseId, user, deps = {}) {
  if (!user) return false;
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const normPhone = user.normalizedPhone || normalizePhone(user.phone);
  if (demoMode) {
    const matched = store.courseGrants.find(
      (g) =>
        String(g.courseId) === String(courseId) &&
        g.status === 'available' &&
        matchesDemoGrant(g, user, normPhone)
    );
    if (matched && !matched.userId && user._id) {
      matched.userId = user._id;
    }
    return Boolean(matched);
  }
  const GrantModel = deps.CourseGrant || CourseGrant;
  const orConditions = buildGrantUserConditions(user);
  if (!orConditions.length) return false;
  const grant = await GrantModel.findOne({
    courseId,
    status: 'available',
    $or: orConditions
  });
  if (grant && !grant.userId && user._id && typeof GrantModel.updateOne === 'function') {
    await GrantModel.updateOne({ _id: grant._id, userId: null }, { $set: { userId: user._id } });
  }
  return Boolean(grant);
}

function computeCourseStats(courseLectures) {
  const freeLectures = courseLectures.filter((l) => Boolean(l.isFree));
  const firstFree = freeLectures[0];
  return {
    lectureCount: courseLectures.length,
    freeLectureCount: freeLectures.length,
    fallbackCoverUrl: firstFree ? getYoutubeThumbnailUrl(firstFree.youtubeVideoId) : ''
  };
}

async function getUserEnrolledCourseIds(user, courseIds, deps = {}) {
  if (!user || !courseIds.length) return new Set();
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const normPhone = user.normalizedPhone || normalizePhone(user.phone);
  if (demoMode) {
    const allowedIds = new Set(courseIds.map(String));
    const hits = store.courseGrants.filter(
      (g) =>
        allowedIds.has(String(g.courseId)) &&
        g.status === 'available' &&
        matchesDemoGrant(g, user, normPhone)
    );
    return new Set(hits.map((g) => String(g.courseId)));
  }
  const GrantModel = deps.CourseGrant || CourseGrant;
  const orConditions = buildGrantUserConditions(user);
  if (!orConditions.length) return new Set();
  const grants = await GrantModel.find({
    courseId: { $in: courseIds },
    status: 'available',
    $or: orConditions
  });
  return new Set(grants.map((g) => String(g.courseId)));
}

async function listPublicCourses(user = null, deps = {}) {
  await assertCoursesVisible(deps);
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const CourseModel = deps.Course || Course;
  const LectureModel = deps.Lecture || Lecture;

  const courses = demoMode
    ? store.courses.filter((c) => c.isActive !== false).sort((a, b) => a.order - b.order)
    : await CourseModel.find({ isActive: true }).sort({ order: 1, createdAt: 1 });
  if (!courses.length) return [];
  const courseIds = courses.map((c) => c._id);

  const lectures = demoMode
    ? store.lectures.filter((l) => l.isActive !== false).sort((a, b) => a.order - b.order)
    : await LectureModel.find({ courseId: { $in: courseIds }, isActive: true }).sort({ order: 1, createdAt: 1 });

  const lecturesByCourse = new Map();
  for (const lecture of lectures) {
    const key = String(lecture.courseId);
    if (!lecturesByCourse.has(key)) lecturesByCourse.set(key, []);
    lecturesByCourse.get(key).push(lecture);
  }
  const enrolledSet = await getUserEnrolledCourseIds(user, courseIds, deps);

  return courses.map((course) => {
    const stats = computeCourseStats(lecturesByCourse.get(String(course._id)) || []);
    return toPublicCourseDTO(course, stats, enrolledSet.has(String(course._id)));
  });
}

async function getPublicCourseBySlug(slug, user = null, deps = {}) {
  await assertCoursesVisible(deps);
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const CourseModel = deps.Course || Course;
  const LectureModel = deps.Lecture || Lecture;

  const course = demoMode
    ? store.courses.find((c) => c.slug === slug && c.isActive !== false)
    : await CourseModel.findOne({ slug, isActive: true });
  if (!course) {
    throw new AppError('الكورس المطلوب غير موجود أو غير متاح حالياً', 404, 'COURSE_NOT_FOUND');
  }

  const lectures = demoMode
    ? store.lectures
        .filter((l) => String(l.courseId) === String(course._id) && l.isActive !== false)
        .sort((a, b) => a.order - b.order)
    : await LectureModel.find({ courseId: course._id, isActive: true }).sort({ order: 1, createdAt: 1 });

  const isEnrolled = await hasActiveCourseGrant(course._id, user, deps);
  const stats = computeCourseStats(lectures);

  return {
    course: toPublicCourseDTO(course, stats, isEnrolled),
    lectures: lectures.map((l) => toPublicLectureDTO(l, Boolean(l.isFree) || isEnrolled))
  };
}

async function findActiveCourseAndLecture(courseId, lectureId, deps = {}) {
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const CourseModel = deps.Course || Course;
  const LectureModel = deps.Lecture || Lecture;

  if (!isValidId(courseId, demoMode) || !isValidId(lectureId, demoMode)) {
    throw new AppError('المحاضرة المطلوبة غير موجودة', 404, 'LECTURE_NOT_FOUND');
  }

  const course = demoMode
    ? store.courses.find((c) => String(c._id) === String(courseId) && c.isActive !== false)
    : await CourseModel.findOne({ _id: courseId, isActive: true });
  if (!course) {
    throw new AppError('الكورس غير موجود أو غير متاح حالياً', 404, 'COURSE_NOT_FOUND');
  }

  const lecture = demoMode
    ? store.lectures.find(
        (l) => String(l._id) === String(lectureId) && String(l.courseId) === String(course._id) && l.isActive !== false
      )
    : await LectureModel.findOne({ _id: lectureId, courseId: course._id, isActive: true });
  if (!lecture) {
    throw new AppError('المحاضرة غير موجودة أو غير متاحة حالياً', 404, 'LECTURE_NOT_FOUND');
  }
  return { course, lecture };
}

async function issueLecturePlayback(courseId, lectureId, user = null, deps = {}) {
  await assertCoursesVisible(deps);
  const { course, lecture } = await findActiveCourseAndLecture(courseId, lectureId, deps);

  if (!lecture.isFree) {
    if (!user) {
      throw new AppError('يرجى تسجيل الدخول والاشتراك لمشاهدة هذه المحاضرة', 401, 'UNAUTHORIZED');
    }
    const enrolled = await hasActiveCourseGrant(course._id, user, deps);
    if (!enrolled) {
      throw new AppError('يرجى الاشتراك في الكورس أولاً لمشاهدة هذه المحاضرة', 402, 'PAYMENT_REQUIRED');
    }
  }

  return {
    lectureId: lecture._id,
    courseId: course._id,
    title: lecture.title,
    videoProvider: lecture.videoProvider || 'youtube',
    youtubeVideoId: lecture.youtubeVideoId,
    isFree: Boolean(lecture.isFree),
    watermark: !lecture.isFree && user ? { name: user.name, phone: user.phone } : null
  };
}

async function loadPurchasableCourse(user, courseId, deps = {}) {
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const CourseModel = deps.Course || Course;
  if (!isValidId(courseId, demoMode)) {
    throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');
  }
  const course = demoMode
    ? store.courses.find((c) => String(c._id) === String(courseId) && c.isActive !== false)
    : await CourseModel.findOne({ _id: courseId, isActive: true });
  if (!course) {
    throw new AppError('الكورس غير موجود أو غير متاح حالياً', 404, 'COURSE_NOT_FOUND');
  }
  if (!course.price || Number(course.price) <= 0) {
    throw new AppError('هذا الكورس مجاني ولا يتطلب دفع اشتراك', 400, 'COURSE_NOT_FOR_SALE');
  }
  if (await hasActiveCourseGrant(course._id, user, deps)) {
    throw new AppError('أنت مشترك بالفعل في هذا الكورس', 409, 'ALREADY_ENROLLED');
  }
  return course;
}

async function createPurchasedCourseGrant(user, course, payment, deps = {}) {
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const GrantModel = deps.CourseGrant || CourseGrant;
  const grantPayload = {
    courseId: course._id,
    userId: user._id,
    nomineeName: user.name || '',
    nomineePhone: user.phone || '',
    normalizedPhone: user.normalizedPhone || normalizePhone(user.phone),
    paymentId: payment._id,
    amountPaid: Number(course.price),
    source: 'purchase',
    status: 'available'
  };
  if (demoMode) {
    const grant = { ...grantPayload, _id: `demo_cg_${Date.now()}`, createdAt: new Date() };
    store.courseGrants.unshift(grant);
    return grant;
  }
  return GrantModel.create(grantPayload);
}

async function purchaseCourse(user, courseId, file, deps = {}) {
  await assertCoursesVisible(deps);
  const course = await loadPurchasableCourse(user, courseId, deps);
  const payFn = deps.evaluateAndRecordPayment || evaluateAndRecordPayment;
  const payment = await payFn({
    user,
    method: 'instapay',
    expectedAmount: Number(course.price),
    paymentType: 'course_purchase',
    file,
    deps
  });
  const grant = await createPurchasedCourseGrant(user, course, payment, deps);
  return { payment, grant };
}

module.exports = {
  getCoursesPublicConfig,
  assertCoursesVisible,
  hasActiveCourseGrant,
  listPublicCourses,
  getPublicCourseBySlug,
  issueLecturePlayback,
  purchaseCourse
};
