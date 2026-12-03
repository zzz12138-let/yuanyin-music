const express = require('express');
const controller = require('../controllers/notificationController');

const router = express.Router();

router.get('/', controller.list);
router.get('/unread', controller.unread);
router.put('/read-all', controller.readAll);
router.put('/:id/read', controller.read);

module.exports = router;
