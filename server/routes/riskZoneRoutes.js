const express = require('express');
const router = express.Router();
const RiskZoneController = require('../controllers/riskZoneController');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/', RiskZoneController.getAll);
router.post('/', authorizeRole('Administrator', 'System Operator'), RiskZoneController.create);
router.put('/:id', authorizeRole('Administrator', 'System Operator'), RiskZoneController.update);
router.delete('/:id', authorizeRole('Administrator'), RiskZoneController.delete);

module.exports = router;
