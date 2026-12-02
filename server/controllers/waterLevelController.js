const database = require('../config/database');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const RoleValidator = require('../utils/roleValidator');
const websocketManager = require('../utils/websocketManager');

class WaterLevelController {
    // Helper to determine status based on levels
    calculateStatus(level, threshold) {
        return parseFloat(level) >= parseFloat(threshold) ? 'Critical' : 
               parseFloat(level) >= parseFloat(threshold) * 0.75 ? 'High' :
               parseFloat(level) >= parseFloat(threshold) * 0.5 ? 'Moderate' : 'Low';
    }

    async getWaterLevels(req, res) {
        try {
            const query = `
                SELECT wl.*, ml.location_name
                FROM water_levels wl
                LEFT JOIN map_locations ml ON wl.location_id = ml.id
                ORDER BY wl.measured_at DESC
            `;
            const [results] = await database.pool.query(query);

            res.status(200).json({
                success: true,
                data: results,
                message: 'Water levels retrieved successfully'
            });
        } catch (error) {
            logger.error('Error fetching water levels:', error);
            res.status(500).json({
                success: false,
                message: 'Error fetching water levels',
                error: error.message
            });
        }
    }

    async createWaterLevel(req, res) {
        try {
            if (!RoleValidator.isOperatorOrAbove(req.user)) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions'
                });
            }

            const { location_id, water_level, threshold_level, zone, current_level, measured_at } = req.body;

            // Support both location_id and zone-based submissions
            if (!location_id && !zone) {
                return res.status(400).json({
                    success: false,
                    message: 'Either location_id or zone is required'
                });
            }

            const level = water_level || current_level;
            const threshold = threshold_level || 5.0; // Default threshold

            if (!level) {
                return res.status(400).json({
                    success: false,
                    message: 'Water level is required'
                });
            }

            // Logic: Automatically calculate status before insertion
            const status = this.calculateStatus(level, threshold);

            // If zone is provided, insert with zone directly
            if (zone) {
                const result = await database.pool.query(
                    'INSERT INTO water_levels (zone, current_level, threshold_level, status, measured_at) VALUES (?, ?, ?, ?, ?)',
                    [zone, level, threshold, status, measured_at || new Date()]
                );

                const responseData = {
                    zone,
                    current_level: level,
                    status: status,
                    id: result.insertId
                };

                // Broadcast real-time water level update
                websocketManager.broadcastWaterLevelUpdate({
                    location_id: zone,
                    location_name: zone,
                    water_level: level,
                    threshold_level: threshold,
                    status: status,
                    recorded_at: new Date()
                });

                // Broadcast flood risk update if status is critical or high
                if (status === 'Critical' || status === 'High') {
                    websocketManager.broadcastFloodRiskUpdate({
                        location_id: zone,
                        location_name: zone,
                        risk_level: status,
                        water_level: level,
                        timestamp: new Date()
                    });
                }

                res.status(201).json({
                    success: true,
                    message: 'Water level recorded successfully',
                    data: responseData
                });
            } else {
                const result = await database.pool.query(
                    'INSERT INTO water_levels (location_id, current_level, threshold_level, status, measured_at) VALUES (?, ?, ?, ?, NOW())',
                    [location_id, level, threshold, status]
                );

                // Get location name for broadcast
                const [locationData] = await database.pool.query(
                    'SELECT location_name FROM map_locations WHERE id = ?',
                    [location_id]
                );
                const locationName = locationData && locationData[0] ? locationData[0].location_name : `Location ${location_id}`;

                const responseData = {
                    id: result.insertId,
                    status: status,
                    location_name: locationName
                };

                // Broadcast real-time water level update
                websocketManager.broadcastWaterLevelUpdate({
                    location_id: location_id,
                    location_name: locationName,
                    water_level: level,
                    threshold_level: threshold,
                    status: status,
                    recorded_at: new Date()
                });

                // Broadcast flood risk update if status is critical or high
                if (status === 'Critical' || status === 'High') {
                    websocketManager.broadcastFloodRiskUpdate({
                        location_id: location_id,
                        location_name: locationName,
                        risk_level: status,
                        water_level: level,
                        timestamp: new Date()
                    });
                }

                res.status(201).json({
                    success: true,
                    message: 'Water level recorded successfully',
                    data: responseData
                });
            }
        } catch (error) {
            logger.error('Error creating water level:', error);
            res.status(500).json({
                success: false,
                message: 'Error creating water level',
                error: error.message
            });
        }
    }

    async updateWaterLevel(req, res) {
        try {
            if (!RoleValidator.isOperatorOrAbove(req.user)) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions'
                });
            }

            const { id } = req.params;
            const { water_level, threshold_level } = req.body;

            // Recalculate status if levels are provided
            const status = this.calculateStatus(water_level, threshold_level);

            await database.pool.query(
                'UPDATE water_levels SET current_level = ?, threshold_level = ?, status = ? WHERE id = ?',
                [water_level, threshold_level, status, id]
            );

            // Get location info for broadcast
            const [waterLevelData] = await database.pool.query(
                'SELECT wl.*, ml.location_name FROM water_levels wl LEFT JOIN map_locations ml ON wl.location_id = ml.id WHERE wl.id = ?',
                [id]
            );

            if (waterLevelData && waterLevelData[0]) {
                const data = waterLevelData[0];
                
                // Broadcast real-time water level update
                websocketManager.broadcastWaterLevelUpdate({
                    location_id: data.location_id,
                    location_name: data.location_name || `Location ${data.location_id}`,
                    water_level: water_level || data.water_level,
                    threshold_level: threshold_level || data.threshold_level,
                    status: status,
                    recorded_at: new Date()
                });

                // Broadcast flood risk update if status changed to critical or high
                if (status === 'Critical' || status === 'High') {
                    websocketManager.broadcastFloodRiskUpdate({
                        location_id: data.location_id,
                        location_name: data.location_name || `Location ${data.location_id}`,
                        risk_level: status,
                        water_level: water_level || data.water_level,
                        timestamp: new Date()
                    });
                }
            }

            res.status(200).json({
                success: true,
                message: 'Water level updated successfully',
                newStatus: status
            });
        } catch (error) {
            logger.error('Error updating water level:', error);
            res.status(500).json({
                success: false,
                message: 'Error updating water level',
                error: error.message
            });
        }
    }

    // ... [getWaterLevelsByLocation and deleteWaterLevel remain similar but use error handling]

    async getWaterLevelStats(req, res) {
        try {
            const results = await database.pool.query(`
                SELECT
                    ml.location_name,
                    wl.location_id,
                    AVG(wl.current_level) as avg_level,
                    MAX(wl.current_level) as max_level,
                    MIN(wl.current_level) as min_level,
                    COUNT(*) as readings_count
                FROM water_levels wl
                JOIN map_locations ml ON wl.location_id = ml.id
                GROUP BY wl.location_id, ml.location_name
            `);

            res.status(200).json({
                success: true,
                data: results,
                message: 'Water level statistics retrieved'
            });
        } catch (error) {
            logger.error('Error fetching water level stats:', error);
            res.status(500).json({
                success: false,
                message: 'Error fetching statistics'
            });
        }
    }
}

module.exports = new WaterLevelController();