/**
 * Role Validation Middleware
 * Checks if the authenticated user has the required permissions to access a route.
 */

const logger = require('../utils/logger');

/**
 * @param {Array|string} allowedRoles - A single role string or an array of allowed roles
 */
const authorizeRole = (allowedRoles) => {
    return (req, res, next) => {
        // 1. Ensure the array format for checking
        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

        // 2. Check if req.user was populated by authenticateToken middleware
        if (!req.user) {
            logger.error('Authorization failed: No user object found on request. Is authenticateToken missing?');
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        // 3. Verify if the user's role matches any of the allowed roles
        // Note: This assumes your JWT payload includes a 'role' property
        const hasRole = roles.includes(req.user.role);

        if (!hasRole) {
            logger.warn('Unauthorized access attempt', {
                user_id: req.user.id,
                user_role: req.user.role,
                required_roles: roles,
                path: req.originalUrl
            });

            return res.status(403).json({
                success: false,
                message: `Access denied: ${req.user.role} role does not have permission for this action.`,
                timestamp: new Date()
            });
        }

        // 4. User is authorized, proceed to the controller
        next();
    };
};

/**
 * Convenience middleware for specific common checks
 */
const isOperator = (req, res, next) => {
    if (req.user && (req.user.role === 'System Operator' || req.user.role === 'Administrator')) {
        next();
    } else {
        res.status(403).json({ success: false, message: 'Operator permissions required' });
    }
};

module.exports = {
    authorizeRole,
    isOperator
};