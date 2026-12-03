const express = require('express');
const demoController = require('../controllers/demoController');
const { uploadDemoFiles, cleanupUploadTemp } = require('../middlewares/upload');
const { requireActiveAccount } = require('../middlewares/auth');
const { requirePublishEnabled } = require('../middlewares/systemGuard');
const { publishRateLimit } = require('../middlewares/userRateLimit');
const idempotency = require('../middlewares/idempotency');
const versionController = require('../controllers/versionController');
const creatorQuizController = require('../controllers/creatorQuizController');
const { requireFeature } = require('../utils/features');

const router = express.Router();

// 固定路径必须放在 /:id 之前
router.get('/availability', demoController.availability);
router.get('/mine/list', demoController.listMine);
router.get('/recycle/list', demoController.recycleList);

router.get('/', demoController.list);
router.post('/', requireActiveAccount, requirePublishEnabled, publishRateLimit, uploadDemoFiles, cleanupUploadTemp, idempotency, demoController.publish);

router.get('/:id', demoController.detail);
router.put('/:id/status', requireActiveAccount, demoController.toggleStatus);
router.put('/:id', requireActiveAccount, requirePublishEnabled, uploadDemoFiles, cleanupUploadTemp, demoController.update);
router.delete('/:id', demoController.remove);
router.post('/:id/play', demoController.reportPlay);
router.get('/:id/download', demoController.download);

// v0.25 版本记录
router.get('/:id/versions', requireFeature('VERSION_HISTORY'), versionController.detail);
router.post('/:id/versions', requireFeature('VERSION_HISTORY'), requireActiveAccount, requirePublishEnabled, uploadDemoFiles, cleanupUploadTemp, idempotency, versionController.create);
router.get('/:id/versions/:vid/play', requireFeature('VERSION_HISTORY'), versionController.play);
router.delete('/:id/versions/:vid', requireFeature('VERSION_HISTORY'), versionController.remove);

// v0.27 创作者自定义答题
router.get('/:id/quiz', requireFeature('CREATOR_QUIZ'), creatorQuizController.list);
router.post('/:id/quiz', requireFeature('CREATOR_QUIZ'), requireActiveAccount, creatorQuizController.create);
router.get('/:id/quiz/stats', requireFeature('CREATOR_QUIZ'), creatorQuizController.stats);
router.put('/:id/quiz/:quizId', requireFeature('CREATOR_QUIZ'), requireActiveAccount, creatorQuizController.update);
router.delete('/:id/quiz/:quizId', requireFeature('CREATOR_QUIZ'), requireActiveAccount, creatorQuizController.remove);
router.post('/:id/quiz/:quizId/answer', requireFeature('CREATOR_QUIZ'), creatorQuizController.answer);

router.post('/:id/restore', demoController.restore);
router.delete('/:id/permanent', demoController.permanentDelete);

router.post('/:id/share', demoController.createShare);
router.get('/:id/share', demoController.getShare);
router.delete('/:id/share', demoController.revokeShare);

module.exports = router;
