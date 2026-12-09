const Question = require('../models/question.model');
const Attempt = require('../models/attempt.model');
const User = require('../models/user.model');
const ExamGrant = require('../models/exam-grant.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { toStudentQuestionDTO, toFinalResultDTO } = require('../utils/sanitizer.util');
const { getOrCreateSettings, reserveAvailableGrant, consumeGrant, createGrant } = require('./grant.service');
const { scoreExam } = require('./scoring/scoring.engine');
const { resolveResumeState, mergeAnswers, saveExamProgress } = require('./exam-progress.service');
const { buildTemporaryAnswerBreakdown } = require('./exam-review.helper');
const { store, encodeDemoResultId, decodeDemoResultId } = require('./demo-store.service');

function startDemoExam(user) {
  const activeQuestions = store.questions.filter((q) => q.isActive !== false);
  return {
    attemptId: `demo_pending_${Date.now()}`,
    grantId: 'demo_grant',
    startedAt: new Date(),
    examTitle: store.settings.examTitle,
    questions: activeQuestions.map(toStudentQuestionDTO)
  };
}

function submitDemoExam(user, answers) {
  const activeQuestions = store.questions.filter((q) => q.isActive !== false);
  const scored = scoreExam({ questions: activeQuestions, answers, settings: store.settings });
  user.completedAttemptsCount = (user.completedAttemptsCount || 0) + 1;
  const resultDto = {
    attemptId: '',
    examineeName: user.name,
    attemptNumber: user.completedAttemptsCount,
    submittedAt: new Date(),
    sectionScores: scored.sectionScores,
    rawScore: scored.rawScore,
    maxScore: scored.maxScore,
    iqScore: scored.iqScore,
    iqClassification: scored.iqClassification,
    personalityProfile: scored.personalityProfile,
    answerBreakdown: buildTemporaryAnswerBreakdown(scored.gradedAnswers, activeQuestions)
  };
  const attemptId = encodeDemoResultId(resultDto);
  resultDto.attemptId = attemptId;
  store.attempts.set(attemptId, resultDto);
  return { attemptId };
}

async function reserveOrCreatePreviewGrant(user, GrantModel, deps) {
  let grant = await reserveAvailableGrant(user.normalizedName, user.normalizedPhone, GrantModel);
  const allowFreePreview = deps.freePreviewMode ?? (!deps.ExamGrant && env.freePreviewMode);
  if (!grant && allowFreePreview) {
    await createGrant({
      nomineeName: user.name,
      nomineePhone: user.phone,
      source: 'admin_complimentary',
      amountPaid: 0
    });
    grant = await reserveAvailableGrant(user.normalizedName, user.normalizedPhone, GrantModel);
  }
  if (!grant) {
    throw new AppError('يرجى إتمام الدفع أو الحصول على تذكرة اختبار قبل البدء', 402, 'PAYMENT_REQUIRED');
  }
  return grant;
}

async function buildResumedExamResponse(existingInProgress, user, models, deps) {
  const [settings, questions] = await Promise.all([
    models.getSettingsFn(),
    models.QuestionModel.find({ isActive: true }).sort({ section: 1, order: 1 })
  ]);
  const now = deps.now ? new Date(deps.now) : new Date();
  const resumeState = resolveResumeState(existingInProgress, questions, now);
  if (resumeState.changed && typeof models.AttemptModel.findOneAndUpdate === 'function') {
    await models.AttemptModel.findOneAndUpdate(
      { _id: existingInProgress._id, userId: user._id, status: 'in_progress' },
      {
        $set: {
          currentQuestionIndex: resumeState.currentQuestionIndex,
          currentQuestionStartedAt: resumeState.currentQuestionStartedAt,
          savedAnswers: resumeState.savedAnswers
        }
      }
    );
  }
  return {
    attemptId: existingInProgress._id,
    grantId: existingInProgress.grantId,
    startedAt: existingInProgress.startedAt,
    examTitle: settings.examTitle,
    resumed: true,
    currentQuestionIndex: resumeState.currentQuestionIndex,
    remainingSeconds: resumeState.remainingSeconds,
    questionStarted: resumeState.questionStarted,
    readyToSubmit: resumeState.readyToSubmit,
    savedAnswers: resumeState.savedAnswers,
    questions: questions.map(toStudentQuestionDTO)
  };
}

async function startExam(user, deps = {}) {
  if (env.demoNoDbMode && !deps.ExamGrant) {
    return startDemoExam(user);
  }
  const models = {
    GrantModel: deps.ExamGrant || ExamGrant,
    QuestionModel: deps.Question || Question,
    AttemptModel: deps.Attempt || Attempt,
    getSettingsFn: deps.getOrCreateSettings || getOrCreateSettings
  };
  const existingInProgress = await models.AttemptModel.findOne({ userId: user._id, status: 'in_progress' });
  if (existingInProgress) {
    return buildResumedExamResponse(existingInProgress, user, models, deps);
  }
  const grant = await reserveOrCreatePreviewGrant(user, models.GrantModel, deps);
  try {
    const [settings, questions] = await Promise.all([
      models.getSettingsFn(),
      models.QuestionModel.find({ isActive: true }).sort({ section: 1, order: 1 })
    ]);
    const attempt = await models.AttemptModel.create({
      userId: user._id,
      attemptNumber: (user.completedAttemptsCount || 0) + 1,
      status: 'in_progress',
      grantId: grant._id,
      grantSource: grant.source,
      purchasedByUserId: grant.source === 'user_purchase' ? grant.buyerUserId : null,
      startedAt: new Date()
    });
    return {
      attemptId: attempt._id,
      grantId: grant._id,
      startedAt: attempt.startedAt,
      examTitle: settings.examTitle,
      questions: questions.map(toStudentQuestionDTO)
    };
  } catch (err) {
    await models.GrantModel.findByIdAndUpdate(grant._id, { $set: { status: 'available' } });
    throw err;
  }
}

function buildSubmissionPayload(scored) {
  return {
    answers: scored.gradedAnswers,
    sectionScores: scored.sectionScores,
    rawScore: scored.rawScore,
    maxScore: scored.maxScore,
    iqScore: scored.iqScore,
    iqClassification: scored.iqClassification,
    personalityProfile: scored.personalityProfile,
    status: 'submitted',
    submittedAt: new Date()
  };
}

async function submitExam(user, attemptId, answers, deps = {}) {
  if (env.demoNoDbMode && !deps.Attempt && String(attemptId).startsWith('demo_')) {
    return submitDemoExam(user, answers);
  }
  const AttemptModel = deps.Attempt || Attempt;
  const QuestionModel = deps.Question || Question;
  const UserModel = deps.User || User;
  const GrantModel = deps.ExamGrant || ExamGrant;
  const getSettingsFn = deps.getOrCreateSettings || getOrCreateSettings;

  const attempt = await AttemptModel.findOne({ _id: attemptId, userId: user._id });
  if (!attempt) throw new AppError('محاولة الاختبار غير موجودة', 404, 'NOT_FOUND');
  if (attempt.status === 'submitted') {
    throw new AppError('تم تسليم هذا الاختبار بالفعل', 409, 'ALREADY_SUBMITTED');
  }
  const [settings, questions] = await Promise.all([
    getSettingsFn(),
    QuestionModel.find({ isActive: true }).sort({ section: 1, order: 1 })
  ]);
  const combinedAnswers = mergeAnswers(attempt.savedAnswers, answers);
  const scored = scoreExam({ questions, answers: combinedAnswers, settings });
  const finalized = await AttemptModel.findOneAndUpdate(
    { _id: attemptId, userId: user._id, status: 'in_progress' },
    { $set: buildSubmissionPayload(scored) },
    { new: true }
  );
  if (!finalized) {
    throw new AppError('تم تسليم هذا الاختبار بالفعل', 409, 'ALREADY_SUBMITTED');
  }
  await Promise.all([
    consumeGrant(finalized.grantId, finalized._id, GrantModel),
    UserModel.findByIdAndUpdate(user._id, { $inc: { completedAttemptsCount: 1 } })
  ]);
  return { attemptId: finalized._id };
}

async function getAttemptResult(user, attemptId) {
  if (env.demoNoDbMode) {
    const cached = store.attempts.get(attemptId) || decodeDemoResultId(attemptId);
    if (!cached) throw new AppError('النتيجة غير موجودة', 404, 'NOT_FOUND');
    return { ...cached, attemptId };
  }
  const attempt = await Attempt.findById(attemptId).populate('userId', 'name');
  if (!attempt) throw new AppError('النتيجة غير موجودة', 404, 'NOT_FOUND');
  const ownerId = attempt.userId?._id?.toString() || attempt.userId?.toString();
  const buyerId = attempt.purchasedByUserId?.toString();
  const requesterId = user._id.toString();
  if (ownerId !== requesterId && buyerId !== requesterId) {
    throw new AppError('غير مصرح بعرض هذه النتيجة', 403, 'FORBIDDEN');
  }
  if (attempt.status !== 'submitted') {
    throw new AppError('لم يتم تسليم الاختبار بعد', 400, 'NOT_SUBMITTED');
  }
  const dto = toFinalResultDTO(attempt, attempt.userId);
  if (process.env.HIDE_RESULT_REVIEW !== 'true') {
    const qIds = (attempt.answers || []).map((a) => a.questionId).filter(Boolean);
    const questions = qIds.length ? await Question.find({ _id: { $in: qIds } }).lean() : [];
    dto.answerBreakdown = buildTemporaryAnswerBreakdown(attempt.answers, questions);
  }
  return dto;
}

async function getPublicExamSummary(deps = {}) {
  const demoMode = deps.demoNoDbMode ?? env.demoNoDbMode;
  const QuestionModel = deps.Question || Question;
  const activeQuestions = demoMode
    ? store.questions.filter((q) => q.isActive !== false)
    : await QuestionModel.find({ isActive: true }).select('section timeLimitSeconds').lean();

  const grouped = new Map();
  for (const q of activeQuestions) {
    const sec = Number(q.section);
    if (!Number.isFinite(sec)) continue;
    const prev = grouped.get(sec) || { section: sec, questionCount: 0, totalSeconds: 0 };
    prev.questionCount += 1;
    prev.totalSeconds += Number(q.timeLimitSeconds) || 0;
    grouped.set(sec, prev);
  }
  return Array.from(grouped.values()).sort((a, b) => a.section - b.section);
}

module.exports = { startExam, saveExamProgress, submitExam, getAttemptResult, getPublicExamSummary };
