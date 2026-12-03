const express = require('express');
const controller = require('../controllers/followController');

const router = express.Router();

router.get('/feed', controller.feed);
router.get('/:id/status', controller.status);
router.get('/:id/stats', controller.stats);
router.get('/:id/following', controller.followingList);
router.get('/:id/followers', controller.followerList);
router.post('/:id', controller.follow);
router.delete('/:id', controller.unfollow);

module.exports = router;
