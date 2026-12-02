/**
 * server/controllers/weatherController.js
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');
const weatherApiService = require('../services/weatherApiService');

class WeatherController {
    static async getAll(req, res) {
        try {
            const [weather] = await pool.query(`
                SELECT * FROM weather_data
                ORDER BY measured_at DESC
            `);
            res.json({ 
                success: true, 
                data: weather,
                data_source: process.env.WEATHER_API_ENABLED === 'true' ? 'api' : 'manual'
            });
        } catch (error) {
            logger.error('Error fetching weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async getLatest(req, res) {
        try {
            const [weather] = await pool.query(`
                SELECT wd.* FROM weather_data wd
                INNER JOIN (
                    SELECT zone, MAX(measured_at) as max_time
                    FROM weather_data
                    GROUP BY zone
                ) latest ON wd.zone = latest.zone AND wd.measured_at = latest.max_time
                ORDER BY wd.zone
            `);
            res.json({ 
                success: true, 
                data: weather,
                data_source: process.env.WEATHER_API_ENABLED === 'true' ? 'api' : 'manual'
            });
        } catch (error) {
            logger.error('Error fetching latest weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async getLatestByZone(req, res) {
        try {
            const { zone } = req.params;
            const weather = await weatherApiService.getLatestWeather(zone);
            
            if (!weather) {
                return res.status(404).json({
                    success: false,
                    message: 'No weather data found for this zone'
                });
            }

            res.json({ 
                success: true, 
                data: weather,
                data_source: process.env.WEATHER_API_ENABLED === 'true' ? 'api' : 'manual'
            });
        } catch (error) {
            logger.error('Error fetching latest weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async getHistory(req, res) {
        try {
            const { zone } = req.params;
            const { hours = 24 } = req.query;
            
            const history = await weatherApiService.getWeatherHistory(zone, parseInt(hours));
            
            res.json({ 
                success: true, 
                data: history,
                count: history.length,
                data_source: process.env.WEATHER_API_ENABLED === 'true' ? 'api' : 'manual'
            });
        } catch (error) {
            logger.error('Error fetching weather history: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async getServiceStatus(req, res) {
        try {
            const status = weatherApiService.getStatus();
            res.json({ 
                success: true, 
                data: status
            });
        } catch (error) {
            logger.error('Error fetching weather service status: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async create(req, res) {
        try {
            const { zone, temperature, rainfall, humidity, weather_condition, measured_at } = req.body;
            const [result] = await pool.query(
                `INSERT INTO weather_data (zone, temperature, rainfall, humidity, weather_condition, measured_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [zone, temperature, rainfall, humidity, weather_condition, measured_at || new Date()]
            );
            res.status(201).json({ success: true, id: result.insertId, message: 'Weather data created' });
        } catch (error) {
            logger.error('Error creating weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async update(req, res) {
        try {
            const { id } = req.params;
            const { zone, temperature, rainfall, humidity, weather_condition, measured_at } = req.body;
            await pool.query(
                `UPDATE weather_data SET zone=?, temperature=?, rainfall=?, humidity=?, weather_condition=?, measured_at=?
                 WHERE id=?`,
                [zone, temperature, rainfall, humidity, weather_condition, measured_at, id]
            );
            res.json({ success: true, message: 'Weather data updated' });
        } catch (error) {
            logger.error('Error updating weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM weather_data WHERE id=?', [id]);
            res.json({ success: true, message: 'Weather data deleted' });
        } catch (error) {
            logger.error('Error deleting weather data: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = WeatherController;
