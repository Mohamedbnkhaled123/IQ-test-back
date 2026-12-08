process.env.NODE_ENV = 'test';
process.env.EXAM_FREE_PREVIEW_MODE = 'false';
process.env.ADMIN_NO_PASSWORD_MODE = 'false';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/user.model');
const Attempt = require('../src/models/attempt.model');
const ExamGrant = require('../src/models/exam-grant.model');
const { env } = require('../src/config/env');
const { DEFAULT_GEMINI_MODEL } = require('../src/services/gemini-receipt.service');
const { toStudentQuestionDTO, toFinalResultDTO } = require('../src/utils/sanitizer.util');
const { startExam, submitExam, getPublicExamSummary } = require('../src/services/exam.service');
const { evaluateAndRecordPayment } = require('../src/services/payment.service');
const { loginAdmin, getAuthConfig } = require('../src/services/auth.service');
const { uploadReceipt, uploadQuestionImage } = require('../src/middlewares/upload.middleware');

describe('Security, DTOs, Grants, Payments, and Multer RAM-only checks', () => {
  it('strips sensitive fields from student questions and final results', () => {
    const qDto = toStudentQuestionDTO({
      _id: 'q1', section: 1, sectionTitle: 'S1', order: 1, prompt: 'P',
      questionType: 'memory_grid', timeLimitSeconds: 7, points: 2,
      acceptedAnswers: ['secret'], adminNote: 'internal',
      options: [{ key: 'a', label: 'A', isCorrect: true, traitImpacts: [{ traitName: 't', traitValue: 'v' }] }],
      gridConfig: { rows: 2, cols: 3, correctCellIndex: 1 }
    });
    assert.equal('acceptedAnswers' in qDto, false);
    assert.equal('adminNote' in qDto, false);
    assert.equal('isCorrect' in qDto.options[0], false);
    assert.equal('traitImpacts' in qDto.options[0], false);
    assert.equal('correctCellIndex' in qDto.gridConfig, false);

    const resDto = toFinalResultDTO({
      _id: 'a1', attemptNumber: 1, submittedAt: new Date(),
      answers: [{ questionId: 'q1', answer: 'secret', isCorrect: true }],
      sectionScores: {}, rawScore: 10, maxScore: 20, iqScore: 108, iqClassification: 'ذكاء متوسط',
      personalityProfile: [{ traitName: 'الذكاء', traitValue: 'اجتماعي' }]
    }, { name: 'أحمد' });
    assert.equal('answers' in resDto, false);
    assert.equal(resDto.examineeName, 'أحمد');
  });

  it('returns 402 PAYMENT_REQUIRED from POST /api/exam/start when no available grant exists', async () => {
    const origFindById = User.findById;
    const origAttemptFindOne = Attempt.findOne;
    const origFindOneAndUpdate = ExamGrant.findOneAndUpdate;
    User.findById = async (id) => ({ _id: id, normalizedName: 'احمد', normalizedPhone: '01012345678', completedAttemptsCount: 0 });
    Attempt.findOne = async () => null;
    ExamGrant.findOneAndUpdate = async () => null;
    const token = jwt.sign({ role: 'user', userId: 'u1' }, env.jwtSecret);
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    try {
      const { port } = server.address();
      const resp = await fetch(`http://127.0.0.1:${port}/api/exam/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const body = await resp.json();
      assert.equal(resp.status, 402);
      assert.equal(body.success, false);
      assert.equal(body.code, 'PAYMENT_REQUIRED');
    } finally {
      User.findById = origFindById;
      Attempt.findOne = origAttemptFindOne;
      ExamGrant.findOneAndUpdate = origFindOneAndUpdate;
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('reserves grant atomically, resumes in_progress attempts, and blocks double submit', async () => {
    let grantState = 'available';
    let reserveCalls = 0;
    let userIncrements = 0;
    const MockGrant = {
      findOneAndUpdate: async (query, update) => {
        reserveCalls += 1;
        assert.equal(query.status, 'available');
        assert.equal(update.$set.status, 'in_use');
        grantState = 'in_use';
        return { _id: 'g1', source: 'self_purchase', status: grantState };
      },
      findByIdAndUpdate: async (_id, update) => {
        grantState = update.$set.status;
        return { _id: 'g1', status: grantState };
      }
    };
    let storedAttempt = null;
    const MockAttempt = {
      create: async (doc) => {
        storedAttempt = { ...doc, _id: 'att1' };
        return storedAttempt;
      },
      findOne: async (q) => {
        if (!storedAttempt) return null;
        if (q.status && storedAttempt.status !== q.status) return null;
        return storedAttempt;
      },
      findOneAndUpdate: async (q, upd) => {
        if (!storedAttempt || storedAttempt.status !== q.status) return null;
        Object.assign(storedAttempt, upd.$set);
        return storedAttempt;
      }
    };
    const MockQuestion = {
      find: () => ({ sort: async () => [{ _id: 'q1', section: 1, sectionTitle: 'S1', order: 1, prompt: 'P', questionType: 'text', points: 2, acceptedAnswers: ['12'], timeLimitSeconds: 7 }] })
    };
    const MockUser = {
      findByIdAndUpdate: async (_id, upd) => { userIncrements += upd.$inc.completedAttemptsCount; }
    };
    const user = { _id: 'u1', normalizedName: 'احمد', normalizedPhone: '01012345678', completedAttemptsCount: 0 };

    const started = await startExam(user, {
      ExamGrant: MockGrant, Question: MockQuestion, Attempt: MockAttempt,
      getOrCreateSettings: async () => ({ examTitle: 'Test' })
    });
    assert.equal(started.attemptId, 'att1');
    assert.equal(grantState, 'in_use');
    assert.equal(reserveCalls, 1);

    // Calling startExam again while in_progress must resume without consuming a second grant
    const resumed = await startExam(user, {
      ExamGrant: MockGrant, Question: MockQuestion, Attempt: MockAttempt,
      getOrCreateSettings: async () => ({ examTitle: 'Test' })
    });
    assert.equal(resumed.attemptId, 'att1');
    assert.equal(resumed.resumed, true);
    assert.equal(reserveCalls, 1);

    await submitExam(user, 'att1', [{ questionId: 'q1', answer: '12' }], {
      ExamGrant: MockGrant, Question: MockQuestion, Attempt: MockAttempt, User: MockUser,
      getOrCreateSettings: async () => ({ iqScaleMin: 70, iqScaleMax: 145, iqBands: { lowMax: 89, averageMax: 115 } })
    });
    assert.equal(grantState, 'consumed');
    assert.equal(userIncrements, 1);

    await assert.rejects(
      () => submitExam(user, 'att1', [{ questionId: 'q1', answer: '12' }], {
        ExamGrant: MockGrant, Question: MockQuestion, Attempt: MockAttempt, User: MockUser,
        getOrCreateSettings: async () => ({ iqScaleMin: 70, iqScaleMax: 145, iqBands: { lowMax: 89, averageMax: 115 } })
      }),
      (err) => err.statusCode === 409 && err.code === 'ALREADY_SUBMITTED'
    );
    assert.equal(userIncrements, 1);
  });

  it('rejects duplicate verified referenceId with 409, missing referenceId with 422, and does not burn rejected referenceId', async () => {
    const user = { _id: 'u1', name: 'أحمد', phone: '01012345678' };
    const file = { buffer: Buffer.from('fake-img'), mimetype: 'image/jpeg' };
    const savedDocs = [{ _id: 'p0', referenceId: 'REF-123', status: 'verified' }];
    const MockPayment = {
      findOne: async ({ referenceId, status }) =>
        savedDocs.find((d) => d.referenceId === referenceId && (!status || d.status === status)) || null,
      create: async (doc) => {
        const created = { ...doc, _id: `p_${savedDocs.length + 1}` };
        savedDocs.push(created);
        return created;
      }
    };

    await assert.rejects(
      () => evaluateAndRecordPayment({
        user, method: 'instapay', expectedAmount: 250, paymentType: 'self_purchase', file,
        deps: {
          Payment: MockPayment,
          verifyReceiptWithGemini: async () => ({
            isLikelyAuthentic: true, aiConfidence: 0.95, detectedAmount: 250, receiverMismatch: false, referenceId: 'REF-123', reason: 'ok'
          })
        }
      }),
      (err) => err.statusCode === 409 && err.code === 'DUPLICATE_REFERENCE_ID'
    );

    // Missing referenceId must be rejected (prevents infinite replay)
    await assert.rejects(
      () => evaluateAndRecordPayment({
        user, method: 'instapay', expectedAmount: 250, paymentType: 'self_purchase', file,
        deps: {
          Payment: MockPayment,
          verifyReceiptWithGemini: async () => ({
            isLikelyAuthentic: true, aiConfidence: 0.95, detectedAmount: 250, receiverMismatch: false, referenceId: null, reason: 'ok'
          })
        }
      }),
      (err) => err.statusCode === 422 && err.code === 'RECEIPT_REJECTED'
    );

    // Rejected receipt must NOT burn its referenceId so user can retry with clearer screenshot
    await assert.rejects(
      () => evaluateAndRecordPayment({
        user, method: 'instapay', expectedAmount: 250, paymentType: 'self_purchase', file,
        deps: {
          Payment: MockPayment,
          verifyReceiptWithGemini: async () => ({
            isLikelyAuthentic: false, aiConfidence: 0.4, detectedAmount: 250, receiverMismatch: false, referenceId: 'REF-RETRY', reason: 'صورة غير واضحة'
          })
        }
      }),
      (err) => err.statusCode === 422 && Boolean(err.extra.whatsappUrl) && err.extra.reason === 'صورة غير واضحة'
    );
    assert.equal(savedDocs[savedDocs.length - 1].referenceId, undefined);

    const retryOk = await evaluateAndRecordPayment({
      user, method: 'instapay', expectedAmount: 250, paymentType: 'self_purchase', file,
      deps: {
        Payment: MockPayment,
        verifyReceiptWithGemini: async () => ({
          isLikelyAuthentic: true, aiConfidence: 0.95, detectedAmount: 250, receiverMismatch: false, referenceId: 'REF-RETRY', reason: 'ok'
        })
      }
    });
    assert.equal(retryOk.status, 'verified');
    assert.equal(retryOk.referenceId, 'REF-RETRY');
  });

  it('enforces RAM-only multer memoryStorage for both receipts and question images', () => {
    assert.equal(uploadReceipt.storage.constructor.name, 'MemoryStorage');
    assert.equal(uploadQuestionImage.storage.constructor.name, 'MemoryStorage');
    assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash');
    assert.equal(env.geminiModel, 'gemini-3.5-flash');
  });

  it('computes dynamic per-section duration summary from active DB questions without leaking content', async () => {
    const mockQuestions = [
      { section: 1, timeLimitSeconds: 10, prompt: 'secret1', acceptedAnswers: ['a'] },
      { section: 1, timeLimitSeconds: 60, prompt: 'secret2', acceptedAnswers: ['b'] },
      { section: 3, timeLimitSeconds: 150, prompt: 'secret3', acceptedAnswers: ['c'] }
    ];
    const MockQuestion = {
      find: () => ({ select: () => ({ lean: async () => mockQuestions }) })
    };
    const summary = await getPublicExamSummary({ demoNoDbMode: false, Question: MockQuestion });
    assert.deepEqual(summary, [
      { section: 1, questionCount: 2, totalSeconds: 70 },
      { section: 3, questionCount: 1, totalSeconds: 150 }
    ]);
    assert.equal(JSON.stringify(summary).includes('secret'), false);
  });

  it('supports first-time admin credential setup, rejects wrong credentials, and allows demo login when enabled', async () => {
    const fakeSettings = { adminUsername: '', adminPasswordHash: '' };
    const getSettings = async () => fakeSettings;

    const cfgBefore = await getAuthConfig({ getSettings });
    assert.deepEqual(cfgBefore, { freePreviewMode: false, adminNoPasswordMode: false, adminConfigured: false });

    await assert.rejects(() => loginAdmin({}, { getSettings }), (e) => e.statusCode === 400 && e.code === 'SETUP_REQUIRED');

    const setupRes = await loginAdmin({ username: 'owner', password: 'StrongPass@1' }, { getSettings });
    assert.equal(setupRes.admin.username, 'owner');
    assert.equal(jwt.verify(setupRes.token, env.jwtSecret).role, 'admin');

    const cfgAfter = await getAuthConfig({ getSettings });
    assert.equal(cfgAfter.adminConfigured, true);

    await assert.rejects(() => loginAdmin({ username: 'owner', password: 'wrong' }, { getSettings }), (e) => e.statusCode === 401);
    const okLogin = await loginAdmin({ username: 'owner', password: 'StrongPass@1' }, { getSettings });
    assert.equal(okLogin.admin.username, 'owner');

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    try {
      const { port } = server.address();
      env.adminNoPasswordMode = true;
      const demoResp = await fetch(`http://127.0.0.1:${port}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const demoBody = await demoResp.json();
      assert.equal(demoResp.status, 200);
      assert.equal(demoBody.success, true);
      assert.equal(jwt.verify(demoBody.data.token, env.jwtSecret).role, 'admin');
    } finally {
      env.adminNoPasswordMode = false;
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
