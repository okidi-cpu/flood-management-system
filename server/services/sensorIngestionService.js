// server/services/sensorIngestionService.js - Sensor Data Ingestion Service
// Handles data ingestion from physical sensors via MQTT and HTTP APIs

const mqtt = require('mqtt');
const database = require('../config/database');
const logger = require('../utils/logger');
const websocketManager = require('../utils/websocketManager');
const { authenticateMqttSensor } = require('../middleware/sensorAuth');

class SensorIngestionService {
    constructor() {
        this.mqttClient = null;
        this.isRunning = false;
        this.mqttBrokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
        this.mqttOptions = {
            clientId: `flood-management-server-${Date.now()}`,
            username: process.env.MQTT_USERNAME || null,
            password: process.env.MQTT_PASSWORD || null,
            clean: true,
            reconnectPeriod: 5000,
            connectTimeout: 30000
        };
        
        // Sensor data processing queue
        this.processingQueue = [];
        this.isProcessing = false;

        // Supported MQTT topics
        // Format: sensors/{sensor_id}/{reading_type}
        // Examples: 
        //   sensors/SENSOR-WL-001/water_level
        //   sensors/SENSOR-RG-001/rainfall
        //   sensors/SENSOR-FM-001/flow_rate
        this.topicPattern = /^sensors\/([^/]+)\/([^/]+)$/;
    }

    /**
     * Start sensor ingestion service
     */
    start() {
        if (process.env.SENSOR_INGESTION_ENABLED !== 'true') {
            logger.info('Sensor ingestion service is disabled in environment');
            return;
        }

        if (this.isRunning) {
            logger.warn('Sensor ingestion service is already running');
            return;
        }

        this.isRunning = true;
        logger.info('Starting sensor ingestion service');

        // Start MQTT client if enabled
        if (process.env.MQTT_ENABLED === 'true') {
            this.startMqttClient();
        } else {
            logger.info('MQTT is disabled, only HTTP ingestion will be available');
        }

        // Start processing queue
        this.startProcessingQueue();
    }

    /**
     * Stop sensor ingestion service
     */
    stop() {
        if (!this.isRunning) {
            return;
        }

        this.isRunning = false;

        if (this.mqttClient) {
            this.mqttClient.end();
            this.mqttClient = null;
        }

        logger.info('Sensor ingestion service stopped');
    }

    /**
     * Start MQTT client and subscribe to sensor topics
     */
    startMqttClient() {
        try {
            logger.info(`Connecting to MQTT broker: ${this.mqttBrokerUrl}`);

            this.mqttClient = mqtt.connect(this.mqttBrokerUrl, this.mqttOptions);

            this.mqttClient.on('connect', () => {
                logger.info('Connected to MQTT broker');
                
                // Subscribe to all sensor topics
                this.mqttClient.subscribe('sensors/+/+', (err) => {
                    if (err) {
                        logger.error('Failed to subscribe to sensor topics:', err);
                    } else {
                        logger.info('Subscribed to sensor topics: sensors/+/+');
                    }
                });
            });

            this.mqttClient.on('message', async (topic, message) => {
                try {
                    await this.handleMqttMessage(topic, message);
                } catch (error) {
                    logger.error('Error handling MQTT message:', error);
                }
            });

            this.mqttClient.on('error', (error) => {
                logger.error('MQTT client error:', error);
            });

            this.mqttClient.on('reconnect', () => {
                logger.warn('Reconnecting to MQTT broker...');
            });

            this.mqttClient.on('offline', () => {
                logger.warn('MQTT client is offline');
            });

        } catch (error) {
            logger.error('Failed to start MQTT client:', error);
        }
    }

    /**
     * Handle incoming MQTT message
     */
    async handleMqttMessage(topic, message) {
        try {
            const topicMatch = topic.match(this.topicPattern);
            
            if (!topicMatch) {
                logger.warn(`Received message on unsupported topic: ${topic}`);
                return;
            }

            const [, sensorId, readingType] = topicMatch;
            const payload = JSON.parse(message.toString());

            logger.debug(`MQTT message received: ${topic}`);

            // Parse and validate the sensor reading
            const reading = await this.parseSensorReading(sensorId, readingType, payload);
            
            if (reading) {
                // Add to processing queue
                this.processingQueue.push(reading);
            }
        } catch (error) {
            logger.error(`Error handling MQTT message on topic ${topic}: ${error.message}`);
        }
    }

    /**
     * Start processing queue handler
     */
    startProcessingQueue() {
        setInterval(async () => {
            if (this.processingQueue.length > 0 && !this.isProcessing) {
                await this.processQueue();
            }
        }, 1000); // Check every second
    }

    /**
     * Process queued sensor readings
     */
    async processQueue() {
        if (this.processingQueue.length === 0) {
            return;
        }

        this.isProcessing = true;
        const batch = this.processingQueue.splice(0, 50); // Process up to 50 at a time

        try {
            for (const reading of batch) {
                await this.saveSensorReading(reading);
            }
            
            logger.debug(`Processed ${batch.length} sensor readings`);
        } catch (error) {
            logger.error('Error processing sensor readings:', error);
            // Re-queue failed readings
            this.processingQueue.unshift(...batch);
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Parse sensor reading from payload
     */
    async parseSensorReading(sensorId, readingType, payload) {
        try {
            // Look up sensor in database
            const sensor = await this.getSensorById(sensorId);
            
            if (!sensor) {
                logger.warn(`Unknown sensor ID: ${sensorId}`);
                return null;
            }

            // Extract reading value from payload
            const value = payload.value || payload.reading || payload.data;
            
            if (value === undefined || value === null) {
                logger.warn(`Invalid sensor reading payload for ${sensorId}: ${JSON.stringify(payload)}`);
                return null;
            }

            // Determine unit based on reading type
            const unit = this.getUnitForReadingType(readingType, sensor.sensor_type);

            // Calculate quality score (simple validation)
            const qualityScore = this.calculateQualityScore(value, sensor.sensor_type);
            const isValid = qualityScore > 0.5;

            // Parse additional metadata
            const batteryLevel = payload.battery_level || payload.battery || sensor.battery_level;
            const signalStrength = payload.signal_strength || payload.rssi || sensor.signal_strength;
            const temperature = payload.temperature;
            const latitude = payload.latitude || sensor.latitude;
            const longitude = payload.longitude || sensor.longitude;

            return {
                sensor_id: sensor.id,
                sensor_uuid: sensor.sensor_id,
                reading_value: parseFloat(value),
                reading_type: readingType,
                unit: unit,
                quality_score: qualityScore,
                is_valid: isValid,
                raw_value: parseFloat(value),
                calibrated_value: this.applyCalibration(value, sensor),
                latitude: latitude,
                longitude: longitude,
                battery_level: batteryLevel ? parseFloat(batteryLevel) : null,
                signal_strength: signalStrength ? parseInt(signalStrength) : null,
                temperature: temperature ? parseFloat(temperature) : null,
                metadata: payload.metadata || {},
                recorded_at: payload.timestamp ? new Date(payload.timestamp) : new Date()
            };

        } catch (error) {
            logger.error(`Error parsing sensor reading for ${sensorId}: ${error.message}`);
            return null;
        }
    }

    /**
     * Get sensor by ID from database
     */
    async getSensorById(sensorId) {
        try {
            const [result] = await database.pool.query(
                'SELECT * FROM sensors WHERE sensor_id = ?',
                [sensorId]
            );
            return result[0] || null;
        } catch (error) {
            logger.error(`Error fetching sensor ${sensorId}: ${error.message}`);
            return null;
        }
    }

    /**
     * Get unit for reading type
     */
    getUnitForReadingType(readingType, sensorType) {
        const unitMap = {
            'water_level': 'meters',
            'level': 'meters',
            'rainfall': 'mm',
            'rain': 'mm',
            'flow_rate': 'm³/s',
            'flow': 'm³/s',
            'temperature': '°C',
            'humidity': '%',
            'battery': '%',
            'signal': 'dBm'
        };

        return unitMap[readingType] || unitMap[sensorType] || 'unknown';
    }

    /**
     * Calculate quality score for a reading
     */
    calculateQualityScore(value, sensorType) {
        // Check for reasonable ranges
        const ranges = {
            'ultrasonic': { min: 0, max: 20 },
            'pressure': { min: 0, max: 100 },
            'rain_gauge': { min: 0, max: 500 },
            'flow_meter': { min: 0, max: 100 },
            'temperature': { min: -10, max: 50 },
            'humidity': { min: 0, max: 100 }
        };

        const range = ranges[sensorType];
        
        if (!range) {
            return 0.75; // Default quality for unknown sensor types
        }

        if (value < range.min || value > range.max) {
            return 0.1; // Very low quality for out-of-range values
        }

        return 0.95; // High quality for valid readings
    }

    /**
     * Apply calibration to sensor reading
     */
    applyCalibration(value, sensor) {
        // Simple calibration - can be enhanced with calibration curves
        // For now, just return the value as-is
        // In production, you'd apply offset/gain calibration based on last_calibration data
        return parseFloat(value);
    }

    /**
     * Save sensor reading to database
     */
    async saveSensorReading(reading) {
        try {
            const query = `
                INSERT INTO sensor_readings 
                (sensor_id, sensor_uuid, reading_value, reading_type, unit, 
                 quality_score, is_valid, raw_value, calibrated_value,
                 latitude, longitude, battery_level, signal_strength, temperature,
                 metadata, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;

            await database.pool.query(query, [
                reading.sensor_id,
                reading.sensor_uuid,
                reading.reading_value,
                reading.reading_type,
                reading.unit,
                reading.quality_score,
                reading.is_valid,
                reading.raw_value,
                reading.calibrated_value,
                reading.latitude,
                reading.longitude,
                reading.battery_level,
                reading.signal_strength,
                reading.temperature,
                JSON.stringify(reading.metadata),
                reading.recorded_at
            ]);

            // If this is a water level reading, also update water_levels table
            if (['water_level', 'level'].includes(reading.reading_type)) {
                await this.updateWaterLevelFromSensor(reading);
            }

            logger.debug(`Sensor reading saved: ${reading.sensor_uuid} - ${reading.reading_type}: ${reading.reading_value}`);
        } catch (error) {
            logger.error(`Error saving sensor reading: ${error.message}`);
        }
    }

    /**
     * Update water_levels table from sensor reading
     */
    async updateWaterLevelFromSensor(reading) {
        try {
            // Get sensor zone
            const sensor = await this.getSensorById(reading.sensor_uuid);
            
            if (!sensor || !sensor.zone) {
                return;
            }

            // Determine status based on level
            const thresholdQuery = `
                SELECT threshold_level FROM water_levels 
                WHERE zone = ? 
                ORDER BY measured_at DESC 
                LIMIT 1
            `;
            
            const [thresholdResult] = await database.pool.query(thresholdQuery, [sensor.zone]);
            const threshold = thresholdResult[0]?.threshold_level || 5.0;

            const ratio = reading.calibrated_value / threshold;
            const status = ratio >= 1.15 ? 'Critical' : 
                          ratio >= 1.0 ? 'High' : 
                          ratio >= 0.85 ? 'Moderate' : 'Low';

            const riskLevel = status === 'Critical' ? 'Critical' : 
                             status === 'High' ? 'High' : 
                             status === 'Moderate' ? 'Medium' : 'Low';

            // Insert into water_levels
            const query = `
                INSERT INTO water_levels 
                (location_id, zone, current_level, threshold_level, status, risk_level, 
                 data_source, confidence_score, measured_at)
                VALUES (?, ?, ?, ?, ?, ?, 'sensor', ?, ?)
            `;

            await database.pool.query(query, [
                sensor.location_id,
                sensor.zone,
                reading.calibrated_value,
                threshold,
                status,
                riskLevel,
                reading.quality_score,
                reading.recorded_at
            ]);

            // Broadcast via WebSocket
            if (websocketManager && websocketManager.io) {
                websocketManager.broadcastWaterLevelUpdate({
                    location_id: sensor.location_id,
                    location_name: sensor.zone,
                    water_level: reading.calibrated_value,
                    threshold_level: threshold,
                    status: status,
                    data_source: 'sensor',
                    confidence_score: reading.quality_score,
                    timestamp: new Date()
                });

                // Broadcast alert for critical/high status
                if (status === 'Critical' || status === 'High') {
                    websocketManager.broadcastAlert({
                        alert_id: `SENSOR-${Date.now()}-${sensor.id}`,
                        title: `🚨 Sensor Alert - ${sensor.zone}`,
                        message: `Water level at ${sensor.zone} has reached ${reading.calibrated_value.toFixed(2)}m (threshold: ${threshold}m). Data source: Physical sensor.`,
                        type: status,
                        zone: sensor.zone,
                        status: 'Active',
                        created_at: new Date()
                    });
                }
            }

        } catch (error) {
            logger.error(`Error updating water level from sensor: ${error.message}`);
        }
    }

    /**
     * Handle HTTP sensor data submission
     * Called from API route
     */
    async handleHttpSubmission(req) {
        try {
            const sensor = req.sensor; // Attached by authenticateSensor middleware
            
            const payload = req.body;
            const readingType = payload.reading_type || payload.type || 'water_level';

            // Parse the reading
            const reading = await this.parseSensorReading(sensor.sensor_id, readingType, payload);
            
            if (!reading) {
                throw new Error('Failed to parse sensor reading');
            }

            // Save immediately (bypass queue for HTTP)
            await this.saveSensorReading(reading);

            logger.info(`HTTP sensor data submitted: ${sensor.sensor_name} (${readingType})`);

            return {
                success: true,
                message: 'Sensor reading received and processed',
                reading: {
                    value: reading.reading_value,
                    type: reading.reading_type,
                    unit: reading.unit,
                    timestamp: reading.recorded_at
                }
            };

        } catch (error) {
            logger.error('Error handling HTTP sensor submission:', error);
            throw error;
        }
    }

    /**
     * Get service status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            mqttConnected: this.mqttClient ? this.mqttClient.connected : false,
            mqttBrokerUrl: this.mqttBrokerUrl,
            queueSize: this.processingQueue.length,
            isProcessing: this.isProcessing
        };
    }

    /**
     * Get recent sensor readings
     */
    async getRecentReadings(sensorId, limit = 50) {
        try {
            let query;
            let params;

            if (sensorId) {
                query = `
                    SELECT sr.*, s.sensor_id, s.sensor_name, s.sensor_type, s.zone
                    FROM sensor_readings sr
                    INNER JOIN sensors s ON sr.sensor_id = s.id
                    WHERE s.sensor_id = ?
                    ORDER BY sr.recorded_at DESC
                    LIMIT ?
                `;
                params = [sensorId, limit];
            } else {
                query = `
                    SELECT sr.*, s.sensor_id, s.sensor_name, s.sensor_type, s.zone
                    FROM sensor_readings sr
                    INNER JOIN sensors s ON sr.sensor_id = s.id
                    ORDER BY sr.recorded_at DESC
                    LIMIT ?
                `;
                params = [limit];
            }

            const [results] = await database.pool.query(query, params);
            return results;
        } catch (error) {
            logger.error('Error fetching recent sensor readings:', error);
            return [];
        }
    }

    /**
     * Get sensor readings summary
     */
    async getSensorSummary(sensorId) {
        try {
            const query = `
                SELECT 
                    s.sensor_id,
                    s.sensor_name,
                    s.sensor_type,
                    s.zone,
                    s.status,
                    COUNT(sr.id) as total_readings,
                    MAX(sr.recorded_at) as last_reading_at,
                    AVG(sr.reading_value) as avg_value,
                    MAX(sr.reading_value) as max_value,
                    MIN(sr.reading_value) as min_value,
                    AVG(sr.quality_score) as avg_quality
                FROM sensors s
                LEFT JOIN sensor_readings sr ON s.id = sr.sensor_id
                    AND sr.recorded_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
                WHERE s.sensor_id = ?
                GROUP BY s.id
            `;

            const [results] = await database.pool.query(query, [sensorId]);
            return results[0] || null;
        } catch (error) {
            logger.error(`Error fetching sensor summary for ${sensorId}: ${error.message}`);
            return null;
        }
    }
}

// Export singleton instance
const sensorIngestionService = new SensorIngestionService();

// Auto-start if enabled in environment
if (process.env.SENSOR_INGESTION_ENABLED === 'true' && process.env.NODE_ENV !== 'test') {
    setTimeout(() => {
        sensorIngestionService.start();
    }, 11000); // Start after 11 seconds (after other services)
}

module.exports = sensorIngestionService;
