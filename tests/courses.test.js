process.env.NODE_ENV = 'test';
process.env.DEMO_NO_DB_MODE = 'true';

const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { env } = require('../src/config/env');
const { store } = require('../src/services/demo-store.service');
const { extractYoutubeVideoId, getYoutubeThumbnailUrl } = require('../src/utils/youtube.util');
const {
  listPublicCourses,
  getPublicCourseBySlug,
  issueLecturePlayback,
  purchaseCourse
} = require('../src/services/course.service');

const prevDemoMode = env.demoNoDbMode;
env.demoNoDbMode = true;

function resetDemoCourses() {
  store.settings.coursesSectionVisible = false;
  store.courses.length = 0;
  store.lectures.length = 0;
  store.courseGrants.length = 0;
  store.users.length = 0;
}

function createAdminToken() {
  return jwt.sign({ role: 'admin', username: 'admin' }, env.jwtSecret);
}

function createUserToken(user) {
  return jwt.sign({ role: 'user', userId: user._id, userProfile: user }, env.jwtSecret);
}

async function withServer(fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function apiJson(url, options = {}) {
  const resp = await fetch(url, options);
  const body = await resp.json();
  return { status: resp.status, body };
}

describe('Courses & Protected Lectures', () => {
  beforeEach(() => {
    env.demoNoDbMode = true;
    resetDemoCourses();
  });

  after(() => {
    env.demoNoDbMode = prevDemoMode;
  });

  it('extracts YouTube video IDs from all valid URL formats and rejects invalid ones', () => {
    assert.equal(extractYoutubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abc123'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('https://www.youtube.com/live/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYoutubeVideoId('youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(getYoutubeThumbnailUrl('dQw4w9WgXcQ'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

    for (const bad of ['', '   ', 'https://vimeo.com/12345678901', 'https://youtube.com/watch?v=short', 'not-a-url']) {
      assert.throws(() => extractYoutubeVideoId(bad), (err) => err.statusCode === 400 && err.code === 'INVALID_YOUTUBE_URL');
    }
  });

  it('blocks public endpoints when coursesSectionVisible is false while keeping admin endpoints open', async () => {
    const adminHeaders = { Authorization: `Bearer ${createAdminToken()}`, 'Content-Type': 'application/json' };

    await withServer(async (base) => {
      const cfg = await apiJson(`${base}/api/courses/config`);
      assert.equal(cfg.status, 200);
      assert.equal(cfg.body.data.visible, false);

      const listRes = await apiJson(`${base}/api/courses`);
      assert.equal(listRes.status, 404);
      assert.equal(listRes.body.code, 'COURSES_DISABLED');

      const adminList = await apiJson(`${base}/api/admin/courses`, { headers: adminHeaders });
      assert.equal(adminList.status, 200);
      assert.equal(adminList.body.data.coursesSectionVisible, false);

      const createRes = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'كورس تأسيس التفكير', price: 300, isActive: true })
      });
      assert.equal(createRes.status, 201);
      const slug = createRes.body.data.slug;

      const detailBlocked = await apiJson(`${base}/api/courses/${slug}`);
      assert.equal(detailBlocked.status, 404);
      assert.equal(detailBlocked.body.code, 'COURSES_DISABLED');
    });
  });

  it('enforces active flags, zero video ID leakage, free access, paid grant, watermark, and revoke', async () => {
    const adminHeaders = { Authorization: `Bearer ${createAdminToken()}`, 'Content-Type': 'application/json' };
    const user = {
      _id: 'demo_u_course_1',
      name: 'محمد علي',
      normalizedName: 'محمد علي',
      phone: '01099887766',
      normalizedPhone: '01099887766'
    };
    store.users.push(user);
    const userHeaders = { Authorization: `Bearer ${createUserToken(user)}` };

    await withServer(async (base) => {
      const c1Res = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'كورس الذكاء المتقدم', slug: 'advanced-iq', price: 400, order: 1, isActive: true })
      });
      const courseId = c1Res.body.data._id;

      await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'كورس مخفي', slug: 'hidden-course', price: 200, order: 2, isActive: false })
      });

      const paidOnlyCourseRes = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'كورس مدفوع فقط', slug: 'paid-only', price: 500, order: 3, isActive: true })
      });
      await apiJson(`${base}/api/admin/courses/${paidOnlyCourseRes.body.data._id}/lectures`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'سرية', youtubeUrl: 'https://youtu.be/SecretPaid1', isFree: false, isActive: true })
      });

      const freeLecRes = await apiJson(`${base}/api/admin/courses/${courseId}/lectures`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'مقدمة مجانية', youtubeUrl: 'https://youtu.be/FreeVideo01', order: 1, isFree: true, isActive: true })
      });
      const paidLecRes = await apiJson(`${base}/api/admin/courses/${courseId}/lectures`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'محاضرة مدفوعة', youtubeUrl: 'https://www.youtube.com/watch?v=PaidVideo02', order: 2, isFree: false, isActive: true })
      });
      await apiJson(`${base}/api/admin/courses/${courseId}/lectures`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'محاضرة مخفية', youtubeUrl: 'HiddenVid03', order: 3, isFree: true, isActive: false })
      });

      const freeLecId = freeLecRes.body.data._id;
      const paidLecId = paidLecRes.body.data._id;

      await apiJson(`${base}/api/admin/courses/visibility`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ visible: true })
      });

      const pubList = await apiJson(`${base}/api/courses`);
      assert.equal(pubList.status, 200);
      assert.equal(pubList.body.data.length, 2);
      const paidOnlySummary = pubList.body.data.find((c) => c.slug === 'paid-only');
      assert.equal(paidOnlySummary.coverImageUrl, '');
      assert.equal(JSON.stringify(pubList.body).includes('SecretPaid1'), false);
      assert.equal(JSON.stringify(pubList.body).includes('PaidVideo02'), false);

      const pubDetail = await apiJson(`${base}/api/courses/advanced-iq`);
      assert.equal(pubDetail.status, 200);
      assert.equal(pubDetail.body.data.lectures.length, 2);
      assert.equal('youtubeVideoId' in pubDetail.body.data.lectures[0], false);
      assert.equal('youtubeVideoId' in pubDetail.body.data.lectures[1], false);
      assert.equal(pubDetail.body.data.lectures[0].canWatch, true);
      assert.equal(pubDetail.body.data.lectures[1].canWatch, false);

      const freePlay = await apiJson(`${base}/api/courses/${courseId}/lectures/${freeLecId}/playback`, { method: 'POST' });
      assert.equal(freePlay.status, 200);
      assert.equal(freePlay.body.data.youtubeVideoId, 'FreeVideo01');
      assert.equal(freePlay.body.data.watermark, null);

      const paidAnon = await apiJson(`${base}/api/courses/${courseId}/lectures/${paidLecId}/playback`, { method: 'POST' });
      assert.equal(paidAnon.status, 401);

      const paidNoGrant = await apiJson(`${base}/api/courses/${courseId}/lectures/${paidLecId}/playback`, {
        method: 'POST',
        headers: userHeaders
      });
      assert.equal(paidNoGrant.status, 402);
      assert.equal(paidNoGrant.body.code, 'PAYMENT_REQUIRED');

      const grantRes = await apiJson(`${base}/api/admin/courses/grants`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ courseId, nomineeName: 'محمد علي', nomineePhone: '+201099887766', amountPaid: 400 })
      });
      assert.equal(grantRes.status, 201);
      const grantId = grantRes.body.data._id;

      const dupGrant = await apiJson(`${base}/api/admin/courses/grants`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ courseId, nomineePhone: '01099887766', amountPaid: 400 })
      });
      assert.equal(dupGrant.status, 409);

      const paidGranted = await apiJson(`${base}/api/courses/${courseId}/lectures/${paidLecId}/playback`, {
        method: 'POST',
        headers: userHeaders
      });
      assert.equal(paidGranted.status, 200);
      assert.equal(paidGranted.body.data.youtubeVideoId, 'PaidVideo02');
      assert.deepEqual(paidGranted.body.data.watermark, { name: 'محمد علي', phone: '01099887766' });

      const revokeRes = await apiJson(`${base}/api/admin/courses/grants/${grantId}`, {
        method: 'DELETE',
        headers: adminHeaders
      });
      assert.equal(revokeRes.status, 200);

      const paidAfterRevoke = await apiJson(`${base}/api/courses/${courseId}/lectures/${paidLecId}/playback`, {
        method: 'POST',
        headers: userHeaders
      });
      assert.equal(paidAfterRevoke.status, 402);

      await apiJson(`${base}/api/admin/courses/visibility`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ visible: false })
      });
      const hiddenAgain = await apiJson(`${base}/api/courses`);
      assert.equal(hiddenAgain.status, 404);
      assert.equal(hiddenAgain.body.code, 'COURSES_DISABLED');
    });
  });

  it('unlocks course on verified InstaPay purchase and rejects duplicate or free-course purchase', async () => {
    store.settings.coursesSectionVisible = true;
    store.courses.push(
      { _id: 'c_paid', slug: 'paid-course', title: 'كورس مدفوع', price: 350, order: 1, isActive: true },
      { _id: 'c_free', slug: 'free-course', title: 'كورس مجاني', price: 0, order: 2, isActive: true }
    );
    const user = { _id: 'u_buyer', name: 'سارة أحمد', phone: '01122334455', normalizedPhone: '01122334455' };
    const fakeFile = { buffer: Buffer.from('fake-receipt'), mimetype: 'image/jpeg' };
    const mockEvaluate = async ({ expectedAmount, paymentType }) => {
      assert.equal(expectedAmount, 350);
      assert.equal(paymentType, 'course_purchase');
      return { _id: 'pay_1', status: 'verified', expectedAmount };
    };

    const result = await purchaseCourse(user, 'c_paid', fakeFile, { evaluateAndRecordPayment: mockEvaluate });
    assert.equal(result.grant.status, 'available');
    assert.equal(result.grant.source, 'purchase');
    assert.equal(result.grant.normalizedPhone, '01122334455');

    await assert.rejects(
      () => purchaseCourse(user, 'c_paid', fakeFile, { evaluateAndRecordPayment: mockEvaluate }),
      (err) => err.statusCode === 409 && err.code === 'ALREADY_ENROLLED'
    );

    await assert.rejects(
      () => purchaseCourse(user, 'c_free', fakeFile, { evaluateAndRecordPayment: mockEvaluate }),
      (err) => err.statusCode === 400 && err.code === 'COURSE_NOT_FOR_SALE'
    );
  });

  it('rejects unsafe coverImageUrl, blocks cross-course lecture mismatch, and unlocks pre-registration phone grants', async () => {
    const adminHeaders = { Authorization: `Bearer ${createAdminToken()}`, 'Content-Type': 'application/json' };
    await withServer(async (base) => {
      const badCover = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'كورس ضار', coverImageUrl: 'javascript:alert(1)', price: 100 })
      });
      assert.equal(badCover.status, 400);

      const cA = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'Course A', slug: 'course-a', price: 200, isActive: true })
      });
      const cB = await apiJson(`${base}/api/admin/courses`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'Course B', slug: 'course-b', price: 200, isActive: true })
      });
      const lecB = await apiJson(`${base}/api/admin/courses/${cB.body.data._id}/lectures`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ title: 'محاضرة ب', youtubeUrl: 'https://youtu.be/CourseBVid1', isFree: false, isActive: true })
      });

      // Grant by phone BEFORE user registers (userId will be null)
      const preGrant = await apiJson(`${base}/api/admin/courses/grants`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ courseId: cB.body.data._id, nomineePhone: '01234567890', amountPaid: 200 })
      });
      assert.equal(preGrant.status, 201);
      assert.equal(preGrant.body.data.userId, null);

      await apiJson(`${base}/api/admin/courses/visibility`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ visible: true })
      });

      // Cross-course mismatch must return 404
      const mismatch = await apiJson(
        `${base}/api/courses/${cA.body.data._id}/lectures/${lecB.body.data._id}/playback`,
        { method: 'POST' }
      );
      assert.equal(mismatch.status, 404);

      // User registers later with matching phone -> unlocks immediately via normalizedPhone
      const lateUser = { _id: 'demo_u_late', name: 'ندى حسن', phone: '+201234567890', normalizedPhone: '01234567890' };
      store.users.push(lateUser);
      const latePlay = await apiJson(
        `${base}/api/courses/${cB.body.data._id}/lectures/${lecB.body.data._id}/playback`,
        { method: 'POST', headers: { Authorization: `Bearer ${createUserToken(lateUser)}` } }
      );
      assert.equal(latePlay.status, 200);
      assert.equal(latePlay.body.data.youtubeVideoId, 'CourseBVid1');
      assert.deepEqual(latePlay.body.data.watermark, { name: 'ندى حسن', phone: '+201234567890' });

      // Another user registering with the SAME phone after grant was claimed must NOT hijack paid access
      const phoneHijacker = { _id: 'demo_u_hijack', name: 'شخص مختلف', phone: '01234567890', normalizedPhone: '01234567890' };
      await assert.rejects(
        () => issueLecturePlayback(cB.body.data._id, lecB.body.data._id, phoneHijacker),
        (err) => err.statusCode === 402 && err.code === 'PAYMENT_REQUIRED'
      );

      // Another user with null/missing _id and different phone must NOT match null userId grant
      const stranger = { _id: null, name: 'غريب', phone: '01555555555', normalizedPhone: '01555555555' };
      await assert.rejects(
        () => issueLecturePlayback(cB.body.data._id, lecB.body.data._id, stranger),
        (err) => err.statusCode === 402 && err.code === 'PAYMENT_REQUIRED'
      );
    });
  });

  it('executes MongoDB (non-demo) query paths safely with ObjectId checks and $or grant lookups', async () => {
    const validCourseId = '507f1f77bcf86cd799439011';
    const validLectureId = '507f1f77bcf86cd799439012';
    const validUserId = '507f1f77bcf86cd799439013';
    const fakeCourse = { _id: validCourseId, slug: 'mongo-course', title: 'كورس مونجو', price: 300, order: 1, isActive: true };
    const fakeLecture = { _id: validLectureId, courseId: validCourseId, title: 'محاضرة 1', youtubeVideoId: 'MongoVid001', order: 1, isFree: false, isActive: true };
    const createdGrants = [];
    const seenGrantQueries = [];

    const stubDeps = {
      demoNoDbMode: false,
      getOrCreateSettings: async () => ({ coursesSectionVisible: true }),
      Course: {
        find: () => ({ sort: async () => [fakeCourse] }),
        findOne: async (q) => (q.slug === 'mongo-course' || q._id === validCourseId ? fakeCourse : null)
      },
      Lecture: {
        find: () => ({ sort: async () => [fakeLecture] }),
        findOne: async (q) => (q._id === validLectureId && q.courseId === validCourseId ? fakeLecture : null)
      },
      CourseGrant: {
        find: async (q) => {
          seenGrantQueries.push(q);
          return createdGrants;
        },
        findOne: async (q) => {
          seenGrantQueries.push(q);
          return createdGrants[0] || null;
        },
        create: async (doc) => {
          const saved = { ...doc, _id: '507f1f77bcf86cd799439099' };
          createdGrants.push(saved);
          return saved;
        }
      },
      evaluateAndRecordPayment: async () => ({ _id: '507f1f77bcf86cd799439088', status: 'verified' })
    };

    // Invalid ObjectId must reject with 404 (not CastError)
    await assert.rejects(
      () => issueLecturePlayback('not-an-objectid', validLectureId, null, stubDeps),
      (err) => err.statusCode === 404 && err.code === 'LECTURE_NOT_FOUND'
    );

    const user = { _id: validUserId, name: 'عمر خالد', phone: '01011223344', normalizedPhone: '01011223344' };
    const listed = await listPublicCourses(user, stubDeps);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].isEnrolled, false);
    assert.equal(listed[0].coverImageUrl, '');

    const detail = await getPublicCourseBySlug('mongo-course', user, stubDeps);
    assert.equal(detail.lectures.length, 1);
    assert.equal('youtubeVideoId' in detail.lectures[0], false);
    assert.equal(detail.lectures[0].canWatch, false);

    // Purchase creates CourseGrant in MongoDB path
    const purchased = await purchaseCourse(user, validCourseId, { buffer: Buffer.from('x'), mimetype: 'image/png' }, stubDeps);
    assert.equal(purchased.grant.courseId, validCourseId);
    assert.equal(purchased.grant.paymentId, '507f1f77bcf86cd799439088');

    // Playback now succeeds with $or userId/normalizedPhone lookup
    const play = await issueLecturePlayback(validCourseId, validLectureId, user, stubDeps);
    assert.equal(play.youtubeVideoId, 'MongoVid001');
    assert.deepEqual(play.watermark, { name: 'عمر خالد', phone: '01011223344' });
    assert.ok(seenGrantQueries.some((q) => Array.isArray(q.$or) && q.$or.length === 2));
  });
});
