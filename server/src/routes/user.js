const express = require('express');
const userController = require('../controllers/userController');
const { uploadAvatar, cleanupUploadTemp } = require('../middlewares/upload');

const router = express.Router();

router.get('/me', userController.getMe);
router.get('/export', userController.exportData);
router.put('/nickname', userController.updateNickname);
router.put('/password', userController.updatePassword);
router.put('/profile', userController.updateProfile);
router.put('/tags', userController.updateTags);
router.put('/quiz-notify', userController.updateQuizNotify);
router.post('/avatar', uploadAvatar, cleanupUploadTemp, userController.uploadAvatarHandler);
router.post('/deactivate', userController.deactivate);
router.post('/deactivate/cancel', userController.cancelDeactivateHandler);

module.exports = router;
