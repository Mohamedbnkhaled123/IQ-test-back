const { env } = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const app = require('../src/app');

const PUBLIC_NO_DB_PATHS = ['/', '/api/health'];

module.exports = async (req, res) => {
  const pathOnly = (req.url || '/').split('?')[0];
  if (env.hasMongoUri && !PUBLIC_NO_DB_PATHS.includes(pathOnly) && !pathOnly.startsWith('/exam-images/')) {
    try {
      await connectDB();
    } catch (err) {
      console.error('Database connection failed:', err);
      return res.status(503).json({
        success: false,
        message: 'تعذر الاتصال بقاعدة البيانات مؤقتاً، يرجى المحاولة بعد قليل',
        code: 'DB_CONNECTION_FAILED'
      });
    }
  }
  return app(req, res);
};
