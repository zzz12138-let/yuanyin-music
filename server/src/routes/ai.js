const express = require('express');
const controller = require('../controllers/aiController');
const { requireFeature } = require('../utils/features');
const router = express.Router();
router.get('/status', controller.status);
router.get('/quota', controller.quota);
router.post('/:capability', requireFeature('AI_ASSISTANT'), controller.call);
module.exports = router;
