const express = require('express');
const authController = require('../controllers/authController');
const { rateLimit } = require('../middlewares/rateLimit');

const router = express.Router();

// 验证码、注册、登录、找回密码：IP 维度 1 分钟最多 5 次
router.post('/sms/send', rateLimit({ max: 5, prefix: 'sms' }), authController.sendSms);
router.post('/register', rateLimit({ max: 5, prefix: 'register' }), authController.register);
// v0.11：同一 IP 10 分钟内最多尝试登录 10 次
router.post('/login', rateLimit({ max: 10, windowMs: 10 * 60 * 1000, prefix: 'login' }), authController.login);
router.post('/reset-password', rateLimit({ max: 5, prefix: 'reset' }), authController.resetPassword);
router.get('/check-username', rateLimit({ max: 30, prefix: 'checkname' }), authController.checkUsername);
router.get('/debug/code', authController.peekCode);

module.exports = router;
