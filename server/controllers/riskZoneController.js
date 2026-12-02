/**
 * server/controllers/riskZoneController.js
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');

class RiskZoneController {
    static async getAll(req, res) {
        try {
            const [zones] = await pool.query(`
                SELECT 
                    rz.*,
                    COUNT(DISTINCT i.id) as incident_count,
                    COUNT(DISTINCT a.id) as alert_count
                FROM risk_zones rz
                LEFT JOIN incidents i ON i.zone = rz.zone
                LEFT JOIN alerts a ON a.zone = rz.zone
                GROUP BY rz.id
                ORDER BY FIELD(rz.risk_level, 'Critical', 'High', 'Moderate', 'Low')
            `);
            res.json({ success: true, data: zones });
        } catch (error) {
            logger.error('Error fetching risk zones: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async create(req, res) {
        try {
            const { zone, risk_level, population_at_risk, description, latitude, longitude } = req.body;
            const [result] = await pool.query(
                `INSERT INTO risk_zones (zone, risk_level, population_at_risk, description, latitude, longitude)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [zone, risk_level, population_at_risk || 0, description, latitude, longitude]
            );
            res.status(201).json({ success: true, id: result.insertId, message: 'Risk zone created' });
        } catch (error) {
            logger.error('Error creating risk zone: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async update(req, res) {
        try {
            const { id } = req.params;
            const { zone, risk_level, population_at_risk, description, latitude, longitude } = req.body;
            await pool.query(
                `UPDATE risk_zones SET zone=?, risk_level=?, population_at_risk=?, description=?, latitude=?, longitude=?
                 WHERE id=?`,
                [zone, risk_level, population_at_risk, description, latitude, longitude, id]
            );
            res.json({ success: true, message: 'Risk zone updated' });
        } catch (error) {
            logger.error('Error updating risk zone: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM risk_zones WHERE id=?', [id]);
            res.json({ success: true, message: 'Risk zone deleted' });
        } catch (error) {
            logger.error('Error deleting risk zone: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = RiskZoneController;
