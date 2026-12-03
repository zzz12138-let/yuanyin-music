const express = require('express');
const controller = require('../controllers/quizController');

const router = express.Router();

router.get('/daily', controller.daily);
router.get('/practice', controller.practice);
router.post('/answer', controller.answer);
router.get('/modes', controller.modes);
router.get('/guess', controller.guess);
router.post('/typed/answer', controller.typedAnswer);
router.get('/me', controller.me);
router.put('/setting', controller.setting);

module.exports = router;
