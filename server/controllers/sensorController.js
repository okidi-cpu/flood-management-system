// server/controllers/sensorController.js - Sensor Management Controller

const database = require('../config/database');
const logger = require('../utils/logger');
const sensorIngestionService = require('../services/sensorIngestionService');
const { generateSensorToken } = require('../middleware/sensorAuth');

/**
 * Get all sensors
 */
async function getAllSensors(req, res) {
    try {
        const { status, type, zone, communication_protocol } = req.query;

        let query = `
            SELECT s.*, ml.location_name as map_location_name
            FROM sensors s
            LEFT JOIN map_locations ml ON s.location_id = ml.id
            WHERE 1=1
        `;
        const params = [];

        if (status) {
            query += ' AND s.status = ?';
            params.push(status);
        }

        if (type) {
            query += ' AND s.sensor_type = ?';
            params.push(type);
        }

        if (zone) {
            query += ' AND s.zone = ?';
            params.push(zone);
        }

        if (communication_protocol) {
            query += ' AND s.communication_protocol = ?';
            params.push(communication_protocol);
        }

        query += ' ORDER BY s.zone, s.sensor_name';

        const [results] = await database.pool.query(query, params);

        res.json({
            success: true,
            count: results.length,
            data: results
        });
    } catch (error) {
        logger.error('Error fetching sensors:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch sensors',
            message: error.message
        });
    }
}

/**
 * Get sensor by ID
 */
async function getSensorById(req, res) {
    try {
        const { id } = req.params;

        const query = `
            SELECT s.*, ml.location_name as map_location_name
            FROM sensors s
            LEFT JOIN map_locations ml ON s.location_id = ml.id
            WHERE s.id = ?
        `;

        const [results] = await database.pool.query(query, [id]);
        const sensor = results[0];

        if (!sensor) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        // Get sensor summary
        const summary = await sensorIngestionService.getSensorSummary(sensor.sensor_id);

        res.json({
            success: true,
            data: {
                ...sensor,
                summary: summary
            }
        });
    } catch (error) {
        logger.error(`Error fetching sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch sensor',
            message: error.message
        });
    }
}

/**
 * Create a new sensor
 */
async function createSensor(req, res) {
    try {
        const {
            sensor_id,
            sensor_name,
            sensor_type,
            location_id,
            zone,
            latitude,
            longitude,
            installation_date,
            manufacturer,
            hardware_model,
            serial_number,
            communication_protocol,
            metadata
        } = req.body;

        // Validate required fields
        if (!sensor_name || !sensor_type) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'sensor_name and sensor_type are required'
            });
        }

        // Generate sensor ID if not provided
        const finalSensorId = sensor_id || `SENSOR-${Date.now()}`;

        // Generate sensor token
        const sensorToken = generateSensorToken();

        const query = `
            INSERT INTO sensors 
            (sensor_id, sensor_name, sensor_type, location_id, zone, latitude, longitude,
             installation_date, manufacturer, hardware_model, serial_number,
             communication_protocol, status, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'inactive', ?)
        `;

        const [result] = await database.pool.query(query, [
            finalSensorId,
            sensor_name,
            sensor_type,
            location_id || null,
            zone || null,
            latitude || null,
            longitude || null,
            installation_date || null,
            manufacturer || null,
            hardware_model || null,
            serial_number || null,
            communication_protocol || 'mqtt',
            metadata ? JSON.stringify(metadata) : null
        ]);

        const sensor = {
            id: result.insertId,
            sensor_id: finalSensorId,
            sensor_name,
            sensor_type,
            status: 'inactive',
            sensor_token: sensorToken
        };

        logger.info(`New sensor created: ${sensor_name} (${finalSensorId})`);

        res.status(201).json({
            success: true,
            message: 'Sensor created successfully',
            data: sensor
        });
    } catch (error) {
        logger.error('Error creating sensor:', error);
        
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                error: 'Duplicate sensor ID',
                message: 'A sensor with this ID already exists'
            });
        }

        res.status(500).json({
            success: false,
            error: 'Failed to create sensor',
            message: error.message
        });
    }
}

/**
 * Update sensor
 */
async function updateSensor(req, res) {
    try {
        const { id } = req.params;
        const updates = req.body;

        // Build dynamic update query
        const allowedFields = [
            'sensor_name', 'sensor_type', 'location_id', 'zone', 'latitude', 'longitude',
            'installation_date', 'last_calibration', 'calibration_due', 'status',
            'firmware_version', 'hardware_model', 'manufacturer', 'serial_number',
            'communication_protocol', 'battery_level', 'signal_strength', 'metadata'
        ];

        const updateFields = [];
        const values = [];

        for (const [key, value] of Object.entries(updates)) {
            if (allowedFields.includes(key)) {
                updateFields.push(`${key} = ?`);
                values.push(key === 'metadata' && typeof value === 'object' ? JSON.stringify(value) : value);
            }
        }

        if (updateFields.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid fields to update',
                message: 'Provide at least one valid field to update'
            });
        }

        values.push(id);

        const query = `UPDATE sensors SET ${updateFields.join(', ')} WHERE id = ?`;
        const [result] = await database.pool.query(query, values);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        logger.info(`Sensor updated: ID ${id}`);

        res.json({
            success: true,
            message: 'Sensor updated successfully',
            data: { id, ...updates }
        });
    } catch (error) {
        logger.error(`Error updating sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to update sensor',
            message: error.message
        });
    }
}

/**
 * Delete sensor
 */
async function deleteSensor(req, res) {
    try {
        const { id } = req.params;

        const query = 'DELETE FROM sensors WHERE id = ?';
        const [result] = await database.pool.query(query, [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        logger.info(`Sensor deleted: ID ${id}`);

        res.json({
            success: true,
            message: 'Sensor deleted successfully'
        });
    } catch (error) {
        logger.error(`Error deleting sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete sensor',
            message: error.message
        });
    }
}

/**
 * Activate sensor
 */
async function activateSensor(req, res) {
    try {
        const { id } = req.params;

        const query = `
            UPDATE sensors 
            SET status = 'active', updated_at = NOW()
            WHERE id = ?
        `;

        const [result] = await database.pool.query(query, [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        logger.info(`Sensor activated: ID ${id}`);

        res.json({
            success: true,
            message: 'Sensor activated successfully'
        });
    } catch (error) {
        logger.error(`Error activating sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to activate sensor',
            message: error.message
        });
    }
}

/**
 * Deactivate sensor
 */
async function deactivateSensor(req, res) {
    try {
        const { id } = req.params;

        const query = `
            UPDATE sensors 
            SET status = 'inactive', updated_at = NOW()
            WHERE id = ?
        `;

        const [result] = await database.pool.query(query, [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        logger.info(`Sensor deactivated: ID ${id}`);

        res.json({
            success: true,
            message: 'Sensor deactivated successfully'
        });
    } catch (error) {
        logger.error(`Error deactivating sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to deactivate sensor',
            message: error.message
        });
    }
}

/**
 * Record sensor calibration
 */
async function calibrateSensor(req, res) {
    try {
        const { id } = req.params;
        const { calibration_date, calibration_due, notes } = req.body;

        const query = `
            UPDATE sensors 
            SET last_calibration = ?, calibration_due = ?, updated_at = NOW()
            WHERE id = ?
        `;

        const [result] = await database.pool.query(query, [
            calibration_date || new Date(),
            calibration_due || null,
            id
        ]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                error: 'Sensor not found',
                message: `No sensor found with ID: ${id}`
            });
        }

        logger.info(`Sensor calibrated: ID ${id}`);

        res.json({
            success: true,
            message: 'Calibration recorded successfully',
            data: {
                last_calibration: calibration_date || new Date(),
                calibration_due: calibration_due || null
            }
        });
    } catch (error) {
        logger.error(`Error calibrating sensor ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to calibrate sensor',
            message: error.message
        });
    }
}

/**
 * Get sensor readings
 */
async function getSensorReadings(req, res) {
    try {
        const { id } = req.params;
        const { limit = 50, hours = 24 } = req.query;

        const query = `
            SELECT sr.*, s.sensor_id, s.sensor_name, s.sensor_type, s.zone
            FROM sensor_readings sr
            INNER JOIN sensors s ON sr.sensor_id = s.id
            WHERE s.id = ?
            AND sr.recorded_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)
            ORDER BY sr.recorded_at DESC
            LIMIT ?
        `;

        const [results] = await database.pool.query(query, [id, hours, limit]);

        res.json({
            success: true,
            count: results.length,
            data: results
        });
    } catch (error) {
        logger.error(`Error fetching sensor readings for ${req.params.id}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch sensor readings',
            message: error.message
        });
    }
}

/**
 * Get sensors by zone
 */
async function getSensorsByZone(req, res) {
    try {
        const { zone } = req.params;

        const query = `
            SELECT s.*, ml.location_name as map_location_name
            FROM sensors s
            LEFT JOIN map_locations ml ON s.location_id = ml.id
            WHERE s.zone = ?
            ORDER BY s.sensor_type, s.sensor_name
        `;

        const [results] = await database.pool.query(query, [zone]);

        res.json({
            success: true,
            count: results.length,
            data: results
        });
    } catch (error) {
        logger.error(`Error fetching sensors for zone ${req.params.zone}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch sensors',
            message: error.message
        });
    }
}

/**
 * Get sensor statistics
 */
async function getSensorStatistics(req, res) {
    try {
        const query = `
            SELECT 
                COUNT(*) as total_sensors,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_sensors,
                SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) as inactive_sensors,
                SUM(CASE WHEN status = 'maintenance' THEN 1 ELSE 0 END) as maintenance_sensors,
                SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) as offline_sensors,
                sensor_type,
                COUNT(*) as type_count
            FROM sensors
            GROUP BY sensor_type WITH ROLLUP
        `;

        const [results] = await database.pool.query(query);

        // Get recent readings count
        const readingsQuery = `
            SELECT COUNT(*) as recent_readings
            FROM sensor_readings
            WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
        `;

        const [readingsResult] = await database.pool.query(readingsQuery);

        res.json({
            success: true,
            data: {
                sensors: results,
                recent_readings: readingsResult[0]?.recent_readings || 0
            }
        });
    } catch (error) {
        logger.error('Error fetching sensor statistics:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch sensor statistics',
            message: error.message
        });
    }
}

/**
 * Submit sensor data via HTTP (used by sensors without MQTT)
 */
async function submitSensorData(req, res) {
    try {
        const result = await sensorIngestionService.handleHttpSubmission(req);

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Error submitting sensor data:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to process sensor data',
            message: error.message
        });
    }
}

module.exports = {
    getAllSensors,
    getSensorById,
    createSensor,
    updateSensor,
    deleteSensor,
    activateSensor,
    deactivateSensor,
    calibrateSensor,
    getSensorReadings,
    getSensorsByZone,
    getSensorStatistics,
    submitSensorData
};
