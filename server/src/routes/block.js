const express = require('express');
const controller = require('../controllers/blockController');

const router = express.Router();

router.get('/', controller.list);
router.post('/:id', controller.block);
router.delete('/:id', controller.unblock);

module.exports = router;
