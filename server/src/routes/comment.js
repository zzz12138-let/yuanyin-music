const express = require('express');
const controller = require('../controllers/commentController');
const { publishRateLimit } = require('../middlewares/userRateLimit');
const idempotency = require('../middlewares/idempotency');

const router = express.Router();

router.get('/', controller.list);
router.post('/', publishRateLimit, idempotency, controller.create);
router.put('/settings', controller.toggle);
router.delete('/:id', controller.remove);
router.post('/:id/like', controller.like);
router.delete('/:id/like', controller.unlike);
router.put('/:id/pin', controller.pin);

module.exports = router;
