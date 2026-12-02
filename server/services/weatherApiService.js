// server/services/weatherApiService.js - External Weather Data Integration
// Fetches real-time weather data from Open-Meteo API (free, no API key required)

const axios = require('axios');
const cron = require('node-cron');
const database = require('../config/database');
const logger = require('../utils/logger');
const websocketManager = require('../utils/websocketManager');

class WeatherApiService {
    constructor() {
        this.isRunning = false;
        this.updateInterval = parseInt(process.env.WEATHER_UPDATE_INTERVAL) || 900000; // 15 minutes default
        this.cronJob = null;
        this.lastUpdate = null;
        
        // Nairobi coordinates (center point for all monitoring locations)
        this.baseLat = -1.2500;
        this.baseLon = 36.8500;
        
        // Specific coordinates for each monitoring zone
        this.zones = {
            'Mathare': { lat: -1.2167, lon: 36.8167 },
            'Dandora': { lat: -1.2500, lon: 36.8833 },
            'Mukuru': { lat: -1.3167, lon: 36.8500 },
            'Kasarani': { lat: -1.2167, lon: 36.9000 },
            'Westlands': { lat: -1.2667, lon: 36.8000 },
            'Lavington': { lat: -1.2833, lon: 36.7833 },
            'Kayole': { lat: -1.2833, lon: 36.8833 },
            'Kariobangi': { lat: -1.2333, lon: 36.8667 }
        };

        // WMO weather code interpretation
        this.weatherCodes = {
            0: 'Clear Sky',
            1: 'Mainly Clear',
            2: 'Partly Cloudy',
            3: 'Overcast',
            45: 'Foggy',
            48: 'Depositing Rime Fog',
            51: 'Light Drizzle',
            53: 'Moderate Drizzle',
            55: 'Dense Drizzle',
            56: 'Light Freezing Drizzle',
            57: 'Dense Freezing Drizzle',
            61: 'Slight Rain',
            63: 'Moderate Rain',
            65: 'Heavy Rain',
            66: 'Light Freezing Rain',
            67: 'Heavy Freezing Rain',
            71: 'Slight Snow',
            73: 'Moderate Snow',
            75: 'Heavy Snow',
            77: 'Snow Grains',
            80: 'Slight Rain Showers',
            81: 'Moderate Rain Showers',
            82: 'Violent Rain Showers',
            85: 'Slight Snow Showers',
            86: 'Heavy Snow Showers',
            95: 'Thunderstorm',
            96: 'Thunderstorm with Slight Hail',
            99: 'Thunderstorm with Heavy Hail'
        };
    }

    /**
     * Start weather API data fetching
     */
    start() {
        if (process.env.WEATHER_API_ENABLED !== 'true') {
            logger.info('Weather API service is disabled in environment');
            return;
        }

        if (this.isRunning) {
            logger.warn('Weather API service is already running');
            return;
        }

        this.isRunning = true;
        logger.info('Starting Weather API service');

        // Fetch immediately
        this.fetchWeatherData();

        // Schedule regular updates using cron
        // Convert interval to cron schedule
        if (this.updateInterval <= 300000) { // 5 minutes or less
            this.cronJob = cron.schedule('*/5 * * * *', () => this.fetchWeatherData());
        } else if (this.updateInterval <= 600000) { // 10 minutes or less
            this.cronJob = cron.schedule('*/10 * * * *', () => this.fetchWeatherData());
        } else { // 15+ minutes
            this.cronJob = cron.schedule('*/15 * * * *', () => this.fetchWeatherData());
        }

        logger.info(`Weather API service scheduled with ~${this.updateInterval / 60000} minute intervals`);
    }

    /**
     * Stop weather API service
     */
    stop() {
        if (!this.isRunning) {
            return;
        }

        if (this.cronJob) {
            this.cronJob.stop();
            this.cronJob = null;
        }

        this.isRunning = false;
        logger.info('Weather API service stopped');
    }

    /**
     * Fetch weather data from Open-Meteo API for all zones
     */
    async fetchWeatherData() {
        try {
            logger.info('Fetching weather data from Open-Meteo API');

            const results = [];

            for (const [zoneName, coords] of Object.entries(this.zones)) {
                try {
                    const weatherData = await this.fetchZoneWeather(zoneName, coords);
                    if (weatherData) {
                        results.push(weatherData);
                    }
                } catch (error) {
                    logger.error(`Error fetching weather for ${zoneName}: ${error.message}`);
                }
            }

            this.lastUpdate = new Date();

            if (results.length > 0) {
                logger.info(`Successfully fetched weather data for ${results.length}/${Object.keys(this.zones).length} zones`);
                
                // Broadcast weather update via WebSocket
                if (websocketManager && websocketManager.io) {
                    websocketManager.broadcastDashboardUpdate({
                        type: 'weather_update',
                        zones_updated: results.length,
                        timestamp: new Date()
                    });
                }
            }

            return results;
        } catch (error) {
            logger.error('Error in weather data fetch:', error);
            return [];
        }
    }

    /**
     * Fetch weather data for a specific zone
     */
    async fetchZoneWeather(zoneName, coords) {
        try {
            // Open-Meteo API endpoint
            const url = 'https://api.open-meteo.com/v1/forecast';
            
            const params = {
                latitude: coords.lat,
                longitude: coords.lon,
                current: [
                    'temperature_2m',
                    'relative_humidity_2m',
                    'precipitation',
                    'weather_code',
                    'wind_speed_10m',
                    'wind_direction_10m'
                ].join(','),
                timezone: 'Africa/Nairobi'
            };

            const response = await axios.get(url, {
                params,
                timeout: 10000, // 10 second timeout
                headers: {
                    'User-Agent': 'Flood-Management-System/1.0'
                }
            });

            if (!response.data || !response.data.current) {
                logger.warn(`No weather data received for ${zoneName}`);
                return null;
            }

            const current = response.data.current;
            const weatherCode = current.weather_code || 0;
            const condition = this.weatherCodes[weatherCode] || 'Unknown';

            // Save to database (matching your actual table schema)
            await this.saveWeatherData({
                zone: zoneName,
                temperature: current.temperature_2m || 0,
                humidity: current.relative_humidity_2m || 0,
                rainfall: current.precipitation || 0,
                wind_speed: current.wind_speed_10m || 0,
                wind_direction: this.formatWindDirection(current.wind_direction_10m || 0),
                weather_condition: condition,
                forecast_text: this.getForecastText(weatherCode, current.precipitation),
                measured_at: new Date()
            });

            logger.debug(`Weather fetched for ${zoneName}: ${condition}, ${current.temperature_2m}°C, Rain: ${current.precipitation}mm`);

            return {
                zone: zoneName,
                temperature: current.temperature_2m,
                humidity: current.relative_humidity_2m,
                rainfall: current.precipitation,
                wind_speed: current.wind_speed_10m,
                weather_condition: condition,
                timestamp: new Date()
            };

        } catch (error) {
            logger.error(`Error fetching weather for ${zoneName}: ${error.message}`);
            return null;
        }
    }

    /**
     * Format wind direction from degrees to cardinal direction
     */
    formatWindDirection(degrees) {
        const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        const index = Math.round(degrees / 45) % 8;
        return directions[index];
    }

    /**
     * Generate forecast text based on weather code and precipitation
     */
    getForecastText(weatherCode, precipitation) {
        const condition = this.weatherCodes[weatherCode] || 'Unknown';
        
        if (precipitation > 20) {
            return `Heavy rainfall expected. ${condition} conditions with significant precipitation.`;
        } else if (precipitation > 10) {
            return `Moderate rainfall. ${condition} conditions. Monitor water levels.`;
        } else if (precipitation > 0) {
            return `Light ${condition.toLowerCase()} with ${precipitation}mm precipitation.`;
        }
        
        return `${condition} conditions with no rainfall expected.`;
    }

    /**
     * Save weather data to database (fixed for your schema)
     */
    async saveWeatherData(data) {
        try {
            // Ensure table has required structure
            await this.ensureWeatherTableExists();

            // Only insert columns that exist in your table
            const query = `
                INSERT INTO weather_data 
                (zone, temperature, humidity, rainfall, wind_speed, wind_direction, 
                 weather_condition, forecast_text, measured_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;

            await database.pool.query(query, [
                data.zone,
                data.temperature,
                data.humidity,
                data.rainfall,
                data.wind_speed,
                data.wind_direction,
                data.weather_condition,
                data.forecast_text,
                data.measured_at
            ]);

            logger.debug(`Weather data saved for ${data.zone}`);
        } catch (error) {
            logger.error(`Error saving weather data for ${data.zone}: ${error.message}`);
        }
    }

    /**
     * Ensure weather_data table exists with correct schema
     */
    async ensureWeatherTableExists() {
        try {
            // Check if table exists first
            const [tables] = await database.pool.query(`
                SHOW TABLES LIKE 'weather_data'
            `);
            
            if (tables.length === 0) {
                // Create table if it doesn't exist
                await database.pool.query(`
                    CREATE TABLE weather_data (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        zone VARCHAR(100) NOT NULL,
                        temperature DECIMAL(5, 2),
                        humidity INT,
                        rainfall DECIMAL(10, 2),
                        wind_speed DECIMAL(10, 2),
                        wind_direction VARCHAR(10),
                        weather_condition VARCHAR(100),
                        forecast_text TEXT,
                        measured_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        INDEX idx_zone (zone),
                        INDEX idx_measured_at (measured_at)
                    )
                `);
                logger.info('Created weather_data table');
            }
        } catch (error) {
            logger.error('Error ensuring weather_data table exists:', error);
        }
    }

    /**
     * Get latest weather data for a specific zone
     */
    async getLatestWeather(zone) {
        try {
            const query = `
                SELECT * FROM weather_data 
                WHERE zone = ? 
                ORDER BY measured_at DESC 
                LIMIT 1
            `;

            const [results] = await database.pool.query(query, [zone]);
            return results[0] || null;
        } catch (error) {
            logger.error(`Error getting latest weather for ${zone}: ${error.message}`);
            return null;
        }
    }

    /**
     * Get latest weather data for all zones
     */
    async getAllLatestWeather() {
        try {
            const query = `
                SELECT wd1.* 
                FROM weather_data wd1
                INNER JOIN (
                    SELECT zone, MAX(measured_at) as max_time 
                    FROM weather_data 
                    GROUP BY zone
                ) wd2 ON wd1.zone = wd2.zone AND wd1.measured_at = wd2.max_time
                ORDER BY wd1.zone
            `;

            const [results] = await database.pool.query(query);
            return results;
        } catch (error) {
            logger.error('Error getting latest weather for all zones:', error);
            return [];
        }
    }

    /**
     * Get weather history for a zone
     */
    async getWeatherHistory(zone, hours = 24) {
        try {
            const query = `
                SELECT * FROM weather_data 
                WHERE zone = ? 
                AND measured_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)
                ORDER BY measured_at DESC
                LIMIT 100
            `;

            const [results] = await database.pool.query(query, [zone, hours]);
            return results;
        } catch (error) {
            logger.error(`Error getting weather history for ${zone}: ${error.message}`);
            return [];
        }
    }

    /**
     * Get service status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            updateInterval: this.updateInterval,
            zonesMonitored: Object.keys(this.zones).length,
            lastUpdate: this.lastUpdate || null
        };
    }
}

// Export singleton instance
const weatherApiService = new WeatherApiService();

// Auto-start if enabled in environment
if (process.env.WEATHER_API_ENABLED === 'true' && process.env.NODE_ENV !== 'test') {
    setTimeout(() => {
        weatherApiService.start();
    }, 7000); // Start after 7 seconds (after main services)
}

module.exports = weatherApiService;