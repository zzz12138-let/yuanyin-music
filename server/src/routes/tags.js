const express = require('express');
const controller = require('../controllers/tagAggregateController');
const { requireFeature } = require('../utils/features');
const router = express.Router();
router.get('/:name/aggregate', requireFeature('TAG_AGGREGATE'), controller.aggregate);
module.exports = router;
