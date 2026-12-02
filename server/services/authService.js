// server/services/authService.js - Authentication Service

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const { v4: uuidv4 } = require('uuid');

/**
 * Authentication Service
 * Handles authentication logic, token management, and password operations
 */
class AuthService {
    /**
     * Register a new user
     * @param {object} userData - User registration data
     * @returns {object} - Newly created user
     */
    static async registerUser(userData) {
        try {
            const { username, email, password, full_name } = userData;

            // Check if user already exists
            const existingUser = await User.findByUsername(username);
            if (existingUser) {
                throw new Error('Username already exists');
            }

            const existingEmail = await User.findByEmail(email);
            if (existingEmail) {
                throw new Error('Email already exists');
            }

            // Hash password
            const hashedPassword = await bcrypt.hash(password, 10);

            // Create user
            const user = await User.create({
                username,
                email,
                password_hash: hashedPassword,
                full_name,
                role: 'Viewer', // Default role
                status: 'active',
                email_verified: false,
                last_login: null
            });

            // Log registration
            await ActivityLog.create({
                user_id: user.id,
                action: 'register',
                entity_type: 'User',
                entity_id: user.id,
                description: `User ${username} registered`,
                status: 'success'
            });

            logger.info('User registered', { userId: user.id, username });

            return {
                id: user.id,
                username: user.username,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                created_at: user.created_at
            };
        } catch (error) {
            logger.error('User registration error:', error);
            throw error;
        }
    }

    /**
     * Authenticate user with credentials
     * @param {string} username - Username or email
     * @param {string} password - Password
     * @param {object} metadata - Request metadata (ip, user_agent)
     * @returns {object} - User object and tokens
     */
    static async authenticateUser(username, password, metadata = {}) {
        try {
            // Find user by username or email
            let user = await User.findByUsername(username);
            if (!user) {
                user = await User.findByEmail(username);
            }

            if (!user) {
                // Log failed attempt
                await ActivityLog.create({
                    user_id: null,
                    action: 'login',
                    entity_type: 'User',
                    description: `Login failed - user not found: ${username}`,
                    ip_address: metadata.ip_address || null,
                    user_agent: metadata.user_agent || null,
                    status: 'failed'
                });

                throw new Error('Invalid username or password');
            }

            // Check user status
            if (user.status !== 'active') {
                await ActivityLog.create({
                    user_id: user.id,
                    action: 'login',
                    entity_type: 'User',
                    entity_id: user.id,
                    description: `Login failed - account ${user.status}`,
                    ip_address: metadata.ip_address || null,
                    status: 'failed'
                });

                throw new Error(`Account is ${user.status}`);
            }

            // Verify password
            const passwordMatch = await bcrypt.compare(password, user.password_hash);
            if (!passwordMatch) {
                // Log failed attempt
                await ActivityLog.create({
                    user_id: user.id,
                    action: 'login',
                    entity_type: 'User',
                    entity_id: user.id,
                    description: 'Login failed - incorrect password',
                    ip_address: metadata.ip_address || null,
                    user_agent: metadata.user_agent || null,
                    status: 'failed'
                });

                throw new Error('Invalid username or password');
            }

            // Update last login
            await User.updateLastLogin(user.id);

            // Log successful login
            await ActivityLog.create({
                user_id: user.id,
                action: 'login',
                entity_type: 'User',
                entity_id: user.id,
                description: `User ${user.username} logged in`,
                ip_address: metadata.ip_address || null,
                user_agent: metadata.user_agent || null,
                status: 'success',
                metadata: { method: 'credentials' }
            });

            logger.info('User authenticated', { userId: user.id, username: user.username });

            // Generate tokens
            const tokens = this.generateTokens(user);

            return {
                user: {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    full_name: user.full_name,
                    role: user.role,
                    status: user.status
                },
                tokens
            };
        } catch (error) {
            logger.error('User authentication error:', error);
            throw error;
        }
    }

    /**
     * Generate JWT tokens (access and refresh)
     * @param {object} user - User object
     * @returns {object} - Access and refresh tokens
     */
    static generateTokens(user) {
        try {
            const accessToken = jwt.sign(
                {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    role: user.role,
                    type: 'access'
                },
                process.env.JWT_SECRET || 'your-secret-key',
                {
                    expiresIn: constants.JWT.ACCESS_TOKEN_EXPIRY || '24h',
                    issuer: 'flood-management-system',
                    audience: 'flood-management-app'
                }
            );

            const refreshToken = jwt.sign(
                {
                    id: user.id,
                    type: 'refresh',
                    tokenId: uuidv4()
                },
                process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key',
                {
                    expiresIn: constants.JWT.REFRESH_TOKEN_EXPIRY || '7d',
                    issuer: 'flood-management-system'
                }
            );

            logger.info('Tokens generated', { userId: user.id });

            return {
                accessToken,
                refreshToken,
                expiresIn: 24 * 60 * 60 // 24 hours in seconds
            };
        } catch (error) {
            logger.error('Token generation error:', error);
            throw error;
        }
    }

    /**
     * Verify JWT token
     * @param {string} token - JWT token
     * @param {string} tokenType - 'access' or 'refresh'
     * @returns {object} - Decoded token
     */
    static verifyToken(token, tokenType = 'access') {
        try {
            const secret = tokenType === 'access' 
                ? process.env.JWT_SECRET || 'your-secret-key'
                : process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key';

            const decoded = jwt.verify(token, secret, {
                issuer: 'flood-management-system'
            });

            logger.debug(`${tokenType} token verified`, { userId: decoded.id });

            return decoded;
        } catch (error) {
            logger.warn(`${tokenType} token verification failed:`, error.message);
            
            if (error.name === 'TokenExpiredError') {
                throw new Error('Token has expired');
            } else if (error.name === 'JsonWebTokenError') {
                throw new Error('Invalid token');
            }
            
            throw error;
        }
    }

    /**
     * Refresh access token
     * @param {string} refreshToken - Refresh token
     * @returns {object} - New access token
     */
    static refreshAccessToken(refreshToken) {
        try {
            // Verify refresh token
            const decoded = this.verifyToken(refreshToken, 'refresh');

            // Get user
            const user = User.getById(decoded.id);
            if (!user) {
                throw new Error('User not found');
            }

            // Generate new access token
            const accessToken = jwt.sign(
                {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    role: user.role,
                    type: 'access'
                },
                process.env.JWT_SECRET || 'your-secret-key',
                {
                    expiresIn: constants.JWT.ACCESS_TOKEN_EXPIRY || '24h',
                    issuer: 'flood-management-system'
                }
            );

            logger.info('Access token refreshed', { userId: decoded.id });

            return {
                accessToken,
                expiresIn: 24 * 60 * 60
            };
        } catch (error) {
            logger.error('Token refresh error:', error);
            throw error;
        }
    }

    /**
     * Change user password
     * @param {number} userId - User ID
     * @param {string} oldPassword - Current password
     * @param {string} newPassword - New password
     * @returns {boolean} - Success status
     */
    static async changePassword(userId, oldPassword, newPassword) {
        try {
            // Get user
            const user = await User.getById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            // Verify old password
            const passwordMatch = await bcrypt.compare(oldPassword, user.password_hash);
            if (!passwordMatch) {
                // Log failed attempt
                await ActivityLog.create({
                    user_id: userId,
                    action: 'password_change',
                    entity_type: 'User',
                    entity_id: userId,
                    description: 'Password change failed - incorrect old password',
                    status: 'failed'
                });

                throw new Error('Current password is incorrect');
            }

            // Hash new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update password
            await User.changePassword(userId, hashedPassword);

            // Log successful password change
            await ActivityLog.create({
                user_id: userId,
                action: 'password_change',
                entity_type: 'User',
                entity_id: userId,
                description: 'Password changed successfully',
                status: 'success'
            });

            logger.info('Password changed', { userId });

            return true;
        } catch (error) {
            logger.error('Password change error:', error);
            throw error;
        }
    }

    /**
     * Generate password reset token
     * @param {string} email - User email
     * @returns {object} - Reset token and expiry
     */
    static async generatePasswordResetToken(email) {
        try {
            // Find user by email
            const user = await User.findByEmail(email);
            if (!user) {
                // Don't reveal if email exists
                logger.warn('Password reset requested for non-existent email', { email });
                return null;
            }

            // Generate reset token
            const resetToken = jwt.sign(
                {
                    id: user.id,
                    type: 'password_reset',
                    tokenId: uuidv4()
                },
                process.env.JWT_SECRET || 'your-secret-key',
                {
                    expiresIn: '1h', // Reset tokens expire in 1 hour
                    issuer: 'flood-management-system'
                }
            );

            logger.info('Password reset token generated', { userId: user.id });

            return {
                token: resetToken,
                expiresIn: 3600 // 1 hour in seconds
            };
        } catch (error) {
            logger.error('Password reset token generation error:', error);
            throw error;
        }
    }

    /**
     * Reset password with reset token
     * @param {string} resetToken - Password reset token
     * @param {string} newPassword - New password
     * @returns {boolean} - Success status
     */
    static async resetPassword(resetToken, newPassword) {
        try {
            // Verify reset token
            const decoded = this.verifyToken(resetToken, 'access');
            
            if (decoded.type !== 'password_reset') {
                throw new Error('Invalid reset token');
            }

            // Get user
            const user = await User.getById(decoded.id);
            if (!user) {
                throw new Error('User not found');
            }

            // Hash new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update password
            await User.changePassword(user.id, hashedPassword);

            // Log password reset
            await ActivityLog.create({
                user_id: user.id,
                action: 'password_reset',
                entity_type: 'User',
                entity_id: user.id,
                description: 'Password reset completed',
                status: 'success'
            });

            logger.info('Password reset completed', { userId: user.id });

            return true;
        } catch (error) {
            logger.error('Password reset error:', error);
            throw error;
        }
    }

    /**
     * Validate password strength
     * @param {string} password - Password to validate
     * @returns {object} - Validation result
     */
    static validatePasswordStrength(password) {
        try {
            const result = {
                isValid: true,
                strength: 0,
                feedback: []
            };

            // Length check
            if (password.length < 8) {
                result.isValid = false;
                result.feedback.push('Password must be at least 8 characters long');
            } else {
                result.strength += 25;
            }

            // Uppercase check
            if (!/[A-Z]/.test(password)) {
                result.feedback.push('Password should contain uppercase letters');
            } else {
                result.strength += 25;
            }

            // Lowercase check
            if (!/[a-z]/.test(password)) {
                result.feedback.push('Password should contain lowercase letters');
            } else {
                result.strength += 25;
            }

            // Number check
            if (!/\d/.test(password)) {
                result.feedback.push('Password should contain numbers');
            } else {
                result.strength += 15;
            }

            // Special character check
            if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
                result.feedback.push('Password should contain special characters');
            } else {
                result.strength += 10;
            }

            // Cap strength at 100
            result.strength = Math.min(result.strength, 100);

            logger.debug('Password strength validated', { strength: result.strength });

            return result;
        } catch (error) {
            logger.error('Password strength validation error:', error);
            throw error;
        }
    }

    /**
     * Logout user
     * @param {number} userId - User ID
     * @param {object} metadata - Request metadata
     * @returns {boolean} - Success status
     */
    static async logoutUser(userId, metadata = {}) {
        try {
            // Get user
            const user = await User.getById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            // Log logout
            await ActivityLog.create({
                user_id: userId,
                action: 'logout',
                entity_type: 'User',
                entity_id: userId,
                description: `User ${user.username} logged out`,
                ip_address: metadata.ip_address || null,
                user_agent: metadata.user_agent || null,
                status: 'success'
            });

            logger.info('User logged out', { userId });

            return true;
        } catch (error) {
            logger.error('User logout error:', error);
            throw error;
        }
    }

    /**
     * Get user authentication status
     * @param {number} userId - User ID
     * @returns {object} - User status and info
     */
    static async getUserAuthStatus(userId) {
        try {
            const user = await User.getById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            return {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                status: user.status,
                last_login: user.last_login,
                email_verified: user.email_verified,
                created_at: user.created_at
            };
        } catch (error) {
            logger.error('Get user auth status error:', error);
            throw error;
        }
    }

    /**
     * Compare passwords
     * @param {string} plainPassword - Plain text password
     * @param {string} hashedPassword - Hashed password
     * @returns {boolean} - Match status
     */
    static async comparePasswords(plainPassword, hashedPassword) {
        try {
            return await bcrypt.compare(plainPassword, hashedPassword);
        } catch (error) {
            logger.error('Password comparison error:', error);
            return false;
        }
    }

    /**
     * Hash password
     * @param {string} password - Plain text password
     * @returns {string} - Hashed password
     */
    static async hashPassword(password) {
        try {
            return await bcrypt.hash(password, 10);
        } catch (error) {
            logger.error('Password hashing error:', error);
            throw error;
        }
    }

    /**
     * Validate email format
     * @param {string} email - Email to validate
     * @returns {boolean} - Validity status
     */
    static validateEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    /**
     * Validate username format
     * @param {string} username - Username to validate
     * @returns {boolean} - Validity status
     */
    static validateUsername(username) {
        const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
        return usernameRegex.test(username);
    }

    /**
     * Check if account is locked (too many failed attempts)
     * @param {number} userId - User ID
     * @param {number} maxAttempts - Max failed attempts allowed
     * @param {number} timeLimitMinutes - Time window for attempts
     * @returns {boolean} - Lock status
     */
    static async isAccountLocked(userId, maxAttempts = 5, timeLimitMinutes = 15) {
        try {
            // Get failed login attempts in time window
            const failedAttempts = await ActivityLog.getByUser(userId, 100, 0);
            
            const recentFailures = failedAttempts.filter(log => {
                const logTime = new Date(log.created_at);
                const timeDiff = (new Date() - logTime) / (1000 * 60); // Convert to minutes
                return log.action === 'login' && log.status === 'failed' && timeDiff < timeLimitMinutes;
            });

            const isLocked = recentFailures.length >= maxAttempts;

            if (isLocked) {
                logger.warn('Account locked due to too many failed attempts', { userId });
            }

            return isLocked;
        } catch (error) {
            logger.error('Check account lock error:', error);
            return false;
        }
    }
}

module.exports = AuthService;