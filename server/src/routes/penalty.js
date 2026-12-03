const express = require('express');
const controller = require('../controllers/penaltyController');

const router = express.Router();

router.get('/mine', controller.mine);
router.post('/:id/appeal', controller.appeal);

router.post('/public', controller.publicAppeal);

module.exports = router;
