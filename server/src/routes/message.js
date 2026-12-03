const express = require('express');
const controller = require('../controllers/messageController');
const { publishRateLimit } = require('../middlewares/userRateLimit');
const idempotency = require('../middlewares/idempotency');

const router = express.Router();

router.get('/conversations', controller.conversations);
router.get('/unread', controller.unread);
router.delete('/conversations/:userId', controller.removeConversation);
router.get('/:userId', controller.messages);
router.post('/', publishRateLimit, idempotency, controller.send);
router.delete('/:id', controller.removeMessage);

module.exports = router;
