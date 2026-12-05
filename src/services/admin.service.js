const User = require('../models/user.model');
const Question = require('../models/question.model');
const ExamGrant = require('../models/exam-grant.model');
const Attempt = require('../models/attempt.model');
const Payment = require('../models/payment.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { toUserDTO, toFinalResultDTO, toSettingsDTO } = require('../utils/sanitizer.util');
const { getOrCreateSettings, createGrant } = require('./grant.service');
const { store, getDemoAdminOverview } = require('./demo-store.service');

async function getAdminOverview() {
  if (env.demoNoDbMode) return getDemoAdminOverview();
  const [users, attempts, grants, payments, settings] = await Promise.all([
    User.find().sort({ createdAt: -1 }),
    Attempt.find({ status: 'submitted' }).populate('userId', 'name phone').sort({ submittedAt: -1 }),
    ExamGrant.find().sort({ createdAt: -1 }),
    Payment.find().populate('buyerUserId', 'name phone').sort({ createdAt: -1 }),
    getOrCreateSettings()
  ]);
  const totalRevenue = payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + (Number(p.expectedAmount) || 0), 0);
  return {
    stats: {
      totalUsers: users.length,
      totalAttempts: attempts.length,
      availableGrants: grants.filter((g) => g.status === 'available').length,
      totalPayments: payments.length,
      totalRevenue
    },
    settings: toSettingsDTO(settings),
    users: users.map(toUserDTO),
    attempts: attempts.map((a) => toFinalResultDTO(a, a.userId)),
    grants,
    payments
  };
}

async function listQuestions() {
  if (env.demoNoDbMode) return store.questions;
  return Question.find().sort({ section: 1, order: 1 });
}

async function createQuestion(payload) {
  if (env.demoNoDbMode) {
    const item = { ...payload, _id: `demo_q_${Date.now()}` };
    store.questions.push(item);
    return item;
  }
  return Question.create(payload);
}

async function updateQuestion(questionId, payload) {
  if (env.demoNoDbMode) {
    const idx = store.questions.findIndex((q) => q._id === questionId);
    if (idx === -1) throw new AppError('السؤال غير موجود', 404, 'NOT_FOUND');
    store.questions[idx] = { ...store.questions[idx], ...payload };
    return store.questions[idx];
  }
  const updated = await Question.findByIdAndUpdate(questionId, payload, { new: true, runValidators: true });
  if (!updated) throw new AppError('السؤال غير موجود', 404, 'NOT_FOUND');
  return updated;
}

async function deleteQuestion(questionId) {
  if (env.demoNoDbMode) {
    const idx = store.questions.findIndex((q) => q._id === questionId);
    if (idx === -1) throw new AppError('السؤال غير موجود', 404, 'NOT_FOUND');
    store.questions.splice(idx, 1);
    return { deletedId: questionId };
  }
  const deleted = await Question.findByIdAndDelete(questionId);
  if (!deleted) throw new AppError('السؤال غير موجود', 404, 'NOT_FOUND');
  return { deletedId: deleted._id };
}

async function getSettings() {
  return toSettingsDTO(await getOrCreateSettings());
}

async function updateSettings(payload) {
  if (env.demoNoDbMode) {
    Object.assign(store.settings, payload);
    return toSettingsDTO(store.settings);
  }
  const settings = await getOrCreateSettings();
  Object.assign(settings, payload);
  await settings.save();
  return toSettingsDTO(settings);
}

async function createAdminGrant(payload) {
  return createGrant({
    nomineeName: payload.nomineeName,
    nomineePhone: payload.nomineePhone,
    source: payload.source || 'admin_complimentary',
    amountPaid: payload.amountPaid || 0
  });
}

async function deleteAdminGrant(grantId) {
  const deleted = await ExamGrant.findOneAndDelete({ _id: grantId, status: 'available' });
  if (!deleted) {
    const existing = await ExamGrant.findById(grantId).select('status');
    if (!existing) throw new AppError('التذكرة غير موجودة', 404, 'NOT_FOUND');
    throw new AppError('لا يمكن حذف تذكرة مستخدمة أو قيد الاستخدام', 400, 'GRANT_IN_USE');
  }
  return { deletedId: grantId };
}

function resolveUploadedImage(file) {
  if (!file || !file.buffer || !file.mimetype) {
    throw new AppError('يرجى اختيار صورة صالحة للرفع', 400, 'IMAGE_REQUIRED');
  }
  const base64 = file.buffer.toString('base64');
  return { imageUrl: `data:${file.mimetype};base64,${base64}` };
}

module.exports = {
  getAdminOverview,
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  getSettings,
  updateSettings,
  createAdminGrant,
  deleteAdminGrant,
  resolveUploadedImage
};
