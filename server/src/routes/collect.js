const express = require('express');
const collectController = require('../controllers/collectController');

const router = express.Router();

router.get('/', collectController.list);
router.post('/:id', collectController.toggle);

module.exports = router;
