// server/utils/roleValidator.js - Role-Based Authorization Utility

const logger = require('./logger');
const constants = require('../config/constants');

/**
 * =====================================================
 * ROLE VALIDATOR UTILITY
 * =====================================================
 * 
 * Provides comprehensive role-based authorization checks
 * for use in controller methods
 * 
 * Usage:
 *   const RoleValidator = require('../utils/roleValidator');
 *   
 *   // In controller method:
 *   RoleValidator.requireRole(req.user, 'Administrator')
 *   RoleValidator.requireOperatorOrAbove(req.user)
 *   RoleValidator.canEditUser(req.user, targetUser)
 */

class RoleValidator {
    /**
     * Role Hierarchy (Higher number = more permissions)
     */
    static ROLE_HIERARCHY = {
        'Viewer': 1,
        'Emergency Responder': 2,
        'System Operator': 3,
        'Administrator': 4
    };

    /**
     * Check if user has specific role
     * @param {object} user - User object from req.user
     * @param {string} requiredRole - Required role
     * @returns {boolean} - True if user has the role
     * 
     * @example
     *   if (!RoleValidator.hasRole(req.user, 'Administrator')) {
     *       return res.status(403).json({ error: 'Admin access required' });
     *   }
     */
    static hasRole(user, requiredRole) {
        if (!user || !user.role) {
            logger.warn('hasRole called without user or role', { user });
            return false;
        }
        return user.role === requiredRole;
    }

    /**
     * Check if user has any of multiple roles
     * @param {object} user - User object from req.user
     * @param {array} requiredRoles - Array of required roles
     * @returns {boolean} - True if user has any role in array
     * 
     * @example
     *   if (!RoleValidator.hasAnyRole(req.user, ['Administrator', 'System Operator'])) {
     *       return res.status(403).json({ error: 'Insufficient permissions' });
     *   }
     */
    static hasAnyRole(user, requiredRoles) {
        if (!user || !user.role || !Array.isArray(requiredRoles)) {
            logger.warn('hasAnyRole called with invalid parameters', { 
                hasUser: !!user, 
                hasRole: !!user?.role, 
                isArray: Array.isArray(requiredRoles)
            });
            return false;
        }
        return requiredRoles.includes(user.role);
    }

    /**
     * Check if user has role level equal to or above minimum
     * @param {object} user - User object from req.user
     * @param {string} minimumRole - Minimum required role
     * @returns {boolean} - True if user's role level >= minimum level
     * 
     * @example
     *   if (!RoleValidator.hasRoleOrAbove(req.user, 'System Operator')) {
     *       return res.status(403).json({ error: 'Operator access required' });
     *   }
     */
    static hasRoleOrAbove(user, minimumRole) {
        if (!user || !user.role || !this.ROLE_HIERARCHY[minimumRole]) {
            logger.warn('hasRoleOrAbove called with invalid parameters', { 
                hasUser: !!user,
                hasRole: !!user?.role,
                minimumRole
            });
            return false;
        }
        return this.ROLE_HIERARCHY[user.role] >= this.ROLE_HIERARCHY[minimumRole];
    }

    /**
     * Shorthand: Check if user is admin or above
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if user is administrator
     */
    static isAdmin(user) {
        return this.hasRole(user, constants.ROLES.ADMIN);
    }

    /**
     * Shorthand: Check if user is operator or above
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if user is operator or admin
     */
    static isOperatorOrAbove(user) {
        return this.hasRoleOrAbove(user, constants.ROLES.OPERATOR);
    }

    /**
     * Shorthand: Check if user is responder or above
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if user is responder or above
     */
    static isResponderOrAbove(user) {
        return this.hasRoleOrAbove(user, 'Emergency Responder');
    }

    /**
     * Shorthand: Check if user is viewer or above (all authenticated users)
     * @param {object} user - User object from req.user
     * @returns {boolean} - Always true for authenticated users
     */
    static isViewer(user) {
        return !!user;
    }

    /**
     * Check if user can edit another user
     * (Only admins can edit other users, users can edit themselves)
     * @param {object} currentUser - Current user object
     * @param {number} targetUserId - User ID to edit
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canEditUser(req.user, targetUserId)) {
     *       return res.status(403).json({ error: 'Cannot edit other users' });
     *   }
     */
    static canEditUser(currentUser, targetUserId) {
        if (!currentUser) {
            return false;
        }
        // User can edit themselves
        if (currentUser.id === targetUserId) {
            return true;
        }
        // Only admins can edit other users
        return this.isAdmin(currentUser);
    }

    /**
     * Check if user can delete another user
     * (Only admins can delete, and not their own account)
     * @param {object} currentUser - Current user object
     * @param {number} targetUserId - User ID to delete
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canDeleteUser(req.user, targetUserId)) {
     *       return res.status(403).json({ error: 'Cannot delete user' });
     *   }
     */
    static canDeleteUser(currentUser, targetUserId) {
        if (!currentUser) {
            return false;
        }
        // Cannot delete own account
        if (currentUser.id === targetUserId) {
            logger.warn('User attempted to delete own account', { userId: currentUser.id });
            return false;
        }
        // Only admins can delete
        return this.isAdmin(currentUser);
    }

    /**
     * Check if user can change another user's role
     * (Only admins can change roles, and not their own)
     * @param {object} currentUser - Current user object
     * @param {number} targetUserId - User ID whose role to change
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canChangeUserRole(req.user, targetUserId)) {
     *       return res.status(403).json({ error: 'Cannot change user role' });
     *   }
     */
    static canChangeUserRole(currentUser, targetUserId) {
        if (!currentUser) {
            return false;
        }
        // Cannot change own role (prevent privilege escalation)
        if (currentUser.id === targetUserId) {
            logger.warn('User attempted to change own role', { userId: currentUser.id });
            return false;
        }
        // Only admins can change roles
        return this.isAdmin(currentUser);
    }

    /**
     * Check if user can change another user's status
     * (Only admins can change status, and not their own to inactive/suspended)
     * @param {object} currentUser - Current user object
     * @param {number} targetUserId - User ID whose status to change
     * @param {string} newStatus - New status to set
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canChangeUserStatus(req.user, targetUserId, 'suspended')) {
     *       return res.status(403).json({ error: 'Cannot change user status' });
     *   }
     */
    static canChangeUserStatus(currentUser, targetUserId, newStatus) {
        if (!currentUser) {
            return false;
        }
        // Cannot deactivate/suspend own account
        if (currentUser.id === targetUserId && newStatus !== 'active') {
            logger.warn('User attempted to change own status', { 
                userId: currentUser.id, 
                newStatus 
            });
            return false;
        }
        // Only admins can change status
        return this.isAdmin(currentUser);
    }

    /**
     * Check if user can create/edit water level data
     * (Operators and above)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canEditWaterLevels(req.user)) {
     *       return res.status(403).json({ error: 'Insufficient permissions' });
     *   }
     */
    static canEditWaterLevels(user) {
        return this.isOperatorOrAbove(user);
    }

    /**
     * Check if user can create/edit incidents
     * (Responders and operators and above)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     * 
     * @example
     *   if (!RoleValidator.canReportIncident(req.user)) {
     *       return res.status(403).json({ error: 'Insufficient permissions' });
     *   }
     */
    static canReportIncident(user) {
        return this.hasRoleOrAbove(user, 'Emergency Responder');
    }

    /**
     * Check if user can create/edit evacuation centers
     * (Operators and above)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     */
    static canManageEvacuationCenters(user) {
        return this.isOperatorOrAbove(user);
    }

    /**
     * Check if user can manage rescue teams
     * (Operators and above)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     */
    static canManageRescueTeams(user) {
        return this.isOperatorOrAbove(user);
    }

    /**
     * Check if user can access system settings
     * (Admins only)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     */
    static canAccessSettings(user) {
        return this.isAdmin(user);
    }

    /**
     * Check if user can view audit logs
     * (Admins only)
     * @param {object} user - User object from req.user
     * @returns {boolean} - True if allowed
     */
    static canViewAuditLogs(user) {
        return this.isAdmin(user);
    }

    /**
     * Create authorization error response
     * @param {object} res - Express response object
     * @param {object} user - User object from req.user
     * @param {string} requiredRole - What was required
     * @param {string} action - What action was attempted
     * @returns {object} - 403 response
     * 
     * @example
     *   return RoleValidator.sendForbiddenError(res, req.user, 'Administrator', 'delete user');
     */
    static sendForbiddenError(res, user, requiredRole, action) {
        const userRole = user?.role || 'Unknown';
        logger.warn('Unauthorized action attempt', {
            userId: user?.id,
            userRole,
            requiredRole,
            action
        });

        return res.status(constants.HTTP_STATUS.FORBIDDEN).json({
            success: false,
            message: `Insufficient permissions. ${requiredRole} role required to ${action}.`,
            required_role: requiredRole,
            user_role: userRole,
            action
        });
    }

    /**
     * Get role description
     * @param {string} role - Role name
     * @returns {string} - Role description
     */
    static getRoleDescription(role) {
        const descriptions = {
            'Administrator': 'Full system access - User management, settings, configuration',
            'System Operator': 'Operational access - Create/edit data, monitor systems',
            'Emergency Responder': 'Field operations - Report incidents, update status',
            'Viewer': 'Read-only access - View data, cannot make changes'
        };
        return descriptions[role] || 'Unknown role';
    }

    /**
     * Get role level (0-4)
     * @param {string} role - Role name
     * @returns {number} - Role level (higher = more permissions)
     */
    static getRoleLevel(role) {
        return this.ROLE_HIERARCHY[role] || 0;
    }

    /**
     * Get all roles in hierarchy order
     * @returns {array} - Roles from lowest to highest permission
     */
    static getAllRoles() {
        return [
            constants.ROLES.VIEWER,
            'Emergency Responder',
            constants.ROLES.OPERATOR,
            constants.ROLES.ADMIN
        ];
    }

    /**
     * Check if role exists
     * @param {string} role - Role name
     * @returns {boolean} - True if role exists
     */
    static isValidRole(role) {
        return !!this.ROLE_HIERARCHY[role];
    }
}

module.exports = RoleValidator;