/**
 * 路由总入口。
 * 除 /health、/auth 公开接口与 /media 签名资源外，所有接口强制 JWT 鉴权。
 */
const express = require('express');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { userRateLimit } = require('../middlewares/userRateLimit');
const db = require('../config/db');
const { VERSION } = require('../utils/constants');
const authRoutes = require('./auth');
const userRoutes = require('./user');
const publicUserRoutes = require('./publicUser');
const demoRoutes = require('./demo');
const quizRoutes = require('./quiz');
const guestbookRoutes = require('./guestbook');
const toolRoutes = require('./tools');
const challengeRoutes = require('./challenges');
const relayRoutes = require('./relays');
const aiRoutes = require('./ai');
const tagAggregateRoutes = require('./tags');
const journalRoutes = require('./journal');
const featureRoutes = require('./features');
const collectRoutes = require('./collect');
const playlistRoutes = require('./playlist');
const collectionRoutes = require('./collection');
const adminRoutes = require('./admin');
const commentRoutes = require('./comment');
const followRoutes = require('./follow');
const notificationRoutes = require('./notification');
const messageRoutes = require('./message');
const blockRoutes = require('./block');
const communityRoutes = require('./community');
const recruitRoutes = require('./recruit');
const penaltyRoutes = require('./penalty');
const uploadRoutes = require('./upload');
const blockController = require('../controllers/blockController');
const reportController = require('../controllers/reportController');
const settingService = require('../services/settingService');
const mediaRoutes = require('./media');
const demoController = require('../controllers/demoController');
const quizModel = require('../models/quizModel');
const cleanupService = require('../services/cleanupService');
const features = require('../utils/features');
const metricsService = require('../services/metricsService');
const aiService = require('../services/aiService');

const router = express.Router();

router.get('/health', async (_req, res) => {
  try {
    await db.query('SELECT 1');
    const quiz = await quizModel.eligibleCount();
    return res.json({
      code: 200,
      message: 'ok',
      data: {
        status: 'ok', db: 'ok', version: VERSION, uptime: Math.round(process.uptime()), time: new Date().toISOString(),
        quiz: { eligibleDemos: quiz.demos, creators: quiz.creators, ready: quiz.demos >= 5 && quiz.creators >= 4 },
        jobs: cleanupService.getJobStatus(),
        features: features.all(),
        ai: await aiService.status(),
      },
    });
  } catch (err) {
    return res.status(503).json({ code: 503, message: 'service unavailable', data: { status: 'error', db: 'down' } });
  }
});

router.get('/site/status', async (_req, res) => {
  const settings = await settingService.getSettings();
  return res.json({
    code: 200,
    message: 'ok',
    data: {
      maintenance: settings.maintenance_mode === '1',
      notice: settings.maintenance_notice,
      version: VERSION,
      features: features.all(),
      ai: await aiService.status(),
      settings: {
        publishEnabled: settings.publish_enabled === '1',
        registerEnabled: settings.register_enabled === '1',
        interactionEnabled: settings.interaction_enabled === '1',
      },
    },
  });
});

// 签名媒体：由业务接口下发带签名地址，这里只校验签名
router.use('/media', mediaRoutes);

// 公开：登录 / 注册 / 验证码 / 找回密码
router.use('/auth', authRoutes);

router.post('/appeals/public', require('../controllers/penaltyController').publicAppeal);

// 以下全部需要登录，并统一做单用户 60 次/分钟限流
router.use(requireAuth);
router.use(userRateLimit);

router.post('/reports', reportController.create);
router.get('/reports/mine', require('../controllers/reportController').mine);
router.use('/comments', commentRoutes);
router.use('/follows', followRoutes);
router.use('/notifications', notificationRoutes);
router.use('/messages', messageRoutes);
router.use('/blacklist', blockRoutes);
router.use('/communities', communityRoutes);
router.use('/recruits', recruitRoutes);
router.use('/penalties', penaltyRoutes);
router.use('/uploads', uploadRoutes);
router.get('/privacy', blockController.getPrivacy);
router.put('/privacy', blockController.updatePrivacy);
router.use('/user', userRoutes);
router.use('/users', publicUserRoutes);
router.use('/demos', demoRoutes);
router.use('/quiz', quizRoutes);
router.use(guestbookRoutes);
router.use('/tools', toolRoutes);
router.use('/challenges', challengeRoutes);
router.use('/relays', relayRoutes);
router.use('/ai', aiRoutes);
router.use('/tags', tagAggregateRoutes);
router.use(journalRoutes);
router.use('/site/features', featureRoutes);
router.use('/collects', collectRoutes);
router.use('/playlists', playlistRoutes);
router.use('/collections', collectionRoutes);
router.get('/shares/:key', demoController.accessShare);

router.use('/manage-inner', requireAdmin, adminRoutes);

module.exports = router;
