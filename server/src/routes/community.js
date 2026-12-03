const express = require('express');
const controller = require('../controllers/communityController');
const { publishRateLimit } = require('../middlewares/userRateLimit');
const idempotency = require('../middlewares/idempotency');
const relayController = require('../controllers/relayController');
const { requireFeature } = require('../utils/features');

const router = express.Router();

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/my', controller.my);

// 帖子（放在 /:id 之前，避免被社群详情路由吞掉）
router.get('/posts/:postId', controller.postDetail);
router.put('/posts/:postId', controller.editPost);
router.delete('/posts/:postId', controller.deletePost);
router.put('/posts/:postId/pin', controller.pinPost);
router.put('/posts/:postId/feature', controller.featurePost);
router.post('/posts/:postId/like', controller.likePost);
router.delete('/posts/:postId/like', controller.unlikePost);

router.get('/:id/relays', requireFeature('RELAY'), relayController.list);
router.post('/:id/relays', requireFeature('RELAY'), relayController.createCommunity);
router.get('/:id', controller.detail);
router.put('/:id', controller.update);
router.post('/:id/join', controller.join);
router.post('/:id/apply', controller.apply);
router.get('/:id/applies', controller.applies);
router.put('/:id/applies/:applyId', controller.handleApply);
router.get('/:id/checkin', controller.checkinStatus);
router.post('/:id/checkin', controller.checkin);
router.get('/:id/posts', controller.posts);
router.post('/:id/posts', publishRateLimit, idempotency, controller.createPost);
router.get('/:id/members', controller.members);
router.delete('/:id/members/:userId', controller.removeMember);
router.get('/:id/blacklist', controller.blacklist);
router.post('/:id/blacklist/:userId', controller.addBlacklist);
router.delete('/:id/blacklist/:userId', controller.removeBlacklist);
router.post('/:id/exit', controller.exitCommunity);
router.delete('/:id', controller.dissolve);
router.post('/:id/dissolve/cancel', controller.cancelDissolve);
router.post('/:id/transfer', controller.transfer);

module.exports = router;
