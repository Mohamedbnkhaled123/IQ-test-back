const { AppError } = require('../utils/app-error');

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();

  return (req, _res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      if (hits.size > 2000) {
        for (const [k, v] of hits.entries()) {
          if (now >= v.resetAt) hits.delete(k);
        }
      }
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      return next(
        new AppError(
          message || 'تم تجاوز الحد المسموح من المحاولات، يرجى الانتظار قليلاً والمحاولة لاحقاً',
          429,
          'RATE_LIMITED'
        )
      );
    }
    return next();
  };
}

module.exports = { createRateLimiter };
