const express = require('express');
const adminController = require('../controllers/adminController');
const penaltyController = require('../controllers/penaltyController');
const challengeController = require('../controllers/challengeController');
const challengeQuizController = require('../controllers/challengeQuizController');
const relayController = require('../controllers/relayController');

const router = express.Router();

router.get('/users', adminController.listUsers);
router.put('/users/:id/status', adminController.setUserStatus);
router.put('/users/:id/password', adminController.resetUserPassword);
router.post('/users/batch', adminController.batchUsers);

router.get('/demos', adminController.listDemos);
router.put('/demos/:id/featured', adminController.setDemoFeatured);
router.put('/demos/:id/public', adminController.setDemoPublic);
router.delete('/demos/:id', adminController.deleteDemo);
router.delete('/demos/:id/purge', adminController.purgeDemo);
router.post('/demos/batch', adminController.batchDemos);
router.get('/comments', adminController.listComments);
router.post('/comments/batch', adminController.batchContents);
router.get('/posts', adminController.listPosts);
router.post('/posts/batch', adminController.batchContents);

router.get('/reports', adminController.listReports);
router.put('/reports/:id', adminController.updateReportStatus);
router.post('/reports/batch', adminController.batchReports);
router.get('/settings', adminController.getSettings);
router.put('/settings', adminController.updateSetting);
router.get('/logs', adminController.listLogs);
router.get('/sensitive-logs', adminController.listSensitiveLogs);
router.get('/sensitive-words', adminController.listSensitiveWords);
router.post('/sensitive-words', adminController.createSensitiveWord);
router.post('/sensitive-words/batch', adminController.importSensitiveWords);
router.delete('/sensitive-words/:id', adminController.deleteSensitiveWord);
router.get('/dashboard', adminController.dashboard);
router.get('/features', adminController.getFeatureFlags);
router.put('/features', adminController.updateFeatureFlag);
router.get('/ai/config', adminController.getAiConfig);
router.put('/ai/config', adminController.updateAiConfig);
router.get('/ai/stats', adminController.getAiStats);
router.get('/system', adminController.systemStatus);
router.post('/system/reset-rate-limit', adminController.resetRateLimit);
router.post('/system/cleanup-logs', adminController.cleanupLogs);
router.post('/system/cleanup-expired', adminController.cleanupExpired);
router.get('/reports/daily.csv', adminController.exportDailyReport);

router.post('/challenges', challengeController.create);
router.put('/challenges/:id', challengeController.update);
router.put('/challenges/:id/feature', challengeController.feature);
router.get('/challenges/:id/quiz', challengeQuizController.adminList);
router.post('/challenges/:id/quiz/generate', challengeQuizController.generate);
router.delete('/challenges/:id/quiz/:quizId', challengeQuizController.remove);
router.get('/challenges/:id/quiz/stats', challengeQuizController.adminStats);
router.post('/relays', require('../utils/features').requireFeature('RELAY'), relayController.createGlobal);
router.put('/relays/:id/status', require('../utils/features').requireFeature('RELAY'), relayController.updateStatus);

router.get('/penalties', penaltyController.list);
router.post('/penalties', penaltyController.create);
router.get('/appeals', penaltyController.appeals);
router.put('/appeals/:id', penaltyController.handleAppeal);

module.exports = router;
