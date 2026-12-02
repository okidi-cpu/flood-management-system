// server/routes/incidentRoutes.js
const express = require('express');
const router = express.Router();
const IncidentController = require('../controllers/incidentController');
const { authenticateToken } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissionCheck');

// All routes require authentication
router.use(authenticateToken);

/**
 * POST /api/incidents
 * Create a new incident (Emergency Responder+)
 */
router.post('/', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.create(req, res);
});

/**
 * GET /api/incidents
 * Get all incidents (authenticated users)
 */
router.get('/', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.getAll(req, res);
});

/**
 * GET /api/incidents/:id
 * Get incident by ID (authenticated users)
 */
router.get('/:id', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.getById(req, res);
});

/**
 * PATCH /api/incidents/:id/status
 * Update incident status (Emergency Responder+)
 */
router.patch('/:id/status', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.updateStatus(req, res);
});

/**
 * PUT /api/incidents/:id
 * Update incident (Emergency Responder+)
 */
router.put('/:id', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.update(req, res);
});

/**
 * DELETE /api/incidents/:id
 * Delete incident (Emergency Responder+)
 */
router.delete('/:id', checkPermission('manage_incidents'), async (req, res) => {
    await IncidentController.delete(req, res);
});

module.exports = router;
