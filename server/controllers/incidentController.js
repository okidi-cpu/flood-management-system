// server/controllers/incidentController.js
const Incident = require('../models/Incident');
const logger = require('../utils/logger');

class IncidentController {
    /**
     * Create a new incident
     */
    static async create(req, res) {
        try {
            const { location, zone, type, priority, status, description, water_level } = req.body;
            
            // Validation
            if (!location || !zone || !type) {
                return res.status(400).json({
                    success: false,
                    message: 'Location, zone, and type are required'
                });
            }
            
            const validPriorities = ['Critical', 'High', 'Medium', 'Low'];
            const incidentPriority = priority || 'Medium';
            if (!validPriorities.includes(incidentPriority)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid priority. Must be: Critical, High, Medium, or Low'
                });
            }
            
            const validStatuses = ['Active', 'Monitoring', 'Escalated', 'Resolved', 'Closed'];
            const incidentStatus = status || 'Active';
            if (!validStatuses.includes(incidentStatus)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid status'
                });
            }
            
            const incident = await Incident.create({
                location,
                zone,
                type,
                priority: incidentPriority,
                status: incidentStatus,
                description: description || '',
                reported_by: req.user.id,
                water_level: water_level || null
            });
            
            logger.info('Incident created successfully', { incidentId: incident.incidentId, user: req.user.id });
            
            res.status(201).json({
                success: true,
                message: 'Incident created successfully',
                data: incident
            });
            
        } catch (error) {
            logger.error('Create incident error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to create incident',
                error: error.message
            });
        }
    }

    /**
     * Get all incidents
     */
    static async getAll(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 100;
            const offset = parseInt(req.query.offset) || 0;
            
            const incidents = await Incident.getAll(limit, offset);
            
            res.json({
                success: true,
                data: incidents,
                total: incidents.length,
                limit,
                offset
            });
            
        } catch (error) {
            logger.error('Get incidents error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get incidents',
                error: error.message
            });
        }
    }

    /**
     * Get incident by ID
     */
    static async getById(req, res) {
        try {
            const incident = await Incident.getById(req.params.id);
            
            if (!incident) {
                return res.status(404).json({
                    success: false,
                    message: 'Incident not found'
                });
            }
            
            res.json({
                success: true,
                data: incident
            });
            
        } catch (error) {
            logger.error('Get incident by ID error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to get incident',
                error: error.message
            });
        }
    }

    /**
     * Update incident status
     */
    static async updateStatus(req, res) {
        try {
            const { status } = req.body;
            const incidentId = req.params.id;
            
            if (!status) {
                return res.status(400).json({
                    success: false,
                    message: 'Status is required'
                });
            }
            
            const success = await Incident.updateStatus(incidentId, status, req.user.id);
            
            if (!success) {
                return res.status(404).json({
                    success: false,
                    message: 'Incident not found or update failed'
                });
            }
            
            res.json({
                success: true,
                message: 'Incident status updated successfully'
            });
            
        } catch (error) {
            logger.error('Update incident status error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to update incident status',
                error: error.message
            });
        }
    }

    /**
     * Update incident
     */
    static async update(req, res) {
        try {
            const incidentId = req.params.id;
            const updateData = req.body;
            
            // Remove immutable fields
            delete updateData.incident_id;
            delete updateData.reported_by;
            delete updateData.reported_at;
            
            const success = await Incident.update(incidentId, updateData);
            
            if (!success) {
                return res.status(404).json({
                    success: false,
                    message: 'Incident not found or update failed'
                });
            }
            
            res.json({
                success: true,
                message: 'Incident updated successfully'
            });
            
        } catch (error) {
            logger.error('Update incident error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to update incident',
                error: error.message
            });
        }
    }

    /**
     * Delete incident
     */
    static async delete(req, res) {
        try {
            const success = await Incident.delete(req.params.id);
            
            if (!success) {
                return res.status(404).json({
                    success: false,
                    message: 'Incident not found'
                });
            }
            
            res.json({
                success: true,
                message: 'Incident deleted successfully'
            });
            
        } catch (error) {
            logger.error('Delete incident error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to delete incident',
                error: error.message
            });
        }
    }
}

module.exports = IncidentController;
