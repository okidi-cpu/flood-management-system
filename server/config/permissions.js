// server/config/permissions.js - Permission Configuration for Role-Based Access Control

/**
 * Permission Matrix: Maps each role to its allowed pages/permissions
 * 
 * Pages and their required permissions:
 * - dashboard: view_dashboard
 * - monitoring: view_dashboard
 * - incidents: manage_incidents
 * - alerts: manage_alerts
 * - evacuation: manage_evacuation
 * - rescue: manage_rescue_teams
 * - weather: manage_weather
 * - map: view_dashboard
 * - feedback: view_feedback
 * - reports: view_dashboard
 * - users: manage_users
 * - settings: system_settings
 */

const PERMISSION_MATRIX = {
    'Viewer': {
        allowedPermissions: [
            'view_dashboard',    // Dashboard, Monitoring, Map
            'view_feedback'      // Feedback
        ],
        allowedPages: [
            'dashboard',
            'monitoring',
            'map',
            'feedback'
        ],
        description: 'Read-only access - Can view dashboard, monitoring data, map, and feedback'
    },
    'Emergency Responder': {
        allowedPermissions: [
            'view_dashboard',    // Dashboard, Monitoring, Map
            'view_feedback',     // Feedback
            'manage_incidents',  // Incidents (can report and update)
            'manage_weather'     // Weather (can report field weather data)
        ],
        allowedPages: [
            'dashboard',
            'monitoring',
            'incidents',
            'weather',
            'map',
            'feedback'
        ],
        description: 'Field operations - Can manage incidents and weather, plus view access'
    },
    'System Operator': {
        allowedPermissions: [
            'view_dashboard',         // Dashboard, Monitoring, Map, Reports
            'view_feedback',          // Feedback
            'manage_incidents',       // Incidents
            'manage_alerts',          // Alerts
            'manage_evacuation',      // Evacuation Centers
            'manage_rescue_teams',    // Rescue Teams
            'manage_weather'          // Weather
        ],
        allowedPages: [
            'dashboard',
            'monitoring',
            'incidents',
            'alerts',
            'evacuation',
            'rescue',
            'weather',
            'map',
            'feedback',
            'reports'
        ],
        description: 'Operational access - Can manage all operational data, cannot manage users or settings'
    },
    'Administrator': {
        allowedPermissions: [
            'view_dashboard',         // Dashboard, Monitoring, Map, Reports
            'view_feedback',          // Feedback
            'manage_incidents',       // Incidents
            'manage_alerts',          // Alerts
            'manage_evacuation',      // Evacuation Centers
            'manage_rescue_teams',    // Rescue Teams
            'manage_weather',         // Weather
            'manage_users',           // Users management
            'system_settings'         // System Settings
        ],
        allowedPages: [
            'dashboard',
            'monitoring',
            'incidents',
            'alerts',
            'evacuation',
            'rescue',
            'weather',
            'map',
            'feedback',
            'reports',
            'users',
            'settings'
        ],
        description: 'Full system access - All pages and permissions available'
    }
};

/**
 * Permission definitions for granular control
 */
const PERMISSIONS = {
    // View permissions
    VIEW_DASHBOARD: 'view_dashboard',
    VIEW_FEEDBACK: 'view_feedback',
    
    // Management permissions
    MANAGE_INCIDENTS: 'manage_incidents',
    MANAGE_ALERTS: 'manage_alerts',
    MANAGE_EVACUATION: 'manage_evacuation',
    MANAGE_RESCUE_TEAMS: 'manage_rescue_teams',
    MANAGE_WEATHER: 'manage_weather',
    MANAGE_USERS: 'manage_users',
    
    // System permissions
    SYSTEM_SETTINGS: 'system_settings'
};

/**
 * Get allowed pages for a specific role
 * @param {string} role - User role
 * @returns {array} - Array of allowed page names
 */
function getAllowedPagesForRole(role) {
    const roleConfig = PERMISSION_MATRIX[role];
    if (!roleConfig) {
        console.warn(`Unknown role: ${role}`);
        return [];
    }
    return roleConfig.allowedPages;
}

/**
 * Get allowed permissions for a specific role
 * @param {string} role - User role
 * @returns {array} - Array of permission strings
 */
function getPermissionsForRole(role) {
    const roleConfig = PERMISSION_MATRIX[role];
    if (!roleConfig) {
        console.warn(`Unknown role: ${role}`);
        return [];
    }
    return roleConfig.allowedPermissions;
}

/**
 * Check if a role has a specific permission
 * @param {string} role - User role
 * @param {string} permission - Permission to check
 * @returns {boolean} - True if role has the permission
 */
function roleHasPermission(role, permission) {
    const permissions = getPermissionsForRole(role);
    return permissions.includes(permission);
}

/**
 * Check if a role can access a specific page
 * @param {string} role - User role
 * @param {string} page - Page name to check
 * @returns {boolean} - True if role can access the page
 */
function roleCanAccessPage(role, page) {
    const allowedPages = getAllowedPagesForRole(role);
    return allowedPages.includes(page);
}

/**
 * Get all roles that have a specific permission
 * @param {string} permission - Permission string
 * @returns {array} - Array of roles that have this permission
 */
function getRolesWithPermission(permission) {
    const roles = Object.keys(PERMISSION_MATRIX);
    return roles.filter(role => roleHasPermission(role, permission));
}

/**
 * Get configuration for all roles
 * @returns {object} - Complete permission matrix
 */
function getAllRolesConfig() {
    return PERMISSION_MATRIX;
}

module.exports = {
    PERMISSION_MATRIX,
    PERMISSIONS,
    getAllowedPagesForRole,
    getPermissionsForRole,
    roleHasPermission,
    roleCanAccessPage,
    getRolesWithPermission,
    getAllRolesConfig
};
