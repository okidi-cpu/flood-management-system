/**
 * server/controllers/evacuationController.js
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');

class EvacuationController {
    static async getAll(req, res) {
        try {
            const [centers] = await pool.query(`
                SELECT * FROM evacuation_centers
                ORDER BY (current_occupancy / max_capacity) DESC
            `);
            res.json({ success: true, data: centers });
        } catch (error) {
            logger.error('Error fetching evacuation centers: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async create(req, res) {
        try {
            const { name, zone, max_capacity, current_occupancy, status, contact_person, phone } = req.body;

            // Generate a unique center_id
            const timestamp = Date.now();
            const randomNum = Math.floor(Math.random() * 1000);
            const center_id = `EC-${timestamp}-${randomNum}`;

            const [result] = await pool.query(
                `INSERT INTO evacuation_centers 
                (center_id, name, zone, max_capacity, current_occupancy, status, contact_person, phone)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [center_id, name, zone, max_capacity || 0, current_occupancy || 0, status || 'Active', contact_person, phone]
            );
            res.status(201).json({ 
                success: true, 
                id: result.insertId, 
                center_id: center_id,
                message: 'Evacuation center created' 
            });
        } catch (error) {
            logger.error('Error creating evacuation center: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async update(req, res) {
        try {
            const { id } = req.params;
            const { name, zone, max_capacity, current_occupancy, status, contact_person, phone } = req.body;
            await pool.query(
                `UPDATE evacuation_centers SET name=?, zone=?, max_capacity=?, current_occupancy=?, status=?, contact_person=?, phone=?
                 WHERE id=?`,
                [name, zone, max_capacity, current_occupancy, status, contact_person, phone, id]
            );
            res.json({ success: true, message: 'Evacuation center updated' });
        } catch (error) {
            logger.error('Error updating evacuation center: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM evacuation_centers WHERE id=?', [id]);
            res.json({ success: true, message: 'Evacuation center deleted' });
        } catch (error) {
            logger.error('Error deleting evacuation center: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = EvacuationController;