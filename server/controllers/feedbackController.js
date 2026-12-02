/**
 * server/controllers/feedbackController.js
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');

class FeedbackController {
    static async getAll(req, res) {
        try {
            const [feedback] = await pool.query(`
                SELECT * FROM community_feedback
                ORDER BY created_at DESC
                LIMIT 50
            `);
            res.json({ success: true, data: feedback });
        } catch (error) {
            logger.error('Error fetching feedback: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async create(req, res) {
        try {
            const { user_name, zone, message, status } = req.body;
            const [result] = await pool.query(
                `INSERT INTO community_feedback (user_name, zone, message, status)
                 VALUES (?, ?, ?, ?)`,
                [user_name, zone, message, status || 'Pending']
            );
            res.status(201).json({ success: true, id: result.insertId, message: 'Feedback created' });
        } catch (error) {
            logger.error('Error creating feedback: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async updateStatus(req, res) {
        try {
            const { id } = req.params;
            const { status } = req.body;
            await pool.query(
                'UPDATE community_feedback SET status=? WHERE id=?',
                [status, id]
            );
            res.json({ success: true, message: 'Feedback status updated' });
        } catch (error) {
            logger.error('Error updating feedback status: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM community_feedback WHERE id=?', [id]);
            res.json({ success: true, message: 'Feedback deleted' });
        } catch (error) {
            logger.error('Error deleting feedback: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = FeedbackController;
