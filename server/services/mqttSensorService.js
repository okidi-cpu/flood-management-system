// server/services/mqttSensorService.js - MQTT Sensor Data Ingestion
const mqtt = require('mqtt');
const database = require('../config/database');
const logger = require('../utils/logger');
const websocketManager = require('../utils/websocketManager');

class MQTTSensorService {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.mqttBroker = process.env.MQTT_BROKER || 'mqtt://localhost:1883';
        this.mqttUsername = process.env.MQTT_USERNAME || '';
        this.mqttPassword = process.env.MQTT_PASSWORD || '';
        this.topics = {
            waterLevel: 'flood/sensors/waterlevel/+',
            flowRate: 'flood/sensors/flowrate/+',
            rainfall: 'flood/sensors/rainfall/+',
            status: 'flood/sensors/status/+'
        };
    }

    /**
     * Connect to MQTT broker
     */
    async connect() {
        try {
            const options = {
                clientId: `flood_backend_${Math.random().toString(16).substr(2, 8)}`,
                clean: true,
                reconnectPeriod: 5000,
                connectTimeout: 30000
            };

            if (this.mqttUsername) {
                options.username = this.mqttUsername;
                options.password = this.mqttPassword;
            }

            this.client = mqtt.connect(this.mqttBroker, options);

            this.client.on('connect', () => {
                this.isConnected = true;
                logger.info(`MQTT connected to ${this.mqttBroker}`);
                
                // Subscribe to all sensor topics
                Object.values(this.topics).forEach(topic => {
                    this.client.subscribe(topic, (err) => {
                        if (!err) {
                            logger.info(`Subscribed to MQTT topic: ${topic}`);
                        } else {
                            logger.error(`Failed to subscribe to ${topic}:`, err);
                        }
                    });
                });
            });

            this.client.on('message', (topic, message) => {
                this.handleSensorData(topic, message.toString());
            });

            this.client.on('error', (error) => {
                logger.error('MQTT error:', error);
            });

            this.client.on('close', () => {
                this.isConnected = false;
                logger.warn('MQTT connection closed');
            });

        } catch (error) {
            logger.error('Error connecting to MQTT broker:', error);
        }
    }

    /**
     * Handle incoming sensor data
     */
    async handleSensorData(topic, payload) {
        try {
            const data = JSON.parse(payload);
            const sensorType = this.getSensorType(topic);
            const locationId = this.extractLocationId(topic);

            logger.debug(`MQTT Data received - Type: ${sensorType}, Location: ${locationId}`);

            if (sensorType === 'waterlevel') {
                await this.saveWaterLevelData(locationId, data);
            } else if (sensorType === 'flowrate') {
                await this.saveFlowRateData(locationId, data);
            } else if (sensorType === 'rainfall') {
                await this.saveRainfallData(locationId, data);
            }

            // Broadcast real-time update
            if (websocketManager && websocketManager.io) {
                websocketManager.broadcastSensorUpdate({
                    type: sensorType,
                    location_id: locationId,
                    data: data,
                    timestamp: new Date()
                });
            }

        } catch (error) {
            logger.error('Error processing MQTT sensor data:', error);
        }
    }

    /**
     * Save water level data from sensor
     */
    async saveWaterLevelData(locationId, data) {
        try {
            const query = `
                INSERT INTO water_levels 
                (location_id, zone, current_level, threshold_level, status, 
                 data_source, confidence_score, measured_at, raw_data)
                VALUES (?, ?, ?, ?, ?, 'sensor', ?, NOW(), ?)
            `;

            // Get location name and threshold
            const [location] = await database.pool.query(
                'SELECT name, threshold_level FROM locations WHERE id = ?',
                [locationId]
            );

            const locationName = location[0]?.name || 'Unknown';
            const threshold = location[0]?.threshold_level || 5.0;
            const status = data.level >= threshold ? 'Critical' : 
                          data.level >= threshold * 0.85 ? 'High' :
                          data.level >= threshold * 0.6 ? 'Moderate' : 'Low';

            await database.pool.query(query, [
                locationId,
                locationName,
                data.level,
                threshold,
                status,
                data.confidence || 0.95,
                JSON.stringify(data)
            ]);

            logger.info(`Water level saved from sensor - Location: ${locationName}, Level: ${data.level}m`);
        } catch (error) {
            logger.error('Error saving water level data:', error);
        }
    }

    async saveFlowRateData(locationId, data) {
        try {
            const query = `
                INSERT INTO flow_rate_readings 
                (location_id, flow_rate, velocity, data_source, measured_at, raw_data)
                VALUES (?, ?, ?, 'sensor', NOW(), ?)
            `;

            await database.pool.query(query, [
                locationId,
                data.flow_rate,
                data.velocity,
                JSON.stringify(data)
            ]);

            logger.debug(`Flow rate saved for location ${locationId}: ${data.flow_rate} m³/s`);
        } catch (error) {
            logger.error('Error saving flow rate data:', error);
        }
    }

    async saveRainfallData(locationId, data) {
        try {
            const query = `
                INSERT INTO rainfall_readings 
                (location_id, rainfall_mm, intensity, duration_minutes, data_source, measured_at, raw_data)
                VALUES (?, ?, ?, ?, 'sensor', NOW(), ?)
            `;

            await database.pool.query(query, [
                locationId,
                data.rainfall,
                data.intensity || 0,
                data.duration || 0,
                JSON.stringify(data)
            ]);

            logger.debug(`Rainfall data saved for location ${locationId}: ${data.rainfall}mm`);
        } catch (error) {
            logger.error('Error saving rainfall data:', error);
        }
    }

    getSensorType(topic) {
        if (topic.includes('waterlevel')) return 'waterlevel';
        if (topic.includes('flowrate')) return 'flowrate';
        if (topic.includes('rainfall')) return 'rainfall';
        if (topic.includes('status')) return 'status';
        return 'unknown';
    }

    extractLocationId(topic) {
        const parts = topic.split('/');
        return parts[parts.length - 1];
    }

    /**
     * Disconnect from MQTT broker
     */
    disconnect() {
        if (this.client) {
            this.client.end();
            this.isConnected = false;
            logger.info('MQTT disconnected');
        }
    }

    getStatus() {
        return {
            isConnected: this.isConnected,
            broker: this.mqttBroker,
            topics: this.topics
        };
    }
}

module.exports = new MQTTSensorService();