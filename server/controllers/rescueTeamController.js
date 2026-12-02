/**
 * server/controllers/rescueTeamController.js
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');

class RescueTeamController {
    static async getAll(req, res) {
        try {
            const [teams] = await pool.query(`
                SELECT rt.*, u.username as leader_name
                FROM rescue_teams rt
                LEFT JOIN users u ON rt.leader_id = u.id
                ORDER BY rt.zone
            `);
            res.json({ success: true, data: teams });
        } catch (error) {
            logger.error('Error fetching rescue teams: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async create(req, res) {
        try {
            const { team_name, zone, members_count, status, current_deployment, leader_id, equipment } = req.body;
            
            // Generate a unique team_id if not provided
            const teamId = `RT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
            
            const [result] = await pool.query(
                `INSERT INTO rescue_teams (team_id, team_name, zone, members_count, status, current_deployment, equipment, leader_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [teamId, team_name, zone, members_count || 0, status || 'Active', current_deployment, equipment, leader_id]
            );
            res.status(201).json({ success: true, id: result.insertId, team_id: teamId, message: 'Rescue team created' });
        } catch (error) {
            logger.error('Error creating rescue team: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async update(req, res) {
        try {
            const { id } = req.params;
            const { team_name, zone, members_count, status, current_deployment, leader_id, equipment } = req.body;
            await pool.query(
                `UPDATE rescue_teams SET team_name=?, zone=?, members_count=?, status=?, current_deployment=?, equipment=?, leader_id=?
                 WHERE id=?`,
                [team_name, zone, members_count, status, current_deployment, equipment, leader_id, id]
            );
            res.json({ success: true, message: 'Rescue team updated' });
        } catch (error) {
            logger.error('Error updating rescue team: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const { id } = req.params;
            await pool.query('DELETE FROM rescue_teams WHERE id=?', [id]);
            res.json({ success: true, message: 'Rescue team deleted' });
        } catch (error) {
            logger.error('Error deleting rescue team: ' + error.message);
            res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = RescueTeamController;
