const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const hasMongoUri = Boolean(process.env.MONGODB_URI);

const isProduction = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
const rawJwtSecret = String(process.env.JWT_SECRET || '').trim();
if (isProduction && !rawJwtSecret) {
  throw new Error('JWT_SECRET environment variable is required in production');
}

const env = {
  port: Number(process.env.PORT) || 5000,
  hasMongoUri,
  demoNoDbMode: !hasMongoUri && process.env.NODE_ENV !== 'test',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/iq_quiz',
  jwtSecret: rawJwtSecret || 'dev_iq_quiz_jwt_secret_change_in_prod',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  instapayHandle: process.env.INSTAPAY_HANDLE || '',
  instapayPhone: process.env.INSTAPAY_PHONE || '01116112173',
  adminWhatsapp: process.env.ADMIN_WHATSAPP || '201116112173',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  freePreviewMode: process.env.EXAM_FREE_PREVIEW_MODE === 'true' || (!hasMongoUri && process.env.EXAM_FREE_PREVIEW_MODE !== 'false'),
  adminNoPasswordMode: process.env.ADMIN_NO_PASSWORD_MODE === 'true'
};

module.exports = { env };
