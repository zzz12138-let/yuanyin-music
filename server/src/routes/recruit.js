const express = require('express');
const controller = require('../controllers/recruitController');
const { publishRateLimit } = require('../middlewares/userRateLimit');

const router = express.Router();

router.get('/', controller.list);
router.post('/', publishRateLimit, controller.create);
router.get('/mine', controller.mine);
router.get('/:id', controller.detail);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);
router.put('/:id/status', controller.setStatus);
router.put('/:id/results', controller.setResults);
router.put('/:id/reactivate', controller.reactivate);
router.post('/:id/apply', controller.apply);

module.exports = router;
