const express = require('express');
const features = require('../utils/features');
const { ok } = require('../utils/http');
const router = express.Router();
router.get('/', (_req, res) => ok(res, features.all()));
module.exports = router;
