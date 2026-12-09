const Attempt = require('../models/attempt.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');

function upsertSavedAnswer(savedAnswers, answer, overwrite = true) {
  const list = Array.isArray(savedAnswers) ? [...savedAnswers] : [];
  if (!answer || !answer.questionId) {
    return list;
  }
  const targetId = String(answer.questionId);
  const idx = list.findIndex((item) => String(item?.questionId) === targetId);
  if (idx >= 0) {
    if (overwrite) list[idx] = answer;
  } else {
    list.push(answer);
  }
  return list;
}

function mergeAnswers(savedAnswers, submittedAnswers) {
  let merged = Array.isArray(savedAnswers) ? [...savedAnswers] : [];
  for (const item of Array.isArray(submittedAnswers) ? submittedAnswers : []) {
    merged = upsertSavedAnswer(merged, item, false);
  }
  return merged;
}

function buildExpiredAdvanceState(questions, idx, savedAnswers, now) {
  const currentQ = questions[idx];
  const nextSaved = upsertSavedAnswer(savedAnswers, {
    questionId: String(currentQ._id),
    answer: ''
  });
  const nextIdx = idx + 1;
  if (nextIdx >= questions.length) {
    return {
      currentQuestionIndex: questions.length,
      currentQuestionStartedAt: null,
      remainingSeconds: 0,
      questionStarted: true,
      readyToSubmit: true,
      savedAnswers: nextSaved,
      changed: true
    };
  }
  const nextQ = questions[nextIdx];
  const crossedSection = nextQ.section !== currentQ.section;
  return {
    currentQuestionIndex: nextIdx,
    currentQuestionStartedAt: crossedSection ? null : now,
    remainingSeconds: Number(nextQ.timeLimitSeconds) || 0,
    questionStarted: !crossedSection,
    readyToSubmit: false,
    savedAnswers: nextSaved,
    changed: true
  };
}

function buildResumeSnapshot(overrides) {
  return {
    currentQuestionIndex: 0,
    currentQuestionStartedAt: null,
    remainingSeconds: 0,
    questionStarted: false,
    readyToSubmit: false,
    savedAnswers: [],
    changed: false,
    ...overrides
  };
}

function resolveResumeState(attempt, questions, now = new Date()) {
  const total = questions.length;
  const savedAnswers = Array.isArray(attempt.savedAnswers) ? [...attempt.savedAnswers] : [];
  const idx = Math.max(0, Math.min(Number(attempt.currentQuestionIndex) || 0, total));
  if (total === 0 || idx >= total) {
    return buildResumeSnapshot({
      currentQuestionIndex: Math.max(0, total - 1),
      questionStarted: true,
      readyToSubmit: total > 0,
      savedAnswers
    });
  }
  const currentQ = questions[idx];
  const limit = Number(currentQ.timeLimitSeconds) || 0;
  const startedAt = attempt.currentQuestionStartedAt ? new Date(attempt.currentQuestionStartedAt) : null;
  if (!startedAt || Number.isNaN(startedAt.getTime())) {
    return buildResumeSnapshot({ currentQuestionIndex: idx, remainingSeconds: limit, savedAnswers });
  }
  const elapsed = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000));
  if (elapsed < limit) {
    return buildResumeSnapshot({
      currentQuestionIndex: idx,
      currentQuestionStartedAt: startedAt,
      remainingSeconds: Math.max(1, limit - elapsed),
      questionStarted: true,
      savedAnswers
    });
  }
  return buildExpiredAdvanceState(questions, idx, savedAnswers, now);
}

function computeNextStartedAt(attempt, nextIndex, questionStarted, now) {
  const prevIndex = Number(attempt.currentQuestionIndex) || 0;
  if (nextIndex > prevIndex) {
    return questionStarted === false ? null : now;
  }
  if (attempt.currentQuestionStartedAt) {
    return attempt.currentQuestionStartedAt;
  }
  return questionStarted === true ? now : null;
}

async function saveExamProgress(user, attemptId, payload, deps = {}) {
  if (env.demoNoDbMode && !deps.Attempt && String(attemptId).startsWith('demo_')) {
    return {
      attemptId,
      currentQuestionIndex: payload.currentQuestionIndex,
      currentQuestionStartedAt: payload.questionStarted === false ? null : new Date()
    };
  }
  const AttemptModel = deps.Attempt || Attempt;
  const now = deps.now ? new Date(deps.now) : new Date();
  const attempt = await AttemptModel.findOne({ _id: attemptId, userId: user._id, status: 'in_progress' });
  if (!attempt) {
    throw new AppError('محاولة الاختبار غير موجودة أو تم تسليمها بالفعل', 404, 'NOT_FOUND');
  }
  const prevIndex = Number(attempt.currentQuestionIndex) || 0;
  const nextIndex = Math.max(prevIndex, Number(payload.currentQuestionIndex) || 0);
  const baseSaved = Array.isArray(attempt.savedAnswers) ? attempt.savedAnswers : [];
  const nextSavedAnswers = payload.answer ? upsertSavedAnswer(baseSaved, payload.answer, false) : baseSaved;
  const nextStartedAt = computeNextStartedAt(attempt, nextIndex, payload.questionStarted, now);
  await AttemptModel.findOneAndUpdate(
    { _id: attemptId, userId: user._id, status: 'in_progress' },
    { $set: { currentQuestionIndex: nextIndex, currentQuestionStartedAt: nextStartedAt, savedAnswers: nextSavedAnswers } },
    { new: true }
  );
  return { attemptId: attempt._id, currentQuestionIndex: nextIndex, currentQuestionStartedAt: nextStartedAt };
}

module.exports = {
  upsertSavedAnswer,
  mergeAnswers,
  resolveResumeState,
  saveExamProgress
};
