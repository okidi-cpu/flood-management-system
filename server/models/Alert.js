// server/models/Alert.js
const database = require('../config/database');
const logger = require('../utils/logger');

class Alert {
    /**
     * Create a new alert
     */
    static async create(data) {
        try {
            const { title, message, type, zone, status, created_by } = data;
            
            const sql = `
                INSERT INTO alerts (alert_id, title, message, type, zone, status, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
            `;
            
            const alertId = `ALT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
            await database.pool.query(sql, [alertId, title, message, type, zone, status, created_by]);
            
            logger.info('Alert created:', { alertId, type, zone });
            return { alertId, ...data };
        } catch (error) {
            logger.error('Error creating alert:', error);
            throw error;
        }
    }

    /**
     * Get all alerts with pagination
     */
    static async getAll(limit = 100, offset = 0) {
        try {
            const sql = `
                SELECT 
                    a.alert_id,
                    a.title,
                    a.message,
                    a.type,
                    a.zone,
                    a.status,
                    a.created_at,
                    u.username as created_by_name
                FROM alerts a
                LEFT JOIN users u ON u.id = a.created_by
                ORDER BY a.created_at DESC
                LIMIT ? OFFSET ?
            `;
            const [rows] = await database.pool.query(sql, [parseInt(limit), parseInt(offset)]);
            return rows;
        } catch (error) {
            logger.error('Error getting alerts:', error);
            throw error;
        }
    }

    /**
     * Get alert by ID
     */
    static async getById(alertId) {
        try {
            const sql = `
                SELECT 
                    a.*,
                    u.username as created_by_name
                FROM alerts a
                LEFT JOIN users u ON u.id = a.created_by
                WHERE a.alert_id = ?
            `;
            const [rows] = await database.pool.query(sql, [alertId]);
            return rows.length > 0 ? rows[0] : null;
        } catch (error) {
            logger.error('Error getting alert by ID:', error);
            throw error;
        }
    }

    /**
     * Update alert status
     */
    static async updateStatus(alertId, status, acknowledged_by = null) {
        try {
            const sql = `
                UPDATE alerts 
                SET status = ?, acknowledged_by = ?, acknowledged_at = NOW()
                WHERE alert_id = ?
            `;
            const [result] = await database.pool.query(sql, [status, acknowledged_by, alertId]);
            return result.affectedRows > 0;
        } catch (error) {
            logger.error('Error updating alert status:', error);
            throw error;
        }
    }

    /**
     * Delete alert
     */
    static async delete(alertId) {
        try {
            const sql = 'DELETE FROM alerts WHERE alert_id = ?';
            const [result] = await database.pool.query(sql, [alertId]);
            return result.affectedRows > 0;
        } catch (error) {
            logger.error('Error deleting alert:', error);
            throw error;
        }
    }

    /**
     * Get alerts by zone
     */
    static async getByZone(zone, limit = 50) {
        try {
            const sql = `
                SELECT * FROM alerts 
                WHERE zone = ? 
                ORDER BY created_at DESC 
                LIMIT ?
            `;
            const [rows] = await database.pool.query(sql, [zone, parseInt(limit)]);
            return rows;
        } catch (error) {
            logger.error('Error getting alerts by zone:', error);
            throw error;
        }
    }

    /**
     * Get active alerts
     */
    static async getActive() {
        try {
            const sql = `
                SELECT * FROM alerts 
                WHERE status IN ('Active', 'Acknowledged')
                ORDER BY created_at DESC
            `;
            const [rows] = await database.pool.query(sql);
            return rows;
        } catch (error) {
            logger.error('Error getting active alerts:', error);
            throw error;
        }
    }
}

module.exports = Alert;
