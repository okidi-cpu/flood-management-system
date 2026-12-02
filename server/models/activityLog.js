// server/models/ActivityLog.js - Activity Log Model

const database = require('../config/database');
const logger = require('../utils/logger');
const constants = require('../config/constants');

/**
 * ActivityLog Model
 * Manages activity logs, audit trails, and user actions
 */
class ActivityLog {
    /**
     * Create a new activity log entry
     * @param {object} activityData - Activity data
     * @returns {object} - Created activity log
     */
    static async create(activityData) {
        try {
            const {
                user_id,
                action,
                entity_type,
                entity_id,
                description,
                ip_address,
                user_agent,
                status,
                old_values = null,
                new_values = null,
                metadata = null
            } = activityData;

            // Validate required fields
            if (!user_id || !action) {
                throw new Error('user_id and action are required');
            }

            const query = `
                INSERT INTO activity_log (
                    user_id,
                    action,
                    entity_type,
                    entity_id,
                    description,
                    ip_address,
                    user_agent,
                    status,
                    old_values,
                    new_values,
                    metadata,
                    created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
            `;

            const values = [
                user_id,
                action,
                entity_type || null,
                entity_id || null,
                description || null,
                ip_address || null,
                user_agent || null,
                status || 'success',
                old_values ? JSON.stringify(old_values) : null,
                new_values ? JSON.stringify(new_values) : null,
                metadata ? JSON.stringify(metadata) : null
            ];

            const [result] = await database.query(query, values);

            logger.info('Activity log created', {
                user_id,
                action,
                entity_type,
                log_id: result.insertId
            });

            return {
                id: result.insertId,
                user_id,
                action,
                entity_type,
                entity_id,
                created_at: new Date()
            };
        } catch (error) {
            logger.error('Activity log creation error:', error);
            throw error;
        }
    }

    /**
     * Get all activity logs with pagination
     * @param {number} limit - Maximum records to return
     * @param {number} offset - Number of records to skip
     * @returns {array} - Activity logs
     */
    static async getAll(limit = 50, offset = 0) {
        try {
            // Validate pagination
            limit = Math.min(limit, 100); // Max 100
            offset = Math.max(offset, 0);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    u.email,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.ip_address,
                    al.status,
                    al.created_at,
                    al.old_values,
                    al.new_values,
                    al.metadata
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                ORDER BY al.created_at DESC
                LIMIT ? OFFSET ?
            `;

            const [logs] = await database.query(query, [limit, offset]);

            // Parse JSON fields
            const parsedLogs = logs.map(log => ({
                ...log,
                old_values: log.old_values ? JSON.parse(log.old_values) : null,
                new_values: log.new_values ? JSON.parse(log.new_values) : null,
                metadata: log.metadata ? JSON.parse(log.metadata) : null
            }));

            logger.info('Activity logs retrieved', { count: logs.length, limit, offset });

            return parsedLogs;
        } catch (error) {
            logger.error('Get all activity logs error:', error);
            throw error;
        }
    }

    /**
     * Get activity logs by user
     * @param {number} userId - User ID
     * @param {number} limit - Maximum records
     * @param {number} offset - Offset for pagination
     * @returns {array} - User's activity logs
     */
    static async getByUser(userId, limit = 50, offset = 0) {
        try {
            limit = Math.min(limit, 100);
            offset = Math.max(offset, 0);

            const query = `
                SELECT
                    id,
                    user_id,
                    action,
                    entity_type,
                    entity_id,
                    description,
                    ip_address,
                    status,
                    created_at,
                    old_values,
                    new_values,
                    metadata
                FROM activity_log
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT ? OFFSET ?
            `;

            const [logs] = await database.query(query, [userId, limit, offset]);

            const parsedLogs = logs.map(log => ({
                ...log,
                old_values: log.old_values ? JSON.parse(log.old_values) : null,
                new_values: log.new_values ? JSON.parse(log.new_values) : null,
                metadata: log.metadata ? JSON.parse(log.metadata) : null
            }));

            logger.info('User activity logs retrieved', { userId, count: logs.length });

            return parsedLogs;
        } catch (error) {
            logger.error('Get user activity logs error:', error);
            throw error;
        }
    }

    /**
     * Get activity logs by action type
     * @param {string} action - Action type (login, create, update, delete, etc)
     * @param {number} limit - Maximum records
     * @param {number} offset - Offset
     * @returns {array} - Logs matching action
     */
    static async getByAction(action, limit = 50, offset = 0) {
        try {
            limit = Math.min(limit, 100);
            offset = Math.max(offset, 0);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.status,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.action = ?
                ORDER BY al.created_at DESC
                LIMIT ? OFFSET ?
            `;

            const [logs] = await database.query(query, [action, limit, offset]);

            logger.info('Activity logs by action retrieved', { action, count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get activity logs by action error:', error);
            throw error;
        }
    }

    /**
     * Get activity logs by entity type
     * @param {string} entityType - Entity type (User, WaterLevel, Location, etc)
     * @param {number} limit - Maximum records
     * @param {number} offset - Offset
     * @returns {array} - Logs for entity type
     */
    static async getByEntityType(entityType, limit = 50, offset = 0) {
        try {
            limit = Math.min(limit, 100);
            offset = Math.max(offset, 0);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.status,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.entity_type = ?
                ORDER BY al.created_at DESC
                LIMIT ? OFFSET ?
            `;

            const [logs] = await database.query(query, [entityType, limit, offset]);

            logger.info('Activity logs by entity type retrieved', { entityType, count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get activity logs by entity type error:', error);
            throw error;
        }
    }

    /**
     * Get activity logs for specific entity
     * @param {string} entityType - Entity type
     * @param {number} entityId - Entity ID
     * @param {number} limit - Maximum records
     * @returns {array} - Audit trail for entity
     */
    static async getEntityAuditTrail(entityType, entityId, limit = 50) {
        try {
            limit = Math.min(limit, 100);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    u.email,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.status,
                    al.old_values,
                    al.new_values,
                    al.metadata,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.entity_type = ? AND al.entity_id = ?
                ORDER BY al.created_at DESC
                LIMIT ?
            `;

            const [logs] = await database.query(query, [entityType, entityId, limit]);

            const parsedLogs = logs.map(log => ({
                ...log,
                old_values: log.old_values ? JSON.parse(log.old_values) : null,
                new_values: log.new_values ? JSON.parse(log.new_values) : null,
                metadata: log.metadata ? JSON.parse(log.metadata) : null
            }));

            logger.info('Entity audit trail retrieved', { entityType, entityId, count: logs.length });

            return parsedLogs;
        } catch (error) {
            logger.error('Get entity audit trail error:', error);
            throw error;
        }
    }

    /**
     * Get activity logs by date range
     * @param {string} startDate - Start date (YYYY-MM-DD)
     * @param {string} endDate - End date (YYYY-MM-DD)
     * @param {number} limit - Maximum records
     * @param {number} offset - Offset
     * @returns {array} - Logs within date range
     */
    static async getByDateRange(startDate, endDate, limit = 50, offset = 0) {
        try {
            limit = Math.min(limit, 100);
            offset = Math.max(offset, 0);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.status,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE DATE(al.created_at) BETWEEN ? AND ?
                ORDER BY al.created_at DESC
                LIMIT ? OFFSET ?
            `;

            const [logs] = await database.query(query, [startDate, endDate, limit, offset]);

            logger.info('Activity logs by date range retrieved', { startDate, endDate, count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get activity logs by date range error:', error);
            throw error;
        }
    }

    /**
     * Get activity log by ID
     * @param {number} id - Activity log ID
     * @returns {object} - Activity log
     */
    static async getById(id) {
        try {
            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    u.email,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.ip_address,
                    al.user_agent,
                    al.status,
                    al.old_values,
                    al.new_values,
                    al.metadata,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.id = ?
            `;

            const [logs] = await database.query(query, [id]);

            if (logs.length === 0) {
                return null;
            }

            const log = logs[0];
            return {
                ...log,
                old_values: log.old_values ? JSON.parse(log.old_values) : null,
                new_values: log.new_values ? JSON.parse(log.new_values) : null,
                metadata: log.metadata ? JSON.parse(log.metadata) : null
            };
        } catch (error) {
            logger.error('Get activity log by ID error:', error);
            throw error;
        }
    }

    /**
     * Get activity statistics
     * @param {string} period - Period (day, week, month, year)
     * @returns {object} - Statistics
     */
    static async getStatistics(period = 'day') {
        try {
            let dateFormat = '%Y-%m-%d'; // day
            if (period === 'week') dateFormat = '%Y-W%v';
            if (period === 'month') dateFormat = '%Y-%m';
            if (period === 'year') dateFormat = '%Y';

            const query = `
                SELECT
                    DATE_FORMAT(created_at, ?) as period,
                    action,
                    COUNT(*) as count,
                    status
                FROM activity_log
                WHERE created_at >= DATE_SUB(NOW(), INTERVAL 1 ${period.toUpperCase()})
                GROUP BY DATE_FORMAT(created_at, ?), action, status
                ORDER BY period DESC, action, status
            `;

            const [stats] = await database.query(query, [dateFormat, dateFormat]);

            logger.info('Activity statistics retrieved', { period, count: stats.length });

            return stats;
        } catch (error) {
            logger.error('Get activity statistics error:', error);
            throw error;
        }
    }

    /**
     * Get activity summary
     * @returns {object} - Summary of activities
     */
    static async getSummary() {
        try {
            const query = `
                SELECT
                    COUNT(*) as total_logs,
                    COUNT(DISTINCT user_id) as unique_users,
                    COUNT(DISTINCT DATE(created_at)) as active_days,
                    MAX(created_at) as last_activity,
                    GROUP_CONCAT(DISTINCT action) as actions
                FROM activity_log
                WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
            `;

            const [result] = await database.query(query);

            logger.info('Activity summary retrieved');

            return result[0];
        } catch (error) {
            logger.error('Get activity summary error:', error);
            throw error;
        }
    }

    /**
     * Get user action history
     * @param {number} userId - User ID
     * @param {string} action - Specific action filter (optional)
     * @param {number} limit - Maximum records
     * @returns {array} - User's action history
     */
    static async getUserActionHistory(userId, action = null, limit = 100) {
        try {
            limit = Math.min(limit, 100);

            let query = `
                SELECT
                    id,
                    user_id,
                    action,
                    entity_type,
                    entity_id,
                    description,
                    status,
                    created_at
                FROM activity_log
                WHERE user_id = ?
            `;

            const params = [userId];

            if (action) {
                query += ` AND action = ?`;
                params.push(action);
            }

            query += ` ORDER BY created_at DESC LIMIT ?`;
            params.push(limit);

            const [logs] = await database.query(query, params);

            logger.info('User action history retrieved', { userId, count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get user action history error:', error);
            throw error;
        }
    }

    /**
     * Get suspicious activities
     * @param {number} limit - Maximum records
     * @returns {array} - Failed/suspicious activities
     */
    static async getSuspiciousActivities(limit = 50) {
        try {
            limit = Math.min(limit, 100);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    al.action,
                    al.entity_type,
                    al.ip_address,
                    al.status,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.status IN ('failed', 'error', 'unauthorized')
                ORDER BY al.created_at DESC
                LIMIT ?
            `;

            const [logs] = await database.query(query, [limit]);

            logger.info('Suspicious activities retrieved', { count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get suspicious activities error:', error);
            throw error;
        }
    }

    /**
     * Get failed login attempts
     * @param {number} limit - Maximum records
     * @returns {array} - Failed login attempts
     */
    static async getFailedLoginAttempts(limit = 50) {
        try {
            limit = Math.min(limit, 100);

            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    u.email,
                    al.ip_address,
                    al.user_agent,
                    al.status,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE al.action = 'login' AND al.status = 'failed'
                ORDER BY al.created_at DESC
                LIMIT ?
            `;

            const [logs] = await database.query(query, [limit]);

            logger.info('Failed login attempts retrieved', { count: logs.length });

            return logs;
        } catch (error) {
            logger.error('Get failed login attempts error:', error);
            throw error;
        }
    }

    /**
     * Delete activity logs older than specified days
     * @param {number} days - Delete logs older than this many days
     * @returns {object} - Deletion result
     */
    static async deleteOldLogs(days = 90) {
        try {
            const query = `
                DELETE FROM activity_log
                WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
            `;

            const [result] = await database.query(query, [days]);

            logger.info('Old activity logs deleted', {
                deletedCount: result.affectedRows,
                days
            });

            return {
                deletedCount: result.affectedRows,
                message: `Deleted ${result.affectedRows} logs older than ${days} days`
            };
        } catch (error) {
            logger.error('Delete old activity logs error:', error);
            throw error;
        }
    }

    /**
     * Clear all activity logs (Use with caution!)
     * @returns {object} - Deletion result
     */
    static async clearAll() {
        try {
            const query = 'DELETE FROM activity_log';
            const [result] = await database.query(query);

            logger.warn('All activity logs cleared', {
                deletedCount: result.affectedRows
            });

            return {
                deletedCount: result.affectedRows,
                message: `Cleared ${result.affectedRows} activity logs`
            };
        } catch (error) {
            logger.error('Clear all activity logs error:', error);
            throw error;
        }
    }

    /**
     * Get count of activity logs
     * @returns {number} - Total count
     */
    static async getCount() {
        try {
            const query = 'SELECT COUNT(*) as count FROM activity_log';
            const [result] = await database.query(query);

            logger.info('Activity log count retrieved', { count: result[0].count });

            return result[0].count;
        } catch (error) {
            logger.error('Get activity log count error:', error);
            throw error;
        }
    }

    /**
     * Export activity logs to JSON
     * @param {string} startDate - Start date
     * @param {string} endDate - End date
     * @returns {array} - Logs data
     */
    static async exportLogs(startDate, endDate) {
        try {
            const query = `
                SELECT
                    al.id,
                    al.user_id,
                    u.username,
                    u.email,
                    al.action,
                    al.entity_type,
                    al.entity_id,
                    al.description,
                    al.ip_address,
                    al.user_agent,
                    al.status,
                    al.old_values,
                    al.new_values,
                    al.metadata,
                    al.created_at
                FROM activity_log al
                LEFT JOIN users u ON al.user_id = u.id
                WHERE DATE(al.created_at) BETWEEN ? AND ?
                ORDER BY al.created_at DESC
            `;

            const [logs] = await database.query(query, [startDate, endDate]);

            const exportedLogs = logs.map(log => ({
                ...log,
                old_values: log.old_values ? JSON.parse(log.old_values) : null,
                new_values: log.new_values ? JSON.parse(log.new_values) : null,
                metadata: log.metadata ? JSON.parse(log.metadata) : null
            }));

            logger.info('Activity logs exported', { count: exportedLogs.length, startDate, endDate });

            return exportedLogs;
        } catch (error) {
            logger.error('Export activity logs error:', error);
            throw error;
        }
    }
}

module.exports = ActivityLog;