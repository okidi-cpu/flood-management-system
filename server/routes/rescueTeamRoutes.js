const express = require('express');
const router = express.Router();
const RescueTeamController = require('../controllers/rescueTeamController');
const { authenticateToken } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissionCheck');

router.use(authenticateToken);

router.get('/', checkPermission('manage_rescue_teams'), RescueTeamController.getAll);
router.post('/', checkPermission('manage_rescue_teams'), RescueTeamController.create);
router.put('/:id', checkPermission('manage_rescue_teams'), RescueTeamController.update);
router.delete('/:id', checkPermission('manage_rescue_teams'), RescueTeamController.delete);

module.exports = router;
