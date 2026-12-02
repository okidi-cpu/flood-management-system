// server/models/WaterLevel.js
const database = require('../config/database');
const logger = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class WaterLevel {
    /**
     * Create water level record with proactive status logic
     */
    static async create(data) {
        try {
            const { location_id, water_level, threshold_level, recorded_by } = data;
            const id = uuidv4();

            // Refined status logic: Normal -> Warning (75%) -> Critical (100%)
            const status = water_level >= threshold_level ? 'Critical'
                         : water_level >= (threshold_level * 0.75) ? 'High'
                         : 'Low';

            const sql = `
                INSERT INTO water_levels (id, location_id, current_level, threshold_level, status, measured_at)
                VALUES (?, ?, ?, ?, ?, NOW())
            `;

            await database.pool.query(sql, [id, location_id, water_level, threshold_level, status]);

            logger.info('Water level recorded:', { id, location_id, status });
            return { id, location_id, water_level, threshold_level, status };
        } catch (error) {
            logger.error('Error creating water level record:', error);
            throw error;
        }
    }

    /**
     * Get latest water levels (one per location)
     * Optimized using Window Functions (MySQL 8.0+)
     */
    static async getLatest() {
        try {
            const sql = `
                WITH RankedLevels AS (
                    SELECT w.*, w.zone as location_name,
                           ROW_NUMBER() OVER(PARTITION BY w.zone ORDER BY w.measured_at DESC) as rn
                    FROM water_levels w
                )
                SELECT * FROM RankedLevels WHERE rn = 1
                ORDER BY current_level DESC
            `;
            return await database.pool.query(sql);
        } catch (error) {
            logger.error('Error getting latest water levels:', error);
            throw error;
        }
    }

    /**
     * Get paginated water level history
     */
    static async getAll(limit = 100, offset = 0) {
        try {
            const sql = `
                SELECT w.*, w.zone as location_name, u.username as recorded_by_name
                FROM water_levels w
                LEFT JOIN users u ON w.recorded_by = u.id
                ORDER BY w.measured_at DESC
                LIMIT ? OFFSET ?
            `;
            // Ensure limit/offset are integers to prevent SQL errors
            return await database.pool.query(sql, [parseInt(limit), parseInt(offset)]);
        } catch (error) {
            logger.error('Error getting all water levels:', error);
            throw error;
        }
    }

    // ... [getByLocation, getCritical, and delete remain solid as written]

    /**
     * Get stats including Trend comparison
     */
    static async getStats(locationId, days = 7) {
        try {
            const sql = `
                SELECT
                    AVG(current_level) as avg_level,
                    MAX(current_level) as max_level,
                    COUNT(*) as total_readings,
                    (SELECT status FROM water_levels WHERE location_id = ? ORDER BY measured_at DESC LIMIT 1) as current_status
                FROM water_levels
                WHERE location_id = ?
                AND measured_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            `;
            const results = await database.pool.query(sql, [locationId, locationId, days]);
            return results[0];
        } catch (error) {
            logger.error('Error fetching statistics:', error);
            throw error;
        }
    }
}

module.exports = WaterLevel;