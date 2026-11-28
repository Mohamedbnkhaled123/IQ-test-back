const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const { env } = require('../config/env');
const { AppError } = require('../utils/app-error');
const { normalizeArabicText, normalizePhone, calculateAge } = require('../utils/normalize.util');
const { toUserDTO } = require('../utils/sanitizer.util');
const { store, findOrCreateDemoUser, findDemoUser } = require('./demo-store.service');
const { getOrCreateSettings } = require('./grant.service');

function signUserToken(user) {
  const payload = { role: 'user', userId: user._id.toString() };
  if (env.demoNoDbMode) payload.userProfile = toUserDTO(user);
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });
}

async function registerUser(payload) {
  const normalizedName = normalizeArabicText(payload.name);
  const normalizedPhone = normalizePhone(payload.phone);
  if (!normalizedName || normalizedPhone.length < 8) {
    throw new AppError('يرجى إدخال اسم ورقم تليفون صحيحين', 400, 'INVALID_IDENTITY');
  }
  if (env.demoNoDbMode) {
    const demoUser = findOrCreateDemoUser(payload);
    return { token: signUserToken(demoUser), user: toUserDTO(demoUser) };
  }
  let user = await User.findOne({ normalizedName, normalizedPhone });
  if (!user) {
    user = await User.create({
      name: payload.name.trim(),
      normalizedName,
      phone: payload.phone.trim(),
      normalizedPhone,
      dateOfBirth: new Date(payload.dateOfBirth),
      age: calculateAge(payload.dateOfBirth),
      occupation: payload.occupation.trim(),
      hobbies: payload.hobbies.trim(),
      selfIqRating: payload.selfIqRating
    });
  }
  return { token: signUserToken(user), user: toUserDTO(user) };
}

async function loginUser({ name, phone }) {
  const normalizedName = normalizeArabicText(name);
  const normalizedPhone = normalizePhone(phone);
  const user = env.demoNoDbMode
    ? findDemoUser(name, phone)
    : await User.findOne({ normalizedName, normalizedPhone });
  if (!user) {
    throw new AppError('لم يتم العثور على حساب مطابق، يرجى التسجيل أولاً', 404, 'USER_NOT_FOUND');
  }
  return { token: signUserToken(user), user: toUserDTO(user) };
}

function hashAdminPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyAdminPassword(password, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex || !password) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

async function resolveAdminSettings(deps = {}) {
  if (deps.getSettings) return deps.getSettings();
  if (env.demoNoDbMode) return store.settings;
  return getOrCreateSettings();
}

async function getAuthConfig(deps = {}) {
  let adminConfigured = false;
  if (!env.adminNoPasswordMode) {
    const settings = await resolveAdminSettings(deps);
    adminConfigured = Boolean(settings?.adminUsername && settings?.adminPasswordHash);
  }
  return {
    freePreviewMode: env.freePreviewMode,
    adminNoPasswordMode: env.adminNoPasswordMode,
    adminConfigured
  };
}

async function loginAdmin({ username = '', password = '' } = {}, deps = {}) {
  if (env.adminNoPasswordMode) {
    const token = jwt.sign({ role: 'admin', username: 'admin' }, env.jwtSecret, { expiresIn: '30d' });
    return { token, admin: { username: 'admin' } };
  }
  const settings = await resolveAdminSettings(deps);
  const cleanUser = String(username || '').trim();
  if (!settings.adminPasswordHash) {
    if (cleanUser.length < 2 || String(password).length < 4) {
      throw new AppError('أدخل اسم مستخدم (حرفان على الأقل) وكلمة مرور (4 أحرف على الأقل) لتعيين حساب الإدارة', 400, 'SETUP_REQUIRED');
    }
    settings.adminUsername = cleanUser;
    settings.adminPasswordHash = hashAdminPassword(password);
    if (typeof settings.save === 'function') await settings.save();
  } else if (cleanUser !== settings.adminUsername || !verifyAdminPassword(password, settings.adminPasswordHash)) {
    throw new AppError('بيانات دخول الأدمن غير صحيحة', 401, 'INVALID_CREDENTIALS');
  }
  const token = jwt.sign({ role: 'admin', username: settings.adminUsername }, env.jwtSecret, { expiresIn: '30d' });
  return { token, admin: { username: settings.adminUsername } };
}

module.exports = { registerUser, loginUser, loginAdmin, getAuthConfig };
