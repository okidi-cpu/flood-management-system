// server/models/Incident.js
const database = require('../config/database');
const logger = require('../utils/logger');

class Incident {
    /**
     * Create a new incident
     */
    static async create(data) {
        try {
            const { location, zone, type, priority, status, description, reported_by, water_level } = data;

            const sql = `
                INSERT INTO incidents (incident_id, title, location, zone, type, priority, status, description, reported_by, water_level, reported_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
            `;

            const incidentId = `INC-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
            const title = `${type} - ${location}`;
            await database.pool.query(sql, [incidentId, title, location, zone, type, priority, status, description, reported_by, water_level || null]);

            logger.info('Incident created:', { incidentId, type, zone, priority });
            return { incidentId, ...data };
        } catch (error) {
            logger.error('Error creating incident:', error);
            throw error;
        }
    }

    /**
     * Get all incidents with pagination
     */
    static async getAll(limit = 100, offset = 0) {
        try {
            const sql = `
                SELECT 
                    i.incident_id,
                    i.location,
                    i.zone,
                    i.type,
                    i.priority,
                    i.status,
                    i.description,
                    i.water_level,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                ORDER BY i.reported_at DESC
                LIMIT ? OFFSET ?
            `;
            const [rows] = await database.pool.query(sql, [parseInt(limit), parseInt(offset)]);
            return rows;
        } catch (error) {
            logger.error('Error getting incidents:', error);
            throw error;
        }
    }

    /**
     * Get incident by ID
     */
    static async getById(incidentId) {
        try {
            const sql = `
                SELECT 
                    i.*,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                WHERE i.incident_id = ?
            `;
            const [rows] = await database.pool.query(sql, [incidentId]);
            return rows.length > 0 ? rows[0] : null;
        } catch (error) {
            logger.error('Error getting incident by ID:', error);
            throw error;
        }
    }

    /**
     * Update incident status
     */
    static async updateStatus(incidentId, status, resolved_by = null) {
        try {
            const sql = `
                UPDATE incidents 
                SET status = ?, resolved_by = ?, resolved_at = NOW()
                WHERE incident_id = ?
            `;
            const [result] = await database.pool.query(sql, [status, resolved_by, incidentId]);
            return result.affectedRows > 0;
        } catch (error) {
            logger.error('Error updating incident status:', error);
            throw error;
        }
    }

    /**
     * Update incident
     */
    static async update(incidentId, updateData) {
        try {
            const fields = Object.keys(updateData).map(key => `${key} = ?`).join(', ');
            const values = Object.values(updateData);
            
            const sql = `UPDATE incidents SET ${fields} WHERE incident_id = ?`;
            const [result] = await database.pool.query(sql, [...values, incidentId]);
            return result.affectedRows > 0;
        } catch (error) {
            logger.error('Error updating incident:', error);
            throw error;
        }
    }

    /**
     * Delete incident
     */
    static async delete(incidentId) {
        try {
            const sql = 'DELETE FROM incidents WHERE incident_id = ?';
            const [result] = await database.pool.query(sql, [incidentId]);
            return result.affectedRows > 0;
        } catch (error) {
            logger.error('Error deleting incident:', error);
            throw error;
        }
    }

    /**
     * Get incidents by zone
     */
    static async getByZone(zone, limit = 50) {
        try {
            const sql = `
                SELECT * FROM incidents 
                WHERE zone = ? 
                ORDER BY reported_at DESC 
                LIMIT ?
            `;
            const [rows] = await database.pool.query(sql, [zone, parseInt(limit)]);
            return rows;
        } catch (error) {
            logger.error('Error getting incidents by zone:', error);
            throw error;
        }
    }

    /**
     * Get active incidents
     */
    static async getActive() {
        try {
            const sql = `
                SELECT * FROM incidents 
                WHERE status IN ('Active', 'Monitoring', 'Escalated')
                ORDER BY reported_at DESC
            `;
            const [rows] = await database.pool.query(sql);
            return rows;
        } catch (error) {
            logger.error('Error getting active incidents:', error);
            throw error;
        }
    }

    /**
     * Get incidents by priority
     */
    static async getByPriority(priority, limit = 50) {
        try {
            const sql = `
                SELECT * FROM incidents 
                WHERE priority = ? 
                ORDER BY reported_at DESC 
                LIMIT ?
            `;
            const [rows] = await database.pool.query(sql, [priority, parseInt(limit)]);
            return rows;
        } catch (error) {
            logger.error('Error getting incidents by priority:', error);
            throw error;
        }
    }
}

module.exports = Incident;
