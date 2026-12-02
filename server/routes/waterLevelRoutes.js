// server/routes/waterLevelRoutes.js - Water Level Routes

const express = require('express');
const router = express.Router();
const WaterLevelController = require('../controllers/waterLevelController');
const { authenticateToken } = require('../middleware/auth');
const { authorizeRole, isOperator } = require('../middleware/roleValidation');
const RequestValidator = require('../middleware/requestValidator');
const logger = require('../utils/logger');

/**
 * Water Level Routes
 * All routes require authentication
 * POST/PUT/DELETE require operator or admin role
 */

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

/**
 * Schema for creating water level
 */
const createWaterLevelSchema = {
    location_id: {
        required: true,
        type: 'number',
        min: 1
    },
    water_level: {
        required: true,
        type: 'number',
        min: 0,
        max: 1000
    },
    threshold_level: {
        required: true,
        type: 'number',
        min: 0,
        max: 1000
    },
    risk_level: {
        required: false,
        type: 'string',
        enum: ['Low', 'Medium', 'High', 'Critical']
    },
    status: {
        required: false,
        type: 'string',
        enum: ['normal', 'warning', 'critical']
    }
};

/**
 * Schema for updating water level
 */
const updateWaterLevelSchema = {
    water_level: {
        type: 'number',
        min: 0,
        max: 1000
    },
    threshold_level: {
        type: 'number',
        min: 0,
        max: 1000
    },
    risk_level: {
        type: 'string',
        enum: ['Low', 'Medium', 'High', 'Critical']
    },
    status: {
        type: 'string',
        enum: ['normal', 'warning', 'critical']
    }
};

/**
 * Schema for query parameters
 */
const querySchema = {
    limit: {
        type: 'number',
        min: 1,
        max: 100
    },
    offset: {
        type: 'number',
        min: 0
    },
    sort: {
        enum: ['asc', 'desc']
    }
};

// ============================================================================
// MIDDLEWARE
// ============================================================================

/**
 * Middleware to log water level route access
 */
const logWaterLevelAccess = (req, res, next) => {
    logger.info('Water level route accessed', {
        method: req.method,
        path: req.path,
        user_id: req.user?.id,
        ip: req.ip
    });
    next();
};

/**
 * Middleware to check if user is operator or admin
 */
const requireOperatorOrAdmin = [
    authenticateToken,
    authorizeRole(['Administrator', 'System Operator'])
];

// ============================================================================
// PUBLIC ROUTES (No Auth Required - Health Check)
// ============================================================================

/**
 * GET /api/water-levels/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
    logger.debug('Water levels health check');
    res.json({
        success: true,
        message: 'Water levels service is operational',
        timestamp: new Date()
    });
});

// ============================================================================
// AUTHENTICATED READ ROUTES
// ============================================================================

/**
 * GET /api/water-levels
 * Get all water levels with pagination
 * Query params: limit, offset, sort
 */
router.get(
    '/',
    authenticateToken,
    logWaterLevelAccess,
    RequestValidator.validateQuery(querySchema),
    async (req, res, next) => {
        try {
            const limit = Math.min(parseInt(req.query.limit) || 50, 100);
            const offset = parseInt(req.query.offset) || 0;
            const sort = req.query.sort || 'desc';

            logger.debug('Fetching all water levels', { limit, offset, sort });

            const waterLevels = await WaterLevelController.getAll(limit, offset, sort);

            res.json({
                success: true,
                data: waterLevels,
                pagination: {
                    limit,
                    offset,
                    total: waterLevels.length
                },
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/latest
 * Get latest water level for each location
 */
router.get(
    '/latest',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            logger.debug('Fetching latest water levels');

            const waterLevels = await WaterLevelController.getLatest();

            res.json({
                success: true,
                data: waterLevels,
                count: waterLevels.length,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/critical
 * Get critical water levels (above threshold)
 */
router.get(
    '/critical',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const limit = Math.min(parseInt(req.query.limit) || 50, 100);

            logger.debug('Fetching critical water levels', { limit });

            const criticalLevels = await WaterLevelController.getCritical(limit);

            res.json({
                success: true,
                data: criticalLevels,
                count: criticalLevels.length,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/location/:locationId
 * Get water levels by location ID
 */
router.get(
    '/location/:locationId',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const locationId = parseInt(req.params.locationId);
            const limit = Math.min(parseInt(req.query.limit) || 50, 100);
            const offset = parseInt(req.query.offset) || 0;

            if (isNaN(locationId) || locationId < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid location ID'
                });
            }

            logger.debug('Fetching water levels for location', { locationId, limit, offset });

            const waterLevels = await WaterLevelController.getByLocation(locationId, limit, offset);

            res.json({
                success: true,
                data: waterLevels,
                pagination: {
                    limit,
                    offset,
                    total: waterLevels.length
                },
                location_id: locationId,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/range/:locationId
 * Get water levels by date range
 * Query params: startDate, endDate (YYYY-MM-DD)
 */
router.get(
    '/range/:locationId',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const locationId = parseInt(req.params.locationId);
            const startDate = req.query.startDate;
            const endDate = req.query.endDate;
            const limit = Math.min(parseInt(req.query.limit) || 100, 100);

            if (isNaN(locationId) || locationId < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid location ID'
                });
            }

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message: 'startDate and endDate query parameters are required (YYYY-MM-DD)'
                });
            }

            logger.debug('Fetching water levels by date range', {
                locationId,
                startDate,
                endDate,
                limit
            });

            const waterLevels = await WaterLevelController.getByDateRange(
                locationId,
                startDate,
                endDate,
                limit
            );

            res.json({
                success: true,
                data: waterLevels,
                count: waterLevels.length,
                location_id: locationId,
                date_range: {
                    start: startDate,
                    end: endDate
                },
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/stats/:locationId
 * Get water level statistics for a location
 */
router.get(
    '/stats/:locationId',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const locationId = parseInt(req.params.locationId);

            if (isNaN(locationId) || locationId < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid location ID'
                });
            }

            logger.debug('Fetching water level statistics', { locationId });

            const stats = await WaterLevelController.getStatistics(locationId);

            res.json({
                success: true,
                data: stats,
                location_id: locationId,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/water-levels/:id
 * Get specific water level by ID
 */
router.get(
    '/:id',
    authenticateToken,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id) || id < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid water level ID'
                });
            }

            logger.debug('Fetching water level by ID', { id });

            const waterLevel = await WaterLevelController.getById(id);

            if (!waterLevel) {
                return res.status(404).json({
                    success: false,
                    message: 'Water level not found'
                });
            }

            res.json({
                success: true,
                data: waterLevel,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

// ============================================================================
// WRITE ROUTES (Operator/Admin Only)
// ============================================================================

/**
 * POST /api/water-levels
 * Create new water level record
 * Body: location_id, water_level, threshold_level, risk_level (optional), status (optional)
 */
router.post(
    '/',
    ...requireOperatorOrAdmin,
    logWaterLevelAccess,
    RequestValidator.sanitizeBody(),
    RequestValidator.validateSchema(createWaterLevelSchema),
    async (req, res, next) => {
        try {
            const activityLog = require('../models/ActivityLog');

            logger.info('Creating new water level record', {
                location_id: req.body.location_id,
                user_id: req.user.id
            });

            const result = await WaterLevelController.create(req.body, req.user.id);

            // Log activity
            await activityLog.create({
                user_id: req.user.id,
                action: 'create',
                entity_type: 'WaterLevel',
                entity_id: result.id,
                description: `Water level created for location ${req.body.location_id}`,
                ip_address: req.ip,
                user_agent: req.get('user-agent'),
                status: 'success',
                new_values: req.body
            });

            res.status(201).json({
                success: true,
                message: 'Water level record created successfully',
                data: result,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PUT /api/water-levels/:id
 * Update water level record
 * Body: water_level, threshold_level, risk_level, status (optional)
 */
router.put(
    '/:id',
    ...requireOperatorOrAdmin,
    logWaterLevelAccess,
    RequestValidator.sanitizeBody(),
    RequestValidator.validateSchema(updateWaterLevelSchema),
    async (req, res, next) => {
        try {
            const id = parseInt(req.params.id);
            const activityLog = require('../models/ActivityLog');

            if (isNaN(id) || id < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid water level ID'
                });
            }

            logger.info('Updating water level record', {
                id,
                user_id: req.user.id
            });

            // Get old values for audit trail
            const oldWaterLevel = await WaterLevelController.getById(id);
            if (!oldWaterLevel) {
                return res.status(404).json({
                    success: false,
                    message: 'Water level not found'
                });
            }

            const result = await WaterLevelController.update(id, req.body, req.user.id);

            // Log activity
            await activityLog.create({
                user_id: req.user.id,
                action: 'update',
                entity_type: 'WaterLevel',
                entity_id: id,
                description: `Water level updated`,
                ip_address: req.ip,
                user_agent: req.get('user-agent'),
                status: 'success',
                old_values: oldWaterLevel,
                new_values: req.body
            });

            res.json({
                success: true,
                message: 'Water level record updated successfully',
                data: result,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /api/water-levels/:id
 * Partially update water level record
 */
router.patch(
    '/:id',
    ...requireOperatorOrAdmin,
    logWaterLevelAccess,
    RequestValidator.sanitizeBody(),
    async (req, res, next) => {
        try {
            const id = parseInt(req.params.id);
            const activityLog = require('../models/ActivityLog');

            if (isNaN(id) || id < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid water level ID'
                });
            }

            logger.info('Partially updating water level record', {
                id,
                user_id: req.user.id
            });

            const oldWaterLevel = await WaterLevelController.getById(id);
            if (!oldWaterLevel) {
                return res.status(404).json({
                    success: false,
                    message: 'Water level not found'
                });
            }

            const result = await WaterLevelController.update(id, req.body, req.user.id);

            // Log activity
            await activityLog.create({
                user_id: req.user.id,
                action: 'update',
                entity_type: 'WaterLevel',
                entity_id: id,
                description: `Water level partially updated`,
                ip_address: req.ip,
                user_agent: req.get('user-agent'),
                status: 'success',
                old_values: oldWaterLevel,
                new_values: req.body,
                metadata: { partial: true }
            });

            res.json({
                success: true,
                message: 'Water level record updated successfully',
                data: result,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /api/water-levels/:id
 * Delete water level record
 */
router.delete(
    '/:id',
    ...requireOperatorOrAdmin,
    logWaterLevelAccess,
    async (req, res, next) => {
        try {
            const id = parseInt(req.params.id);
            const activityLog = require('../models/ActivityLog');

            if (isNaN(id) || id < 1) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid water level ID'
                });
            }

            logger.info('Deleting water level record', {
                id,
                user_id: req.user.id
            });

            const waterLevel = await WaterLevelController.getById(id);
            if (!waterLevel) {
                return res.status(404).json({
                    success: false,
                    message: 'Water level not found'
                });
            }

            const result = await WaterLevelController.delete(id);

            // Log activity
            await activityLog.create({
                user_id: req.user.id,
                action: 'delete',
                entity_type: 'WaterLevel',
                entity_id: id,
                description: `Water level deleted`,
                ip_address: req.ip,
                user_agent: req.get('user-agent'),
                status: 'success',
                old_values: waterLevel
            });

            res.json({
                success: true,
                message: 'Water level record deleted successfully',
                data: result,
                timestamp: new Date()
            });
        } catch (error) {
            next(error);
        }
    }
);

// ============================================================================
// ERROR HANDLING
// ============================================================================

/**
 * 404 handler for water level routes
 */
router.use((req, res) => {
    logger.warn('Water level route not found', {
        method: req.method,
        path: req.path
    });

    res.status(404).json({
        success: false,
        message: 'Water level endpoint not found',
        path: req.path,
        method: req.method
    });
});

module.exports = router;