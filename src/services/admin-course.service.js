const mongoose = require('mongoose');
const Course = require('../models/course.model');
const Lecture = require('../models/lecture.model');
const CourseGrant = require('../models/course-grant.model');
const User = require('../models/user.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { normalizePhone } = require('../utils/normalize.util');
const { extractYoutubeVideoId, buildCourseSlug } = require('../utils/youtube.util');
const { getOrCreateSettings } = require('./grant.service');
const { store } = require('./demo-store.service');

function assertValidObjectId(id, label = 'العنصر') {
  if (!env.demoNoDbMode && !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(`${label} غير موجود`, 404, 'NOT_FOUND');
  }
}

function formatAdminLecture(lecture) {
  const plain = typeof lecture.toObject === 'function' ? lecture.toObject() : { ...lecture };
  return {
    ...plain,
    youtubeUrl: plain.youtubeVideoId ? `https://youtu.be/${plain.youtubeVideoId}` : ''
  };
}

function attachLecturesToCourses(courses, lectures) {
  const byCourse = new Map();
  for (const lecture of lectures) {
    const key = String(lecture.courseId);
    if (!byCourse.has(key)) byCourse.set(key, []);
    byCourse.get(key).push(formatAdminLecture(lecture));
  }
  return courses.map((course) => {
    const plain = typeof course.toObject === 'function' ? course.toObject() : { ...course };
    const list = (byCourse.get(String(plain._id)) || []).sort((a, b) => a.order - b.order);
    return { ...plain, lectures: list };
  });
}

function formatAdminGrants(grants, courses) {
  const courseMap = new Map(courses.map((c) => [String(c._id), c.title]));
  return grants.map((grant) => {
    const plain = typeof grant.toObject === 'function' ? grant.toObject() : { ...grant };
    return {
      ...plain,
      courseTitle: courseMap.get(String(plain.courseId)) || 'كورس محذوف'
    };
  });
}

async function listAdminCourses() {
  const settings = await getOrCreateSettings();
  if (env.demoNoDbMode) {
    const courses = [...store.courses].sort((a, b) => a.order - b.order);
    return {
      coursesSectionVisible: Boolean(settings.coursesSectionVisible),
      courses: attachLecturesToCourses(courses, store.lectures),
      grants: formatAdminGrants(store.courseGrants, courses)
    };
  }
  const [courses, lectures, grants] = await Promise.all([
    Course.find().sort({ order: 1, createdAt: 1 }),
    Lecture.find().sort({ order: 1, createdAt: 1 }),
    CourseGrant.find().sort({ createdAt: -1 })
  ]);
  return {
    coursesSectionVisible: Boolean(settings.coursesSectionVisible),
    courses: attachLecturesToCourses(courses, lectures),
    grants: formatAdminGrants(grants, courses)
  };
}

async function setCoursesSectionVisible(visible) {
  const nextValue = Boolean(visible);
  if (env.demoNoDbMode) {
    store.settings.coursesSectionVisible = nextValue;
    return { coursesSectionVisible: nextValue };
  }
  const settings = await getOrCreateSettings();
  settings.coursesSectionVisible = nextValue;
  await settings.save();
  return { coursesSectionVisible: Boolean(settings.coursesSectionVisible) };
}

async function resolveUniqueSlug(title, customSlug, excludeId = null) {
  const baseSlug = buildCourseSlug(title, customSlug);
  let candidate = baseSlug;
  let counter = 2;
  while (true) {
    const exists = env.demoNoDbMode
      ? store.courses.some((c) => c.slug === candidate && String(c._id) !== String(excludeId))
      : Boolean(await Course.findOne({ slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }));
    if (!exists) return candidate;
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

async function createAdminCourse(payload) {
  const slug = await resolveUniqueSlug(payload.title, payload.slug);
  const doc = {
    slug,
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    coverImageUrl: (payload.coverImageUrl || '').trim(),
    price: Number(payload.price) || 0,
    order: Number(payload.order) || 1,
    isActive: payload.isActive !== false
  };
  if (env.demoNoDbMode) {
    const item = { ...doc, _id: `demo_c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date() };
    store.courses.push(item);
    return { ...item, lectures: [] };
  }
  const created = await Course.create(doc);
  return { ...created.toObject(), lectures: [] };
}

async function updateAdminCourse(courseId, payload) {
  assertValidObjectId(courseId, 'الكورس');
  const updates = { ...payload };
  if (updates.slug !== undefined) {
    if (String(updates.slug).trim()) {
      updates.slug = await resolveUniqueSlug(updates.title || '', updates.slug, courseId);
    } else {
      delete updates.slug;
    }
  }
  if (env.demoNoDbMode) {
    const idx = store.courses.findIndex((c) => String(c._id) === String(courseId));
    if (idx === -1) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');
    store.courses[idx] = { ...store.courses[idx], ...updates };
    return store.courses[idx];
  }
  const updated = await Course.findByIdAndUpdate(courseId, updates, { new: true, runValidators: true });
  if (!updated) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');
  return updated;
}

async function deleteAdminCourse(courseId) {
  assertValidObjectId(courseId, 'الكورس');
  if (env.demoNoDbMode) {
    const idx = store.courses.findIndex((c) => String(c._id) === String(courseId));
    if (idx === -1) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');
    store.courses.splice(idx, 1);
    store.lectures = store.lectures.filter((l) => String(l.courseId) !== String(courseId));
    store.courseGrants = store.courseGrants.filter((g) => String(g.courseId) !== String(courseId));
    return { deletedId: courseId };
  }
  const deleted = await Course.findByIdAndDelete(courseId);
  if (!deleted) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');
  await Promise.all([
    Lecture.deleteMany({ courseId: deleted._id }),
    CourseGrant.deleteMany({ courseId: deleted._id })
  ]);
  return { deletedId: deleted._id };
}

async function createAdminLecture(courseId, payload) {
  assertValidObjectId(courseId, 'الكورس');
  const courseExists = env.demoNoDbMode
    ? store.courses.some((c) => String(c._id) === String(courseId))
    : Boolean(await Course.findById(courseId));
  if (!courseExists) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');

  const youtubeVideoId = extractYoutubeVideoId(payload.youtubeUrl);
  const doc = {
    courseId,
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    videoProvider: 'youtube',
    youtubeVideoId,
    durationLabel: (payload.durationLabel || '').trim(),
    order: Number(payload.order) || 1,
    isFree: Boolean(payload.isFree),
    isActive: payload.isActive !== false
  };
  if (env.demoNoDbMode) {
    const item = { ...doc, _id: `demo_l_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date() };
    store.lectures.push(item);
    return formatAdminLecture(item);
  }
  const created = await Lecture.create(doc);
  return formatAdminLecture(created);
}

async function updateAdminLecture(lectureId, payload) {
  assertValidObjectId(lectureId, 'المحاضرة');
  const updates = { ...payload };
  if (updates.youtubeUrl !== undefined) {
    updates.youtubeVideoId = extractYoutubeVideoId(updates.youtubeUrl);
    delete updates.youtubeUrl;
  }
  if (env.demoNoDbMode) {
    const idx = store.lectures.findIndex((l) => String(l._id) === String(lectureId));
    if (idx === -1) throw new AppError('المحاضرة غير موجودة', 404, 'LECTURE_NOT_FOUND');
    store.lectures[idx] = { ...store.lectures[idx], ...updates };
    return formatAdminLecture(store.lectures[idx]);
  }
  const updated = await Lecture.findByIdAndUpdate(lectureId, updates, { new: true, runValidators: true });
  if (!updated) throw new AppError('المحاضرة غير موجودة', 404, 'LECTURE_NOT_FOUND');
  return formatAdminLecture(updated);
}

async function deleteAdminLecture(lectureId) {
  assertValidObjectId(lectureId, 'المحاضرة');
  if (env.demoNoDbMode) {
    const idx = store.lectures.findIndex((l) => String(l._id) === String(lectureId));
    if (idx === -1) throw new AppError('المحاضرة غير موجودة', 404, 'LECTURE_NOT_FOUND');
    store.lectures.splice(idx, 1);
    return { deletedId: lectureId };
  }
  const deleted = await Lecture.findByIdAndDelete(lectureId);
  if (!deleted) throw new AppError('المحاضرة غير موجودة', 404, 'LECTURE_NOT_FOUND');
  return { deletedId: deleted._id };
}

async function findGrantableCourse(courseId, normalizedPhone) {
  const course = env.demoNoDbMode
    ? store.courses.find((c) => String(c._id) === String(courseId))
    : await Course.findById(courseId);
  if (!course) throw new AppError('الكورس غير موجود', 404, 'COURSE_NOT_FOUND');

  const alreadyGranted = env.demoNoDbMode
    ? store.courseGrants.some(
        (g) => String(g.courseId) === String(courseId) && g.normalizedPhone === normalizedPhone && g.status === 'available'
      )
    : Boolean(await CourseGrant.findOne({ courseId, normalizedPhone, status: 'available' }));
  if (alreadyGranted) {
    throw new AppError('هذا الرقم مشترك بالفعل في هذا الكورس', 409, 'ALREADY_GRANTED');
  }
  return course;
}

async function grantCourseAccess({ courseId, nomineeName = '', nomineePhone, amountPaid = 0 }) {
  assertValidObjectId(courseId, 'الكورس');
  const normalizedPhone = normalizePhone(nomineePhone);
  if (!normalizedPhone || normalizedPhone.length < 8) {
    throw new AppError('رقم التليفون غير صالح', 400, 'INVALID_PHONE');
  }
  const course = await findGrantableCourse(courseId, normalizedPhone);
  const matchedUser = env.demoNoDbMode
    ? store.users.find((u) => u.normalizedPhone === normalizedPhone) || null
    : await User.findOne({ normalizedPhone });

  const grantDoc = {
    courseId: course._id,
    userId: matchedUser ? matchedUser._id : null,
    nomineeName: nomineeName.trim() || (matchedUser ? matchedUser.name : ''),
    nomineePhone: nomineePhone.trim(),
    normalizedPhone,
    paymentId: null,
    amountPaid: Number(amountPaid) || 0,
    source: 'manual_admin',
    status: 'available'
  };

  if (env.demoNoDbMode) {
    const grant = { ...grantDoc, _id: `demo_cg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, createdAt: new Date() };
    store.courseGrants.unshift(grant);
    return { ...grant, courseTitle: course.title };
  }
  const grant = await CourseGrant.create(grantDoc);
  return { ...grant.toObject(), courseTitle: course.title };
}

async function revokeCourseGrant(grantId) {
  assertValidObjectId(grantId, 'الاشتراك');
  if (env.demoNoDbMode) {
    const grant = store.courseGrants.find((g) => String(g._id) === String(grantId));
    if (!grant) throw new AppError('الاشتراك غير موجود', 404, 'NOT_FOUND');
    grant.status = 'revoked';
    return grant;
  }
  const updated = await CourseGrant.findByIdAndUpdate(
    grantId,
    { $set: { status: 'revoked' } },
    { new: true }
  );
  if (!updated) throw new AppError('الاشتراك غير موجود', 404, 'NOT_FOUND');
  return updated;
}

module.exports = {
  listAdminCourses,
  setCoursesSectionVisible,
  createAdminCourse,
  updateAdminCourse,
  deleteAdminCourse,
  createAdminLecture,
  updateAdminLecture,
  deleteAdminLecture,
  grantCourseAccess,
  revokeCourseGrant
};
