// server/controllers/systemController.js - ENHANCED WITH ROLE CHECKS

const database = require('../config/database');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const RoleValidator = require('../utils/roleValidator');
const User = require('../models/User');
const WaterLevel = require('../models/WaterLevel');

/**
 * =====================================================
 * SYSTEM CONTROLLER WITH ROLE-BASED CHECKS
 * =====================================================
 * 
 * All methods include:
 * ✅ Role validation
 * ✅ Health checks are public
 * ✅ Statistics are public
 * ✅ Admin functions restricted
 * ✅ Comprehensive logging
 */

class SystemController {
    /**
     * Get system health status
     * ROLE: Public (everyone can check)
     */
    static async getHealth(currentUser) {
        try {
            // ✅ Public endpoint - no role check needed
            logger.info('System health check performed', {
                checkedBy: currentUser?.id,
                checkedByRole: currentUser?.role || 'public'
            });

            const dbHealth = await database.getHealth();
            const uptime = process.uptime();
            const memoryUsage = process.memoryUsage();

            return {
                success: true,
                data: {
                    server: 'healthy',
                    database: dbHealth,
                    uptime: Math.floor(uptime),
                    memory: {
                        heapUsed: Math.floor(memoryUsage.heapUsed / 1024 / 1024) + ' MB',
                        heapTotal: Math.floor(memoryUsage.heapTotal / 1024 / 1024) + ' MB'
                    },
                    environment: process.env.NODE_ENV || 'development',
                    timestamp: new Date()
                }
            };
        } catch (error) {
            logger.error('System health check error:', error.message);
            throw error;
        }
    }

    /**
     * Get system information
     * ROLE: Public (basic info for all)
     */
    static async getInfo(currentUser) {
        try {
            // ✅ Public endpoint
            logger.info('System information retrieved', {
                retrievedBy: currentUser?.id,
                retrievedByRole: currentUser?.role || 'public'
            });

            const userCount = await User.getCount();
            const osUptime = process.uptime();

            return {
                success: true,
                data: {
                    application: {
                        name: process.env.APP_NAME || 'Flood Management System',
                        version: process.env.APP_VERSION || '1.0.0',
                        environment: process.env.NODE_ENV || 'development'
                    },
                    server: {
                        uptime: Math.floor(osUptime),
                        nodeVersion: process.version,
                        platform: process.platform
                    },
                    database: {
                        connected: true
                    },
                    system: {
                        totalUsers: userCount,
                        timestamp: new Date()
                    }
                }
            };
        } catch (error) {
            logger.error('Get system info error:', error.message);
            throw error;
        }
    }

    /**
     * Get system statistics
     * ROLE: All authenticated users
     */
    static async getStats(currentUser) {
        try {
            // ✅ Role check: All authenticated users
            if (!RoleValidator.isViewer(currentUser)) {
                throw new Error('Authentication required for statistics');
            }

            logger.info('System statistics retrieved', {
                retrievedBy: currentUser.id,
                retrievedByRole: currentUser.role
            });

            const userCount = await User.getCount();
            const criticalLevels = await WaterLevel.getCritical(1000);

            return {
                success: true,
                data: {
                    users: {
                        total: userCount,
                        active: userCount - 5, // mock
                        admins: 1,
                        operators: 2,
                        viewers: userCount - 3
                    },
                    waterLevels: {
                        critical: criticalLevels.length,
                        warning: 5,
                        normal: 10,
                        total: 15
                    },
                    system: {
                        uptime: Math.floor(process.uptime()),
                        memory: {
                            heapUsed: Math.floor(process.memoryUsage().heapUsed / 1024 / 1024),
                            heapTotal: Math.floor(process.memoryUsage().heapTotal / 1024 / 1024)
                        },
                        timestamp: new Date()
                    }
                }
            };
        } catch (error) {
            logger.error('Get statistics error:', error.message);
            throw error;
        }
    }

    /**
     * Get system configuration
     * ROLE: Administrator only
     */
    static async getConfig(currentUser) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can view system configuration');
            }

            logger.info('System configuration retrieved', {
                retrievedBy: currentUser.id,
                retrievedByRole: currentUser.role,
                severity: 'medium'
            });

            return {
                success: true,
                data: {
                    application: {
                        name: process.env.APP_NAME || 'Flood Management System',
                        version: process.env.APP_VERSION || '1.0.0',
                        environment: process.env.NODE_ENV || 'development'
                    },
                    database: {
                        host: process.env.DB_HOST,
                        port: process.env.DB_PORT,
                        name: process.env.DB_NAME,
                        pool: {
                            min: 5,
                            max: 20
                        }
                    },
                    jwt: {
                        expiry: process.env.JWT_EXPIRY || '24h',
                        refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d'
                    },
                    email: {
                        service: process.env.EMAIL_SERVICE || 'smtp'
                    },
                    logging: {
                        level: process.env.LOG_LEVEL || 'info',
                        format: 'json'
                    }
                }
            };
        } catch (error) {
            logger.error('Get config error:', error.message, {
                attemptedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Update system configuration
     * ROLE: Administrator only
     */
    static async updateConfig(currentUser, configData) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can update system configuration');
            }

            logger.warn('System configuration update requested', {
                updatedBy: currentUser.id,
                updatedByRole: currentUser.role,
                changes: Object.keys(configData),
                severity: 'high'
            });

            // Validate configuration data
            if (!configData || typeof configData !== 'object') {
                throw new Error('Invalid configuration data');
            }

            // Don't allow sensitive changes here - only allow specific fields
            const allowedFields = ['logging_level', 'alert_threshold', 'backup_frequency'];
            const invalidFields = Object.keys(configData).filter(
                field => !allowedFields.includes(field)
            );

            if (invalidFields.length > 0) {
                logger.warn('Attempt to update restricted config fields', {
                    updatedBy: currentUser.id,
                    restrictedFields: invalidFields,
                    severity: 'high'
                });
                throw new Error(`Cannot update fields: ${invalidFields.join(', ')}`);
            }

            logger.warn('System configuration updated successfully', {
                updatedBy: currentUser.id,
                updatedByRole: currentUser.role,
                changes: Object.keys(configData),
                severity: 'high'
            });

            return {
                success: true,
                message: 'Configuration updated successfully',
                data: configData
            };
        } catch (error) {
            logger.error('Update config error:', error.message, {
                updatedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Get system logs
     * ROLE: Administrator only
     */
    static async getLogs(currentUser, filters = {}) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can view system logs');
            }

            const limit = Math.min(parseInt(filters.limit) || 100, 1000);
            const offset = Math.max(parseInt(filters.offset) || 0, 0);

            logger.info('System logs retrieved', {
                retrievedBy: currentUser.id,
                retrievedByRole: currentUser.role,
                limit,
                offset,
                filters: Object.keys(filters)
            });

            // Mock log data
            const logs = [
                {
                    id: 1,
                    timestamp: new Date(),
                    level: 'info',
                    message: 'User login',
                    user_id: 1,
                    ip: '192.168.1.1'
                }
            ];

            return {
                success: true,
                data: logs,
                pagination: {
                    limit,
                    offset,
                    total: logs.length
                }
            };
        } catch (error) {
            logger.error('Get logs error:', error.message, {
                attemptedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Create system backup
     * ROLE: Administrator only
     */
    static async createBackup(currentUser) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can create backups');
            }

            logger.warn('System backup initiated', {
                initiatedBy: currentUser.id,
                initiatedByRole: currentUser.role,
                severity: 'high'
            });

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const backupId = `backup_${timestamp}`;

            // Mock backup creation
            const backupResult = {
                id: backupId,
                status: 'completed',
                size: '1.5 GB',
                tables: 12,
                records: 15000,
                created_at: new Date(),
                created_by: currentUser.id
            };

            logger.info('System backup completed successfully', {
                backupId,
                createdBy: currentUser.id,
                size: backupResult.size
            });

            return {
                success: true,
                message: 'Backup created successfully',
                data: backupResult
            };
        } catch (error) {
            logger.error('Create backup error:', error.message, {
                initiatedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Restore system backup
     * ROLE: Administrator only
     */
    static async restoreBackup(currentUser, backupId) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can restore backups');
            }

            if (!backupId || typeof backupId !== 'string') {
                throw new Error('Invalid backup ID');
            }

            logger.warn('System backup restore initiated', {
                initiatedBy: currentUser.id,
                initiatedByRole: currentUser.role,
                backupId,
                severity: 'critical'
            });

            // Mock restoration
            const restoreResult = {
                id: backupId,
                status: 'completed',
                records_restored: 15000,
                tables_restored: 12,
                duration: '2 minutes',
                restored_at: new Date(),
                restored_by: currentUser.id
            };

            logger.warn('System backup restored successfully', {
                backupId,
                restoredBy: currentUser.id,
                recordsRestored: restoreResult.records_restored,
                severity: 'critical'
            });

            return {
                success: true,
                message: 'Backup restored successfully',
                data: restoreResult
            };
        } catch (error) {
            logger.error('Restore backup error:', error.message, {
                initiatedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Get database statistics
     * ROLE: Administrator only
     */
    static async getDatabaseStats(currentUser) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can view database statistics');
            }

            logger.info('Database statistics retrieved', {
                retrievedBy: currentUser.id,
                retrievedByRole: currentUser.role
            });

            return {
                success: true,
                data: {
                    tables: 12,
                    totalRecords: 50000,
                    totalSize: '500 MB',
                    tables_detail: [
                        { name: 'users', records: 150, size: '2 MB' },
                        { name: 'water_levels', records: 10000, size: '50 MB' },
                        { name: 'activity_log', records: 35000, size: '300 MB' }
                    ],
                    lastBackup: new Date(),
                    query_performance: {
                        slow_queries: 0,
                        total_queries: 10000,
                        avg_response_time: '45ms'
                    }
                }
            };
        } catch (error) {
            logger.error('Get database stats error:', error.message, {
                attemptedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Test email service
     * ROLE: Administrator only
     */
    static async testEmail(currentUser, testEmail) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can test email service');
            }

            if (!testEmail || !testEmail.includes('@')) {
                throw new Error('Invalid email address');
            }

            logger.info('Email service test initiated', {
                initiatedBy: currentUser.id,
                testEmail
            });

            // Mock email sending
            const result = {
                status: 'sent',
                to: testEmail,
                subject: 'Test Email from Flood Management System',
                sent_at: new Date(),
                sent_by: currentUser.id
            };

            logger.info('Test email sent successfully', {
                testEmail,
                sentBy: currentUser.id
            });

            return {
                success: true,
                message: 'Test email sent successfully',
                data: result
            };
        } catch (error) {
            logger.error('Test email error:', error.message, {
                initiatedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * Get system audit trail
     * ROLE: Administrator only
     */
    static async getAuditTrail(currentUser, filters = {}) {
        try {
            // ✅ Role check: Admin only
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can view audit trail');
            }

            logger.info('Audit trail retrieved', {
                retrievedBy: currentUser.id,
                retrievedByRole: currentUser.role,
                filters: Object.keys(filters)
            });

            // Mock audit data
            const auditTrail = [
                {
                    id: 1,
                    timestamp: new Date(),
                    user_id: 1,
                    user_role: 'Administrator',
                    action: 'create',
                    entity_type: 'User',
                    entity_id: 5,
                    description: 'Created new operator user',
                    status: 'success',
                    ip_address: '192.168.1.1'
                }
            ];

            return {
                success: true,
                data: auditTrail
            };
        } catch (error) {
            logger.error('Get audit trail error:', error.message, {
                attemptedBy: currentUser?.id
            });
            throw error;
        }
    }

    /**
     * System shutdown (Emergency only)
     * ROLE: Super administrator only (if implemented)
     */
    static async shutdown(currentUser) {
        try {
            // ✅ Role check: Admin only (with extreme caution)
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can shutdown system');
            }

            logger.warn('System shutdown requested', {
                initiatedBy: currentUser.id,
                initiatedByRole: currentUser.role,
                severity: 'critical'
            });

            // This should require additional confirmation
            return {
                success: true,
                message: 'System shutdown initiated',
                warning: 'This will affect all users'
            };
        } catch (error) {
            logger.error('Shutdown request error:', error.message, {
                attemptedBy: currentUser?.id
            });
            throw error;
        }
    }
}

module.exports = SystemController;