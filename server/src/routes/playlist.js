const express = require('express');
const playlistController = require('../controllers/playlistController');
const { requireActiveAccount } = require('../middlewares/auth');

const router = express.Router();

router.get('/', playlistController.list);
router.post('/', requireActiveAccount, playlistController.create);
router.get('/:id', playlistController.detail);
router.delete('/:id', playlistController.remove);
router.post('/:id/restore', playlistController.restore);
router.post('/:id/items', requireActiveAccount, playlistController.addItem);
router.delete('/:id/items/:demoId', playlistController.removeItem);
router.put('/:id/reorder', playlistController.reorder);
router.post('/:id/collect', playlistController.collectToggle);

module.exports = router;
