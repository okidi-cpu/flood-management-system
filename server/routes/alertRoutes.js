// server/routes/alertRoutes.js
const express = require('express');
const router = express.Router();
const AlertController = require('../controllers/alertController');
const { authenticateToken } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissionCheck');
const RequestValidator = require('../middleware/requestValidator');

// All routes require authentication
router.use(authenticateToken);

/**
 * POST /api/alerts
 * Create a new alert (System Operator+)
 */
router.post('/', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.create(req, res);
});

/**
 * GET /api/alerts
 * Get all alerts (System Operator+)
 */
router.get('/', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.getAll(req, res);
});

/**
 * GET /api/alerts/:id
 * Get alert by ID (System Operator+)
 */
router.get('/:id', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.getById(req, res);
});

/**
 * PATCH /api/alerts/:id/status
 * Update alert status (System Operator+)
 */
router.patch('/:id/status', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.updateStatus(req, res);
});

/**
 * PUT /api/alerts/:id
 * Update alert (System Operator+)
 */
router.put('/:id', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.updateStatus(req, res);
});

/**
 * DELETE /api/alerts/:id
 * Delete alert (System Operator+)
 */
router.delete('/:id', checkPermission('manage_alerts'), async (req, res) => {
    await AlertController.delete(req, res);
});

module.exports = router;
