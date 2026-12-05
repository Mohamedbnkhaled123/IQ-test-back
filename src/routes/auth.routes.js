const express = require('express');
const authController = require('../controllers/auth.controller');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { registerSchema, loginSchema, adminLoginSchema } = require('../validators/auth.validator');

const router = express.Router();
const userAuthLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
const adminAuthLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'تم تجاوز محاولات تسجيل دخول الإدارة، يرجى الانتظار 15 دقيقة'
});

router.get('/config', authController.getConfig);
router.post('/register', userAuthLimiter, validate(registerSchema), authController.register);
router.post('/login', userAuthLimiter, validate(loginSchema), authController.login);
router.post('/admin/login', adminAuthLimiter, validate(adminLoginSchema), authController.adminLogin);

module.exports = router;
