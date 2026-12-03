const express = require('express');
const controller = require('../controllers/collectionController');
const noteController = require('../controllers/noteController');
const { requireFeature } = require('../utils/features');

const router = express.Router();

router.get('/notes', requireFeature('COLLECT_NOTE'), noteController.list);
router.put('/note', requireFeature('COLLECT_NOTE'), noteController.save);
router.delete('/note/:demoId', requireFeature('COLLECT_NOTE'), noteController.remove);
router.get('/mine', controller.mine);
router.get('/trash', controller.trash);
router.get('/shared/:key', controller.shared);
router.get('/user/:userId', controller.userCollections);
router.post('/', controller.create);
router.get('/:id', controller.detail);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);
router.post('/:id/restore', controller.restore);
router.delete('/:id/permanent', controller.permanentRemove);
router.get('/:id/share', controller.getShare);
router.post('/:id/share', controller.createShare);
router.delete('/:id/share', controller.revokeShare);
router.post('/:id/items', controller.addItem);
router.delete('/:id/items/:demoId', controller.removeItem);
router.put('/:id/order', controller.order);

module.exports = router;
