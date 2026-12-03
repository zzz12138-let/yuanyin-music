const express = require('express');
const controller = require('../controllers/userPublicController');

const router = express.Router();

router.get('/search', controller.search);
router.get('/:id', controller.profile);
router.get('/:id/demos', controller.demos);
router.get('/:id/dynamics', controller.dynamics);

module.exports = router;
