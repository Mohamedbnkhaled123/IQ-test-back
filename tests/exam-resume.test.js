process.env.NODE_ENV = 'test';
process.env.EXAM_FREE_PREVIEW_MODE = 'false';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/user.model');
const Attempt = require('../src/models/attempt.model');
const { env } = require('../src/config/env');
const { startExam, saveExamProgress, submitExam } = require('../src/services/exam.service');

describe('Server-side exam progress & resume', () => {
  it('saves progress, prevents backtracking, deducts elapsed time on resume, and auto-advances expired questions', async () => {
    const questions = [
      { _id: 'q1', section: 1, sectionTitle: 'S1', order: 1, prompt: 'P1', questionType: 'text', inputConstraint: 'numbers_only', points: 2, acceptedAnswers: ['12'], timeLimitSeconds: 20 },
      { _id: 'q2', section: 1, sectionTitle: 'S1', order: 2, prompt: 'P2', questionType: 'text', inputConstraint: 'numbers_only', points: 2, acceptedAnswers: ['13'], timeLimitSeconds: 30 },
      { _id: 'q3', section: 2, sectionTitle: 'S2', order: 1, prompt: 'P3', questionType: 'text', inputConstraint: 'numbers_only', points: 2, acceptedAnswers: ['4'], timeLimitSeconds: 40 }
    ];
    let storedAttempt = {
      _id: 'att_resume',
      userId: 'u1',
      grantId: 'g1',
      status: 'in_progress',
      startedAt: new Date('2026-01-01T10:00:00Z'),
      currentQuestionIndex: 0,
      currentQuestionStartedAt: null,
      savedAnswers: []
    };
    const MockAttempt = {
      findOne: async (q) => (storedAttempt.status === (q.status || storedAttempt.status) ? storedAttempt : null),
      findOneAndUpdate: async (_q, upd) => {
        Object.assign(storedAttempt, upd.$set);
        return storedAttempt;
      }
    };
    const MockQuestion = { find: () => ({ sort: async () => questions }) };
    const MockGrant = { findByIdAndUpdate: async () => ({ _id: 'g1', status: 'consumed' }) };
    const MockUser = { findByIdAndUpdate: async () => ({}) };
    const getSettings = async () => ({
      examTitle: 'Test',
      iqScaleMin: 70,
      iqScaleMax: 145,
      iqBands: { lowMax: 89, averageMax: 115 }
    });
    const user = { _id: 'u1', normalizedName: 'احمد', normalizedPhone: '01012345678', completedAttemptsCount: 0 };

    // 1. User clicks "Start Module" on Q0 at T=10:00:00
    await saveExamProgress(
      user,
      'att_resume',
      { currentQuestionIndex: 0, questionStarted: true },
      { Attempt: MockAttempt, now: '2026-01-01T10:00:00Z' }
    );
    assert.equal(storedAttempt.currentQuestionIndex, 0);
    assert.equal(storedAttempt.currentQuestionStartedAt.toISOString(), '2026-01-01T10:00:00.000Z');

    // 2. Refresh 8 seconds later -> resumes Q0 with 12s remaining (20 - 8)
    const resumedMidQ0 = await startExam(user, {
      Attempt: MockAttempt,
      Question: MockQuestion,
      getOrCreateSettings: getSettings,
      now: '2026-01-01T10:00:08Z'
    });
    assert.equal(resumedMidQ0.resumed, true);
    assert.equal(resumedMidQ0.currentQuestionIndex, 0);
    assert.equal(resumedMidQ0.remainingSeconds, 12);
    assert.equal(resumedMidQ0.questionStarted, true);

    // 3. Re-calling saveProgress on same started index (even with questionStarted=false) does NOT reset timer
    await saveExamProgress(
      user,
      'att_resume',
      { currentQuestionIndex: 0, questionStarted: true },
      { Attempt: MockAttempt, now: '2026-01-01T10:00:10Z' }
    );
    assert.equal(storedAttempt.currentQuestionStartedAt.toISOString(), '2026-01-01T10:00:00.000Z');

    await saveExamProgress(
      user,
      'att_resume',
      { currentQuestionIndex: 0, questionStarted: false },
      { Attempt: MockAttempt, now: '2026-01-01T10:00:11Z' }
    );
    assert.equal(storedAttempt.currentQuestionStartedAt.toISOString(), '2026-01-01T10:00:00.000Z');

    // 4. Advance to Q1 saving Q0 answer -> cannot backtrack back to 0 or overwrite Q0 answer
    await saveExamProgress(
      user,
      'att_resume',
      { currentQuestionIndex: 1, answer: { questionId: 'q1', answer: '12' }, questionStarted: true },
      { Attempt: MockAttempt, now: '2026-01-01T10:00:12Z' }
    );
    assert.equal(storedAttempt.currentQuestionIndex, 1);
    assert.equal(storedAttempt.savedAnswers.length, 1);

    await saveExamProgress(
      user,
      'att_resume',
      { currentQuestionIndex: 0, answer: { questionId: 'q1', answer: '999' }, questionStarted: false },
      { Attempt: MockAttempt, now: '2026-01-01T10:00:15Z' }
    );
    assert.equal(storedAttempt.currentQuestionIndex, 1);
    assert.equal(storedAttempt.currentQuestionStartedAt.toISOString(), '2026-01-01T10:00:12.000Z');
    assert.equal(storedAttempt.savedAnswers[0].answer, '12');

    // 5. Q1 expires (30s limit, now is +45s after 10:00:12 -> 10:00:57) -> auto-advances across section to Q2 with intro (questionStarted=false)
    const resumedAfterExpiry = await startExam(user, {
      Attempt: MockAttempt,
      Question: MockQuestion,
      getOrCreateSettings: getSettings,
      now: '2026-01-01T10:00:57Z'
    });
    assert.equal(resumedAfterExpiry.currentQuestionIndex, 2);
    assert.equal(resumedAfterExpiry.questionStarted, false);
    assert.equal(resumedAfterExpiry.remainingSeconds, 40);
    assert.equal(resumedAfterExpiry.savedAnswers.length, 2);

    // 6. Submit Q3 + attempt to overwrite timed-out Q2 -> server keeps Q2 locked as empty and scores Q1 + Q3!
    await submitExam(
      user,
      'att_resume',
      [{ questionId: 'q2', answer: '13' }, { questionId: 'q3', answer: '4' }],
      {
        Attempt: MockAttempt,
        Question: MockQuestion,
        ExamGrant: MockGrant,
        User: MockUser,
        getOrCreateSettings: getSettings
      }
    );
    assert.equal(storedAttempt.status, 'submitted');
    assert.equal(storedAttempt.rawScore, 4); // Q1 (2 pts) + Q3 (2 pts), Q2 stays timed out (0 pts)
  });

  it('exposes PATCH /api/exam/:attemptId/progress with validation and auth', async () => {
    const origFindById = User.findById;
    const origFindOne = Attempt.findOne;
    const origFindOneAndUpdate = Attempt.findOneAndUpdate;
    const attemptDoc = {
      _id: 'att_http',
      userId: 'u1',
      status: 'in_progress',
      currentQuestionIndex: 0,
      currentQuestionStartedAt: null,
      savedAnswers: []
    };
    User.findById = async (id) => ({ _id: id, normalizedName: 'احمد', normalizedPhone: '01012345678' });
    Attempt.findOne = async () => attemptDoc;
    Attempt.findOneAndUpdate = async (_q, upd) => {
      Object.assign(attemptDoc, upd.$set);
      return attemptDoc;
    };
    const token = jwt.sign({ role: 'user', userId: 'u1' }, env.jwtSecret);
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    try {
      const { port } = server.address();
      const resp = await fetch(`http://127.0.0.1:${port}/api/exam/att_http/progress`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentQuestionIndex: 2,
          answer: { questionId: 'q1', answer: '12' },
          questionStarted: true
        })
      });
      const body = await resp.json();
      assert.equal(resp.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.currentQuestionIndex, 2);
      assert.equal(attemptDoc.savedAnswers.length, 1);
    } finally {
      User.findById = origFindById;
      Attempt.findOne = origFindOne;
      Attempt.findOneAndUpdate = origFindOneAndUpdate;
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
