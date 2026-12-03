const express = require('express');
const controller = require('../controllers/journalController');
const { requireFeature } = require('../utils/features');
const router = express.Router();
router.get('/demos/:id/journal', requireFeature('JOURNAL'), controller.get);
router.put('/demos/:id/journal', requireFeature('JOURNAL'), controller.save);
router.delete('/demos/:id/journal', requireFeature('JOURNAL'), controller.remove);
module.exports = router;
