// server/middleware/permissionCheck.js - Permission checking middleware

const { roleCanAccessPage, roleHasPermission } = require('../config/permissions');
const logger = require('../utils/logger');
const constants = require('../config/constants');

/**
 * Middleware to check if user has permission to access a page
 * @param {string} pageName - The page/permission to check
 * @returns {function} - Express middleware
 * 
 * @example
 *   router.get('/users', authenticateToken, checkPermission('manage_users'), userController.getAllUsers);
 *   router.get('/dashboard', authenticateToken, checkPageAccess('dashboard'), dashboardController.getDashboard);
 */
function checkPermission(permission) {
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                success: false,
                message: 'Authentication required'
            });
        }

        if (!roleHasPermission(req.user.role, permission)) {
            logger.warn('Permission denied', {
                userId: req.user.id,
                userRole: req.user.role,
                requiredPermission: permission,
                path: req.originalUrl
            });

            return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
                success: false,
                message: 'Insufficient permissions to access this resource',
                required_permission: permission,
                your_role: req.user.role
            });
        }

        next();
    };
}

/**
 * Middleware to check if user can access a specific page
 * @param {string} pageName - The page name to check
 * @returns {function} - Express middleware
 * 
 * @example
 *   router.get('/api/pages/users', authenticateToken, checkPageAccess('users'), (req, res) => {...});
 */
function checkPageAccess(pageName) {
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                success: false,
                message: 'Authentication required'
            });
        }

        if (!roleCanAccessPage(req.user.role, pageName)) {
            logger.warn('Page access denied', {
                userId: req.user.id,
                username: req.user.username,
                userRole: req.user.role,
                requestedPage: pageName,
                path: req.originalUrl
            });

            return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
                success: false,
                message: 'You do not have permission to access this page',
                required_page: pageName,
                your_role: req.user.role
            });
        }

        next();
    };
}

/**
 * Middleware to check if user has any of the specified permissions
 * @param {array} permissions - Array of permissions to check
 * @returns {function} - Express middleware
 * 
 * @example
 *   router.post('/alerts', authenticateToken, checkAnyPermission(['manage_alerts', 'manage_incidents']), alertController.createAlert);
 */
function checkAnyPermission(permissions) {
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(constants.HTTP_STATUS.UNAUTHORIZED).json({
                success: false,
                message: 'Authentication required'
            });
        }

        const hasPermission = permissions.some(permission => 
            roleHasPermission(req.user.role, permission)
        );

        if (!hasPermission) {
            logger.warn('Permission denied (any of multiple)', {
                userId: req.user.id,
                userRole: req.user.role,
                requiredPermissions: permissions,
                path: req.originalUrl
            });

            return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
                success: false,
                message: 'Insufficient permissions to access this resource',
                required_permissions: permissions,
                your_role: req.user.role
            });
        }

        next();
    };
}

module.exports = {
    checkPermission,
    checkPageAccess,
    checkAnyPermission
};
