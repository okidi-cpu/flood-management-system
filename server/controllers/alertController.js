// server/controllers/alertController.js
const Alert = require('../models/Alert');
const logger = require('../utils/logger');
const websocketManager = require('../utils/websocketManager');

class AlertController {
    /**
     * Create a new alert
     */
    static async create(req, res) {
        try {
            const { title, message, type, zone, status } = req.body;

            // Validation
            if (!title || !message || !type || !zone) {
                return res.status(400).json({
                    success: false,
                    message: 'Title, message, type, and zone are required'
                });
            }

            const validTypes = ['Critical', 'High', 'Moderate', 'Low', 'Info'];
            if (!validTypes.includes(type)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid alert type. Must be: Critical, High, Moderate, Low, or Info'
                });
            }

            const validStatuses = ['Active', 'Acknowledged', 'Resolved', 'Inactive'];
            const alertStatus = status || 'Active';
            if (!validStatuses.includes(alertStatus)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid status'
                });
            }

            const alert = await Alert.create({
                title,
                message,
                type,
                zone,
                status: alertStatus,
                created_by: req.user.id
            });

            // Broadcast real-time alert to all connected clients
            websocketManager.broadcastAlert({
                alert_id: alert.alertId,
                title,
                message,
                type,
                zone,
                status: alertStatus,
                created_at: new Date()
            });

            logger.info('Alert created successfully', { alertId: alert.alertId, user: req.user.id });

            res.status(201).json({
                success: true,
                message: 'Alert created successfully',
                data: alert
            });

        } catch (error) {
            logger.error('Create alert error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to create alert',
                error: error.message
            });
        }
    }

    /**
     * Get all alerts
     */
    static async getAll(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 100;
            const offset = parseInt(req.query.offset) || 0;
            
            const alerts = await Alert.getAll(limit, offset);
            
            res.json({
                success: true,
                data: alerts,
                total: alerts.length,
                limit,
                offset
            });
            
        } catch (error) {
            logger.error('Get alerts error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get alerts',
                error: error.message
            });
        }
    }

    /**
     * Get alert by ID
     */
    static async getById(req, res) {
        try {
            const alert = await Alert.getById(req.params.id);
            
            if (!alert) {
                return res.status(404).json({
                    success: false,
                    message: 'Alert not found'
                });
            }
            
            res.json({
                success: true,
                data: alert
            });
            
        } catch (error) {
            logger.error('Get alert by ID error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get alert',
                error: error.message
            });
        }
    }

    /**
     * Update alert status
     */
    static async updateStatus(req, res) {
        try {
            const { status } = req.body;
            const alertId = req.params.id;

            if (!status) {
                return res.status(400).json({
                    success: false,
                    message: 'Status is required'
                });
            }

            const success = await Alert.updateStatus(alertId, status, req.user.id);

            if (!success) {
                return res.status(404).json({
                    success: false,
                    message: 'Alert not found or update failed'
                });
            }

            // Get updated alert data for broadcast
            const alert = await Alert.getById(alertId);
            if (alert) {
                // Broadcast real-time alert update
                websocketManager.broadcastAlert({
                    alert_id: alert.alertId,
                    title: alert.title,
                    message: alert.message,
                    type: alert.type,
                    zone: alert.zone,
                    status: status,
                    updated_at: new Date()
                });
            }

            res.json({
                success: true,
                message: 'Alert status updated successfully'
            });

        } catch (error) {
            logger.error('Update alert status error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to update alert status',
                error: error.message
            });
        }
    }

    /**
     * Delete alert
     */
    static async delete(req, res) {
        try {
            const alertId = req.params.id;
            
            // Get alert data before deletion for broadcast
            const alert = await Alert.getById(alertId);
            
            const success = await Alert.delete(alertId);

            if (!success) {
                return res.status(404).json({
                    success: false,
                    message: 'Alert not found'
                });
            }

            // Broadcast alert deletion
            if (alert) {
                websocketManager.broadcastAlert({
                    alert_id: alertId,
                    title: alert.title,
                    message: alert.message,
                    type: alert.type,
                    zone: alert.zone,
                    status: 'Deleted',
                    deleted_at: new Date()
                });
            }

            res.json({
                success: true,
                message: 'Alert deleted successfully'
            });

        } catch (error) {
            logger.error('Delete alert error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to delete alert',
                error: error.message
            });
        }
    }
}

module.exports = AlertController;
