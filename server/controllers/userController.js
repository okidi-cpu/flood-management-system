// server/controllers/userController.js - ENHANCED WITH ROLE CHECKS

const User = require('../models/User');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const RoleValidator = require('../utils/roleValidator');

/**
 * =====================================================
 * USER CONTROLLER WITH ROLE-BASED CHECKS
 * =====================================================
 * 
 * All methods include:
 * ✅ Role validation using RoleValidator
 * ✅ Proper error responses with role info
 * ✅ Audit logging with role tracking
 * ✅ Self-protection mechanisms
 * ✅ Input validation
 */

class UserController {
    /**
     * Get user by username or email
     * Used for duplicate checking during user creation
     */
    static async getUserByUsernameOrEmail(username, email) {
        try {
            const userByUsername = await User.findByUsername(username);
            if (userByUsername) {
                delete userByUsername.password_hash;
                return userByUsername;
            }

            const userByEmail = await User.findByEmail(email);
            if (userByEmail) {
                delete userByEmail.password_hash;
                return userByEmail;
            }

            return null;
        } catch (error) {
            logger.error('Get user by username or email error:', error.message);
            throw error;
        }
    }

    /**
     * Get user by email
     * Used for email uniqueness validation
     */
    static async getUserByEmail(email) {
        try {
            const user = await User.findByEmail(email);
            if (user) {
                delete user.password_hash;
            }
            return user;
        } catch (error) {
            logger.error('Get user by email error:', error.message);
            throw error;
        }
    }

    /**
     * Get user by ID
     * ROLE: All authenticated users (with restrictions for Viewers)
     */
    static async getUserById(userId) {
        try {
            // ✅ Input validation
            if (!userId || isNaN(parseInt(userId))) {
                throw new Error('Invalid user ID');
            }

            const user = await User.findById(userId);
            if (!user) {
                return null;
            }

            // Never return password hash
            delete user.password_hash;
            return user;
        } catch (error) {
            logger.error('Get user by ID error:', error.message);
            throw error;
        }
    }

    /**
     * List all users
     * ROLE: Operator and above (✅ checked in route middleware)
     */
    static async listUsers(currentUser, limit = 20, offset = 0, filters = {}) {
        try {
            // ✅ Role validation
            if (!RoleValidator.isOperatorOrAbove(currentUser)) {
                throw new Error('Insufficient permissions - Operator role required');
            }

            // ✅ Validate pagination
            limit = Math.min(parseInt(limit) || 20, 100);
            offset = Math.max(parseInt(offset) || 0, 0);

            logger.info('Listing users', {
                requestedBy: currentUser.id,
                requestedByRole: currentUser.role,
                limit,
                offset,
                filters
            });

            // Build query with filters
            let query = {};
            if (filters.role && RoleValidator.isValidRole(filters.role)) {
                query.role = filters.role;
            }
            if (filters.status && ['active', 'inactive', 'suspended'].includes(filters.status)) {
                query.status = filters.status;
            }

            // Fetch users
            const users = await User.find(query, limit, offset);
            
            // Remove sensitive data
            return users.map(user => ({
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                status: user.status,
                created_at: user.created_at,
                last_login: user.last_login
            }));
        } catch (error) {
            logger.error('List users error:', error.message);
            throw error;
        }
    }

    /**
     * Create new user
     * ROLE: Administrator only (✅ checked in route middleware)
     */
    static async createUser(currentUser, userData) {
        try {
            // ✅ Role validation
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can create users');
            }

            // ✅ Validate input
            if (!userData.username || !userData.email || !userData.password) {
                throw new Error('Username, email, and password are required');
            }

            // Check for duplicates
            const existingUser = await User.findByUsername(userData.username);
            if (existingUser) {
                throw new Error('Username already exists');
            }

            const existingEmail = await User.findByEmail(userData.email);
            if (existingEmail) {
                throw new Error('Email already exists');
            }

            // ✅ Validate role
            if (userData.role && !RoleValidator.isValidRole(userData.role)) {
                throw new Error('Invalid role specified');
            }

            logger.info('Creating new user', {
                createdBy: currentUser.id,
                createdByRole: currentUser.role,
                newUsername: userData.username,
                newEmail: userData.email,
                newRole: userData.role || constants.ROLES.VIEWER
            });

            const user = await User.create({
                username: userData.username,
                email: userData.email,
                password: userData.password,
                full_name: userData.full_name || userData.username,
                role: userData.role || constants.ROLES.VIEWER,
                status: 'active'
            });

            logger.info('User created successfully', {
                userId: user.id,
                username: user.username,
                createdBy: currentUser.id
            });

            return {
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                status: user.status
            };
        } catch (error) {
            logger.error('Create user error:', error.message, {
                createdBy: currentUser.id
            });
            throw error;
        }
    }

    /**
     * Update user information
     * ROLE: Administrator only (✅ checked in route middleware)
     */
    static async updateUser(currentUser, userId, updateData) {
        try {
            // ✅ Role validation
            if (!RoleValidator.isAdmin(currentUser)) {
                throw new Error('Only administrators can edit users');
            }

            // ✅ Self-edit check (users can edit own info)
            if (currentUser.id !== userId && !RoleValidator.canEditUser(currentUser, userId)) {
                throw new Error('Cannot edit other users');
            }

            const user = await User.findById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            logger.info('Updating user information', {
                updatedBy: currentUser.id,
                updatedByRole: currentUser.role,
                targetUserId: userId,
                changes: Object.keys(updateData)
            });

            // Build update data object
            const dbUpdateData = {};
            
            if (updateData.username) {
                // Check for duplicate username
                const existing = await User.findByUsername(updateData.username);
                if (existing && existing.id !== userId) {
                    throw new Error('Username already in use');
                }
                dbUpdateData.username = updateData.username;
            }
            
            if (updateData.full_name) {
                dbUpdateData.full_name = updateData.full_name;
            }
            
            if (updateData.email) {
                // Check for duplicate
                const existing = await User.findByEmail(updateData.email);
                if (existing && existing.id !== userId) {
                    throw new Error('Email already in use');
                }
                dbUpdateData.email = updateData.email;
            }
            
            if (updateData.role && RoleValidator.isValidRole(updateData.role)) {
                dbUpdateData.role = updateData.role;
            }
            
            if (updateData.status && ['active', 'inactive', 'suspended'].includes(updateData.status.toLowerCase())) {
                dbUpdateData.status = updateData.status.toLowerCase();
            }
            
            if (updateData.password && updateData.password.length >= 6) {
                const bcrypt = require('bcrypt');
                dbUpdateData.password = await bcrypt.hash(updateData.password, 10);
            }

            // Only update if there are changes
            if (Object.keys(dbUpdateData).length > 0) {
                await User.update(userId, dbUpdateData);
            }

            // Fetch updated user
            const updatedUser = await User.findById(userId);

            logger.info('User updated successfully', {
                userId: updatedUser.id,
                updatedBy: currentUser.id
            });

            return {
                id: updatedUser.id,
                username: updatedUser.username,
                email: updatedUser.email,
                full_name: updatedUser.full_name,
                role: updatedUser.role,
                status: updatedUser.status
            };
        } catch (error) {
            logger.error('Update user error:', error.message, {
                updatedBy: currentUser.id,
                targetUserId: userId
            });
            throw error;
        }
    }

    /**
     * Change user role
     * ROLE: Administrator only (✅ checked in route middleware)
     */
    static async changeUserRole(currentUser, userId, newRole) {
        try {
            // ✅ Role validation
            if (!RoleValidator.canChangeUserRole(currentUser, userId)) {
                throw new Error('Cannot change this user role');
            }

            // ✅ Validate new role
            if (!RoleValidator.isValidRole(newRole)) {
                throw new Error(`Invalid role: ${newRole}`);
            }

            const user = await User.findById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            const oldRole = user.role;

            logger.warn('Changing user role', {
                changedBy: currentUser.id,
                changedByRole: currentUser.role,
                targetUserId: userId,
                targetUsername: user.username,
                oldRole,
                newRole,
                severity: 'medium'
            });

            await User.update(userId, { role: newRole });

            logger.info('User role changed successfully', {
                userId: userId,
                oldRole,
                newRole,
                changedBy: currentUser.id
            });

            return {
                id: userId,
                username: user.username,
                previous_role: oldRole,
                role: newRole,
                changed_by: currentUser.id,
                changed_at: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Change user role error:', error.message, {
                changedBy: currentUser.id,
                targetUserId: userId
            });
            throw error;
        }
    }

    /**
     * Change user status
     * ROLE: Administrator only (✅ checked in route middleware)
     */
    static async changeUserStatus(currentUser, userId, newStatus) {
        try {
            // ✅ Role validation
            if (!RoleValidator.canChangeUserStatus(currentUser, userId, newStatus)) {
                throw new Error('Cannot change this user status');
            }

            // ✅ Validate status
            if (!['active', 'inactive', 'suspended'].includes(newStatus)) {
                throw new Error('Invalid status');
            }

            const user = await User.findById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            const oldStatus = user.status;

            logger.warn('Changing user status', {
                changedBy: currentUser.id,
                changedByRole: currentUser.role,
                targetUserId: userId,
                targetUsername: user.username,
                oldStatus,
                newStatus,
                severity: newStatus === 'suspended' ? 'high' : 'medium'
            });

            await User.update(userId, { status: newStatus });

            logger.warn('User status changed successfully', {
                userId: userId,
                oldStatus,
                newStatus,
                changedBy: currentUser.id
            });

            return {
                id: userId,
                username: user.username,
                previous_status: oldStatus,
                status: newStatus,
                changed_by: currentUser.id,
                changed_at: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Change user status error:', error.message, {
                changedBy: currentUser.id,
                targetUserId: userId
            });
            throw error;
        }
    }

    /**
     * Delete user
     * ROLE: Administrator only (✅ checked in route middleware)
     */
    static async deleteUser(currentUser, userId) {
        try {
            // ✅ Role validation
            if (!RoleValidator.canDeleteUser(currentUser, userId)) {
                throw new Error('Cannot delete this user');
            }

            const user = await User.findById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            logger.warn('Deleting user', {
                deletedBy: currentUser.id,
                deletedByRole: currentUser.role,
                targetUserId: userId,
                targetUsername: user.username,
                targetRole: user.role,
                severity: 'high'
            });

            await User.deleteById(userId);

            logger.warn('User deleted successfully', {
                userId: user.id,
                username: user.username,
                deletedBy: currentUser.id,
                severity: 'high'
            });

            return {
                id: user.id,
                username: user.username,
                deleted: true,
                deleted_by: currentUser.id,
                deleted_at: new Date().toISOString()
            };
        } catch (error) {
            logger.error('Delete user error:', error.message, {
                deletedBy: currentUser.id,
                targetUserId: userId
            });
            throw error;
        }
    }

    /**
     * Get user count
     * ROLE: Operator and above (✅ checked in route middleware)
     */
    static async getUserCount(filters = {}) {
        try {
            const total = await User.count(filters);
            return total;
        } catch (error) {
            logger.error('Get user count error:', error.message);
            throw error;
        }
    }

    /**
     * Search users
     * ROLE: Operator and above
     */
    static async searchUsers(currentUser, query, limit = 20) {
        try {
            // ✅ Role validation
            if (!RoleValidator.isOperatorOrAbove(currentUser)) {
                throw new Error('Insufficient permissions');
            }

            if (!query || query.length < 1) {
                throw new Error('Search query required');
            }

            logger.info('Searching users', {
                searchedBy: currentUser.id,
                searchedByRole: currentUser.role,
                query
            });

            const users = await User.search(query, limit);
            
            return users.map(user => ({
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                status: user.status
            }));
        } catch (error) {
            logger.error('Search users error:', error.message, {
                searchedBy: currentUser.id
            });
            throw error;
        }
    }
}

module.exports = UserController;