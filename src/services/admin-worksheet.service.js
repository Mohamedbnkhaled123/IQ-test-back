const Worksheet = require('../models/worksheet.model');
const WorksheetGrant = require('../models/worksheet-grant.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { store } = require('./demo-store.service');

async function listAdminWorksheets() {
  if (env.demoNoDbMode) return store.worksheets;
  return Worksheet.find().sort({ order: 1 });
}

async function createAdminWorksheet(payload) {
  if (env.demoNoDbMode) {
    const item = { ...payload, _id: `demo_ws_${Date.now()}` };
    store.worksheets.push(item);
    return item;
  }
  return Worksheet.create(payload);
}

async function updateAdminWorksheet(id, payload) {
  if (env.demoNoDbMode) {
    const idx = store.worksheets.findIndex((w) => w._id === id);
    if (idx === -1) throw new AppError('الشيت غير موجود', 404, 'NOT_FOUND');
    store.worksheets[idx] = { ...store.worksheets[idx], ...payload };
    return store.worksheets[idx];
  }
  const updated = await Worksheet.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
  if (!updated) throw new AppError('الشيت غير موجود', 404, 'NOT_FOUND');
  return updated;
}

async function deleteAdminWorksheet(id) {
  if (env.demoNoDbMode) {
    const idx = store.worksheets.findIndex((w) => w._id === id);
    if (idx === -1) throw new AppError('الشيت غير موجود', 404, 'NOT_FOUND');
    store.worksheets.splice(idx, 1);
    store.worksheetGrants = store.worksheetGrants.filter((g) => String(g.worksheetId) !== String(id));
    return { deletedId: id };
  }
  const deleted = await Worksheet.findByIdAndDelete(id);
  if (!deleted) throw new AppError('الشيت غير موجود', 404, 'NOT_FOUND');
  await WorksheetGrant.deleteMany({ worksheetId: deleted._id });
  return { deletedId: deleted._id };
}

async function grantWorksheetAccess({ userId, worksheetId, amountPaid = 0 }) {
  if (env.demoNoDbMode) {
    const grant = { _id: `demo_wg_${Date.now()}`, userId, worksheetId, amountPaid, source: 'manual_admin', status: 'available' };
    store.worksheetGrants.push(grant);
    return grant;
  }
  return WorksheetGrant.create({ userId, worksheetId, amountPaid, source: 'manual_admin', status: 'available' });
}

module.exports = {
  listAdminWorksheets,
  createAdminWorksheet,
  updateAdminWorksheet,
  deleteAdminWorksheet,
  grantWorksheetAccess
};
