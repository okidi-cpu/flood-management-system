const express = require('express');
const router = express.Router();
const EvacuationController = require('../controllers/evacuationController');
const { authenticateToken } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissionCheck');

router.use(authenticateToken);

router.get('/', checkPermission('manage_evacuation'), EvacuationController.getAll);
router.post('/', checkPermission('manage_evacuation'), EvacuationController.create);
router.put('/:id', checkPermission('manage_evacuation'), EvacuationController.update);
router.delete('/:id', checkPermission('manage_evacuation'), EvacuationController.delete);

module.exports = router;
