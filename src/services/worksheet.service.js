const Worksheet = require('../models/worksheet.model');
const WorksheetGrant = require('../models/worksheet-grant.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { toPublicWorksheetDTO } = require('../utils/sanitizer.util');
const { store } = require('./demo-store.service');
const { evaluateAndRecordPayment } = require('./payment.service');

function matchesFilter(item, filters) {
  if (item.isActive === false) return false;
  if (filters.ageGroup && item.ageGroup !== filters.ageGroup) return false;
  if (filters.difficulty && item.difficulty !== filters.difficulty) return false;
  if (filters.exerciseCategory && item.exerciseCategory !== filters.exerciseCategory) return false;
  if (filters.bundleType && item.bundleType !== filters.bundleType) return false;
  return true;
}

async function listPublicWorksheets(filters = {}) {
  if (env.demoNoDbMode) {
    return store.worksheets
      .filter((w) => matchesFilter(w, filters))
      .sort((a, b) => a.order - b.order)
      .map(toPublicWorksheetDTO);
  }
  const query = { isActive: true };
  if (filters.ageGroup) query.ageGroup = filters.ageGroup;
  if (filters.difficulty) query.difficulty = filters.difficulty;
  if (filters.exerciseCategory) query.exerciseCategory = filters.exerciseCategory;
  if (filters.bundleType) query.bundleType = filters.bundleType;
  const rows = await Worksheet.find(query).sort({ order: 1 });
  return rows.map(toPublicWorksheetDTO);
}

async function listMyWorksheetGrants(user) {
  if (env.demoNoDbMode) {
    return store.worksheetGrants.filter((g) => g.userId === user._id && g.status === 'available');
  }
  return WorksheetGrant.find({ userId: user._id, status: 'available' })
    .populate('worksheetId')
    .sort({ createdAt: -1 });
}

async function purchaseWorksheet(user, worksheetId, file, deps = {}) {
  const SheetModel = deps.Worksheet || Worksheet;
  const GrantModel = deps.WorksheetGrant || WorksheetGrant;
  const sheet = env.demoNoDbMode
    ? store.worksheets.find((w) => w._id === worksheetId)
    : await SheetModel.findById(worksheetId);
  if (!sheet || sheet.isActive === false) {
    throw new AppError('الشيت المطلوب غير موجود', 404, 'NOT_FOUND');
  }
  if (!sheet.price || sheet.price <= 0) {
    throw new AppError('هذا الشيت متاح للمعاينة المجانية فقط حالياً لحين إضافة النسخة الكاملة', 400, 'NOT_FOR_SALE');
  }
  const payFn = deps.evaluateAndRecordPayment || evaluateAndRecordPayment;
  const payment = await payFn({
    user, method: 'instapay', expectedAmount: sheet.price, paymentType: 'self_purchase', file
  });
  const grant = await GrantModel.create({
    userId: user._id, worksheetId: sheet._id, paymentId: payment._id, amountPaid: sheet.price, source: 'purchase'
  });
  return { payment, grant };
}

async function getWorksheetDownload(user, worksheetId, deps = {}) {
  const SheetModel = deps.Worksheet || Worksheet;
  const GrantModel = deps.WorksheetGrant || WorksheetGrant;
  const sheet = env.demoNoDbMode
    ? store.worksheets.find((w) => w._id === worksheetId)
    : await SheetModel.findById(worksheetId);
  if (!sheet) throw new AppError('الشيت غير موجود', 404, 'NOT_FOUND');
  const grant = env.demoNoDbMode
    ? store.worksheetGrants.find((g) => g.userId === user._id && g.worksheetId === worksheetId && g.status === 'available')
    : await GrantModel.findOne({ userId: user._id, worksheetId: sheet._id, status: 'available' });
  if (!grant) {
    throw new AppError('يرجى شراء النسخة الكاملة أولاً قبل التحميل', 402, 'PAYMENT_REQUIRED');
  }
  if (!sheet.fullDownloadUrl) {
    throw new AppError('لم يتم رفع رابط النسخة الكاملة بعد، تواصل معنا عبر واتساب', 404, 'FULL_FILE_PENDING');
  }
  return { worksheetId: sheet._id, title: sheet.title, downloadUrl: sheet.fullDownloadUrl };
}

module.exports = {
  listPublicWorksheets,
  listMyWorksheetGrants,
  purchaseWorksheet,
  getWorksheetDownload
};
