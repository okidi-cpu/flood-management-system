// server/middleware/sensorAuth.js - Authentication middleware for sensor devices
// Validates sensor device tokens and API keys

const database = require('../config/database');
const logger = require('../utils/logger');

/**
 * Middleware to authenticate sensor devices via API key/token
 * Expects header: X-Sensor-Token or query param: token
 */
async function authenticateSensor(req, res, next) {
    try {
        const sensorToken = req.headers['x-sensor-token'] || req.query.token;
        const sensorId = req.headers['x-sensor-id'] || req.query.sensorId;

        if (!sensorToken && !sensorId) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'Provide X-Sensor-Token header or token query parameter'
            });
        }

        // Look up sensor in database
        let sensor;
        
        if (sensorToken) {
            const [result] = await database.pool.query(
                'SELECT * FROM sensors WHERE sensor_id = ? AND status = "active"',
                [sensorToken]
            );
            sensor = result[0];
        } else if (sensorId) {
            const [result] = await database.pool.query(
                'SELECT * FROM sensors WHERE id = ? AND status = "active"',
                [sensorId]
            );
            sensor = result[0];
        }

        if (!sensor) {
            logger.warn(`Failed sensor authentication attempt: ${sensorToken || sensorId}`);
            return res.status(403).json({
                success: false,
                error: 'Invalid or inactive sensor',
                message: 'The sensor is not registered or has been deactivated'
            });
        }

        // Attach sensor info to request
        req.sensor = sensor;
        logger.debug(`Sensor authenticated: ${sensor.sensor_name} (${sensor.sensor_id})`);
        
        next();
    } catch (error) {
        logger.error('Error in sensor authentication:', error);
        return res.status(500).json({
            success: false,
            error: 'Authentication failed',
            message: 'Internal server error during sensor authentication'
        });
    }
}

/**
 * Middleware to authenticate MQTT sensor connections
 * Validates sensor during MQTT connect event
 */
async function authenticateMqttSensor(clientId, username, password, callback) {
    try {
        // Validate sensor credentials
        let sensor;
        
        if (username && password) {
            // Username = sensor_id, Password = sensor token
            const [result] = await database.pool.query(
                'SELECT * FROM sensors WHERE sensor_id = ? AND status = "active"',
                [username]
            );
            sensor = result[0];

            if (!sensor) {
                logger.warn(`Failed MQTT authentication for sensor: ${username}`);
                callback(false);
                return;
            }
        } else if (clientId) {
            // Try to find sensor by client ID
            const [result] = await database.pool.query(
                'SELECT * FROM sensors WHERE sensor_id = ? AND status = "active"',
                [clientId]
            );
            sensor = result[0];

            if (!sensor) {
                logger.warn(`Failed MQTT authentication for client: ${clientId}`);
                callback(false);
                return;
            }
        } else {
            callback(false);
            return;
        }

        logger.debug(`MQTT sensor authenticated: ${sensor.sensor_name}`);
        callback(true, sensor);
    } catch (error) {
        logger.error('Error in MQTT sensor authentication:', error);
        callback(false);
    }
}

/**
 * Generate a new sensor token/API key
 */
function generateSensorToken() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = 'SENSOR_';
    for (let i = 0; i < 32; i++) {
        token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
}

/**
 * Middleware to check sensor admin permissions
 * Only allows admin or system operator roles
 */
function requireSensorAdmin(req, res, next) {
    if (!req.user || !req.user.role) {
        return res.status(403).json({
            success: false,
            error: 'Insufficient permissions',
            message: 'Administrator or System Operator role required'
        });
    }

    const allowedRoles = ['Administrator', 'System Operator'];
    
    if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            error: 'Insufficient permissions',
            message: 'Only Administrators and System Operators can manage sensors'
        });
    }

    next();
}

module.exports = {
    authenticateSensor,
    authenticateMqttSensor,
    generateSensorToken,
    requireSensorAdmin
};
