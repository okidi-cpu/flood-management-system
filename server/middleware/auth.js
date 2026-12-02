// server/middleware/auth.js - Authentication Middleware

const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const constants = require('../config/constants');

/**
 * Authenticate JWT token
 */
function authenticateToken(req, res, next) {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            logger.warn('Missing authentication token', { path: req.path });
            return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                success: false,
                message: constants.ERRORS.UNAUTHORIZED
            });
        }

        jwt.verify(token, process.env.JWT_SECRET || 'dev-secret', (error, user) => {
            if (error) {
                logger.warn('Token verification failed:', { error: error.message });
                return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                    success: false,
                    message: error.name === 'TokenExpiredError' 
                        ? constants.ERRORS.TOKEN_EXPIRED 
                        : constants.ERRORS.TOKEN_INVALID
                });
            }

            req.user = user;
            next();
        });
    } catch (error) {
        logger.error('Authentication error:', error);
        return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
            success: false,
            message: constants.ERRORS.SERVER_ERROR
        });
    }
}

/**
 * Authorize based on role
 */
function authorizeRole(...allowedRoles) {
    return (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                    success: false,
                    message: constants.ERRORS.UNAUTHORIZED
                });
            }

            if (!allowedRoles.includes(req.user.role)) {
                logger.warn('Unauthorized access attempt', {
                    userId: req.user.id,
                    userRole: req.user.role,
                    allowedRoles,
                    path: req.path
                });

                return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
                    success: false,
                    message: constants.ERRORS.FORBIDDEN
                });
            }

            next();
        } catch (error) {
            logger.error('Authorization error:', error);
            return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                success: false,
                message: constants.ERRORS.SERVER_ERROR
            });
        }
    };
}

/**
 * Admin-only middleware
 */
function isAdmin(req, res, next) {
    return authorizeRole(constants.ROLES.ADMIN)(req, res, next);
}

/**
 * Admin or Operator middleware
 */
function isOperator(req, res, next) {
    return authorizeRole(constants.ROLES.ADMIN, constants.ROLES.OPERATOR)(req, res, next);
}

// Aliases for consistency with route imports
const requireAdmin = isAdmin;
const requireOperator = isOperator;

/**
 * Require Operator or Admin role
 */
function requireOperatorOrAdmin(req, res, next) {
    return authorizeRole(constants.ROLES.ADMIN, constants.ROLES.OPERATOR)(req, res, next);
}

/**
 * Check if user owns the resource
 */
function ownsResource(req, res, next) {
    try {
        const resourceUserId = parseInt(req.params.userId) || req.body.user_id;

        if (!resourceUserId) {
            return next();
        }

        if (req.user.id === resourceUserId || req.user.role === constants.ROLES.ADMIN) {
            return next();
        }

        logger.warn('Unauthorized resource access', {
            userId: req.user.id,
            resourceUserId,
            path: req.path
        });

        return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
            success: false,
            message: constants.ERRORS.FORBIDDEN
        });
    } catch (error) {
        logger.error('Resource ownership check error:', error);
        return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
            success: false,
            message: constants.ERRORS.SERVER_ERROR
        });
    }
}

module.exports = {
    authenticateToken,
    authorizeRole,
    isAdmin,
    isOperator,
    requireAdmin,
    requireOperator,
    requireOperatorOrAdmin,
    ownsResource
};