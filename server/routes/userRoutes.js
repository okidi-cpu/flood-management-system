// server/routes/userRoutes.js - User Management Routes with Role-Based Protection

const express = require('express');
const router = express.Router();
const UserController = require('../controllers/userController');
const RequestValidator = require('../middleware/requestValidator');
const { authenticateToken, requireAdmin, requireOperator } = require('../middleware/auth');
const logger = require('../utils/logger');

/**
 * ================================================
 * ROLE-BASED ACCESS CONTROL FOR USER MANAGEMENT
 * ================================================
 * 
 * Public Routes (No Authentication):
 * - None (all user management requires authentication)
 * 
 * Viewer Routes (Read-Only):
 * - GET /api/users/profile - Get own profile
 * - GET /api/users/:id - Get user by ID (if self or admin)
 * 
 * Operator Routes (Read + Limited Write):
 * - GET /api/users - List all users (with filtering)
 * - GET /api/users/count/total - Total user count
 * - GET /api/users/search - Search users by name/email
 * 
 * Administrator Routes (Full Control):
 * - POST /api/users - Create new user
 * - PATCH /api/users/:id - Edit user information
 * - PATCH /api/users/:id/role - Change user role
 * - PATCH /api/users/:id/status - Change user status (active/inactive/suspended)
 * - DELETE /api/users/:id - Delete user permanently
 * 
 * All routes require:
 * 1. Valid JWT token (authentication)
 * 2. User must be in 'active' status
 * 3. Appropriate role level (authorization)
 */

// ================================================
// VALIDATION SCHEMAS
// ================================================

const createUserSchema = {
    username: {
        required: true,
        type: 'string',
        minLength: 3,
        maxLength: 50,
        customMessage: 'Username must be between 3 and 50 characters'
    },
    email: {
        required: true,
        type: 'string',
        email: true,
        customMessage: 'Valid email address required'
    },
    password: {
        required: true,
        type: 'string',
        minLength: 6,
        customMessage: 'Password must be at least 6 characters'
    },
    full_name: {
        type: 'string',
        maxLength: 150,
        customMessage: 'Full name must not exceed 150 characters'
    },
    role: {
        enum: ['Administrator', 'System Operator', 'Viewer', 'Emergency Responder'],
        customMessage: 'Invalid role selected'
    },
    status: {
        enum: ['active', 'inactive', 'suspended'],
        customMessage: 'Invalid status'
    }
};

const updateUserSchema = {
    full_name: {
        type: 'string',
        maxLength: 150
    },
    email: {
        type: 'string',
        email: true
    }
};

const changeRoleSchema = {
    role: {
        required: true,
        enum: ['Administrator', 'System Operator', 'Viewer', 'Emergency Responder'],
        customMessage: 'Invalid role selected'
    }
};

const changeStatusSchema = {
    status: {
        required: true,
        enum: ['active', 'inactive', 'suspended'],
        customMessage: 'Status must be: active, inactive, or suspended'
    }
};

const searchUserSchema = {
    query: {
        required: true,
        type: 'string',
        minLength: 1,
        maxLength: 100,
        customMessage: 'Search query must be between 1 and 100 characters'
    }
};

// ================================================
// READ ROUTES - AVAILABLE TO AUTHENTICATED USERS
// ================================================

/**
 * @route   GET /api/users/profile
 * @desc    Get current authenticated user's profile
 * @access  Private (all authenticated users)
 * @headers {string} Authorization - Bearer token
 * @return  {object} { id, username, email, role, full_name, status, created_at, last_login }
 * 
 * ROLE REQUIREMENTS: None (authenticated users only)
 * 
 * SECURITY NOTES:
 * - Returns only authenticated user's own profile
 * - Password hash not included
 * - User must be in 'active' status (checked by middleware)
 * - Last login timestamp included for audit
 */
router.get(
    '/profile',
    authenticateToken,
    async (req, res) => {
        try {
            logger.info('User profile request', { userId: req.user.id });
            
            const user = await UserController.getUserById(req.user.id);
            
            if (!user) {
                logger.warn('User not found', { userId: req.user.id });
                return res.status(404).json({ error: 'User not found' });
            }
            
            res.json({
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                full_name: user.full_name,
                status: user.status,
                created_at: user.created_at,
                last_login: user.last_login
            });
        } catch (error) {
            logger.error('Get profile error', { error: error.message, userId: req.user.id });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID (only own profile or admin)
 * @access  Private (authenticated users - restricted)
 * @headers {string} Authorization - Bearer token
 * @params  {number} id - User ID
 * @return  {object} { id, username, email, role, full_name, status, created_at, last_login }
 * 
 * ROLE REQUIREMENTS:
 * - Viewers: Can only see their own profile (id must match authenticated user)
 * - Operators: Can see all user profiles
 * - Admins: Can see all user profiles
 * 
 * SECURITY NOTES:
 * - Viewers cannot access other users' profiles
 * - Password hash never returned
 * - Unauthorized access logged for security audit
 */
router.get(
    '/:id',
    authenticateToken,
    async (req, res) => {
        try {
            const userId = parseInt(req.params.id);
            const requestingUser = req.user;
            
            // Viewers can only access their own profile
            if (requestingUser.role === 'Viewer' && requestingUser.id !== userId) {
                logger.warn('Unauthorized user access attempt', {
                    requestingUserId: requestingUser.id,
                    targetUserId: userId,
                    role: requestingUser.role
                });
                return res.status(403).json({ error: 'You do not have permission to view other user profiles' });
            }
            
            const user = await UserController.getUserById(userId);
            
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }
            
            logger.info('User profile retrieved', { userId: userId, requestedBy: requestingUser.id });
            
            res.json({
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                full_name: user.full_name,
                status: user.status,
                created_at: user.created_at,
                last_login: user.last_login
            });
        } catch (error) {
            logger.error('Get user error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   GET /api/users
 * @desc    List all users with pagination and filtering
 * @access  Private (operators and above)
 * @headers {string} Authorization - Bearer token
 * @query   {number} limit - Records per page (default: 20, max: 100)
 * @query   {number} offset - Records to skip (default: 0)
 * @query   {string} role - Filter by role (optional)
 * @query   {string} status - Filter by status (optional)
 * @return  {object} { users: [], total: 0, limit, offset, pages }
 * 
 * ROLE REQUIREMENTS:
 * - Viewers: NOT allowed (read-only of own profile only)
 * - Operators: Allowed (read access)
 * - Admins: Allowed (read access)
 * 
 * SECURITY NOTES:
 * - Viewers cannot list all users (privacy)
 * - Pagination prevents excessive data transfer
 * - Password hashes never included
 * - Filters allow targeted queries without exposing all users
 */
router.get(
    '/',
    authenticateToken,
    async (req, res) => {
        try {
            const requestingUser = req.user;
            
            // Viewers cannot list all users
            if (requestingUser.role === 'Viewer') {
                logger.warn('Unauthorized list attempt by Viewer', { userId: requestingUser.id });
                return res.status(403).json({ error: 'You do not have permission to list all users' });
            }
            
            const limit = Math.min(parseInt(req.query.limit) || 20, 100);
            const offset = parseInt(req.query.offset) || 0;
            const filters = {
                role: req.query.role,
                status: req.query.status
            };

            const users = await UserController.listUsers(requestingUser, limit, offset, filters);
            const total = await UserController.getUserCount(filters);

            logger.info('Users list retrieved', {
                requestedBy: requestingUser.id,
                role: requestingUser.role,
                limit,
                offset,
                totalUsers: total
            });

            res.json({
                users: users,
                total: total,
                limit,
                offset,
                pages: Math.ceil(total / limit)
            });
        } catch (error) {
            logger.error('List users error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   GET /api/users/count/total
 * @desc    Get total count of users in system
 * @access  Private (operators and above)
 * @headers {string} Authorization - Bearer token
 * @return  {object} { total: 0 }
 * 
 * ROLE REQUIREMENTS:
 * - Viewers: NOT allowed
 * - Operators: Allowed
 * - Admins: Allowed
 * 
 * SECURITY NOTES:
 * - Viewers cannot see user count (privacy)
 * - Returns only count, no user details
 * - Used for system statistics
 */
router.get(
    '/count/total',
    authenticateToken,
    async (req, res) => {
        try {
            const requestingUser = req.user;
            
            if (requestingUser.role === 'Viewer') {
                logger.warn('Unauthorized count attempt by Viewer', { userId: requestingUser.id });
                return res.status(403).json({ error: 'You do not have permission to view user count' });
            }
            
            const total = await UserController.getUserCount();
            
            res.json({ total });
        } catch (error) {
            logger.error('Get user count error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   GET /api/users/search
 * @desc    Search users by username, email, or full name
 * @access  Private (operators and above)
 * @headers {string} Authorization - Bearer token
 * @query   {string} query - Search term (required, min 1 char)
 * @return  {object} { users: [], count: 0 }
 * 
 * ROLE REQUIREMENTS:
 * - Viewers: NOT allowed
 * - Operators: Allowed
 * - Admins: Allowed
 * 
 * SECURITY NOTES:
 * - Viewers cannot search users (privacy)
 * - Results limited to prevent data exposure
 * - Only searches non-sensitive fields
 * - Searches are logged for audit trail
 */
router.get(
    '/search',
    authenticateToken,
    RequestValidator.validateSchema(searchUserSchema),
    async (req, res) => {
        try {
            const requestingUser = req.user;
            
            if (requestingUser.role === 'Viewer') {
                logger.warn('Unauthorized search attempt by Viewer', { userId: requestingUser.id });
                return res.status(403).json({ error: 'You do not have permission to search users' });
            }
            
            const query = req.query.query;
            const results = await UserController.searchUsers(query);
            
            logger.info('User search executed', {
                requestedBy: requestingUser.id,
                searchQuery: query,
                resultsCount: results.length
            });
            
            res.json({
                users: results,
                count: results.length
            });
        } catch (error) {
            logger.error('Search users error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

// ================================================
// WRITE ROUTES - ADMINISTRATOR ONLY
// ================================================

/**
 * @route   POST /api/users
 * @desc    Create a new user (admin only)
 * @access  Private (administrator only)
 * @headers {string} Authorization - Bearer token
 * @body    {string} username - Unique username (3-50 chars)
 * @body    {string} email - Valid email address
 * @body    {string} password - Password (min 6 chars)
 * @body    {string} full_name - Full name (optional)
 * @body    {string} role - User role (default: Viewer)
 * @body    {string} status - User status (default: active)
 * @return  {object} { id, username, email, role, full_name, status, created_at }
 * 
 * ROLE REQUIREMENTS: Administrator only
 * 
 * SECURITY NOTES:
 * - Only admins can create users
 * - Password is bcrypt hashed before storage
 * - Email and username must be unique
 * - Default role is 'Viewer' for security
 * - Creation logged in activity trail
 * - IP address and user ID logged for audit
 */
router.post(
    '/',
    authenticateToken,
    requireAdmin,
    RequestValidator.validateSchema(createUserSchema),
    async (req, res) => {
        try {
            const { username, email, password, full_name, role, status } = req.body;
            const createdBy = req.user.id;
            
            logger.info('Creating new user', {
                username,
                email,
                role: role || 'Viewer',
                createdBy
            });
            
            // Check if user already exists
            const existingUser = await UserController.getUserByUsernameOrEmail(username, email);
            if (existingUser) {
                logger.warn('User creation failed - duplicate username or email', {
                    username,
                    email,
                    createdBy
                });
                return res.status(409).json({ error: 'Username or email already exists' });
            }

            const newUser = await UserController.createUser(req.user, {
                username,
                email,
                password,
                full_name: full_name || null,
                role: role || 'Viewer',
                status: status || 'active'
            });
            
            logger.info('User created successfully', {
                userId: newUser.id,
                username: newUser.username,
                role: newUser.role,
                createdBy
            });
            
            res.status(201).json({
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                role: newUser.role,
                full_name: newUser.full_name,
                status: newUser.status,
                created_at: newUser.created_at
            });
        } catch (error) {
            logger.error('Create user error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   PATCH /api/users/:id
 * @desc    Update user information (admin only)
 * @access  Private (administrator only)
 * @headers {string} Authorization - Bearer token
 * @params  {number} id - User ID
 * @body    {string} full_name - Full name (optional)
 * @body    {string} email - Email address (optional)
 * @return  {object} { id, username, email, full_name, role, status, updated_at }
 * 
 * ROLE REQUIREMENTS: Administrator only
 * 
 * SECURITY NOTES:
 * - Only admins can edit user information
 * - Cannot change username (immutable)
 * - Email uniqueness validated
 * - Update logged in activity trail
 * - Modified timestamp updated automatically
 */
router.patch(
    '/:id',
    authenticateToken,
    requireAdmin,
    RequestValidator.validateSchema(updateUserSchema),
    async (req, res) => {
        try {
            const userId = parseInt(req.params.id);
            const { full_name, email } = req.body;
            const updatedBy = req.user.id;
            
            logger.info('Updating user', {
                userId,
                updatedBy,
                fields: Object.keys(req.body)
            });
            
            // Check if user exists
            const user = await UserController.getUserById(userId);
            if (!user) {
                logger.warn('User not found for update', { userId, updatedBy });
                return res.status(404).json({ error: 'User not found' });
            }
            
            // Check email uniqueness if changed
            if (email && email !== user.email) {
                const emailExists = await UserController.getUserByEmail(email);
                if (emailExists) {
                    logger.warn('Email already in use', { email, userId, updatedBy });
                    return res.status(409).json({ error: 'Email already in use' });
                }
            }
            
            const updatedUser = await UserController.updateUser(req.user, userId, {
                full_name,
                email,
                updatedBy
            });
            
            logger.info('User updated successfully', {
                userId,
                updatedBy,
                fields: Object.keys(req.body)
            });
            
            res.json({
                id: updatedUser.id,
                username: updatedUser.username,
                email: updatedUser.email,
                full_name: updatedUser.full_name,
                role: updatedUser.role,
                status: updatedUser.status,
                updated_at: updatedUser.updated_at
            });
        } catch (error) {
            logger.error('Update user error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   PATCH /api/users/:id/role
 * @desc    Change user role (admin only)
 * @access  Private (administrator only)
 * @headers {string} Authorization - Bearer token
 * @params  {number} id - User ID
 * @body    {string} role - New role (Administrator, System Operator, Viewer, Emergency Responder)
 * @return  {object} { id, username, role, previous_role, changed_by, changed_at }
 * 
 * ROLE REQUIREMENTS: Administrator only
 * 
 * SECURITY NOTES:
 * - Only admins can change user roles
 * - Cannot change own role (prevent lockout)
 * - Previous role recorded for audit trail
 * - All role changes logged
 * - Activity logged with admin ID and timestamp
 */
router.patch(
    '/:id/role',
    authenticateToken,
    requireAdmin,
    RequestValidator.validateSchema(changeRoleSchema),
    async (req, res) => {
        try {
            const userId = parseInt(req.params.id);
            const { role } = req.body;
            const changedBy = req.user.id;
            
            // Prevent admin from changing their own role
            if (userId === changedBy) {
                logger.warn('Admin attempted to change own role', { userId });
                return res.status(403).json({ error: 'You cannot change your own role' });
            }
            
            // Check if user exists
            const user = await UserController.getUserById(userId);
            if (!user) {
                logger.warn('User not found for role change', { userId, changedBy });
                return res.status(404).json({ error: 'User not found' });
            }
            
            const previousRole = user.role;
            
            logger.info('Changing user role', {
                userId,
                previousRole,
                newRole: role,
                changedBy
            });

            const updatedUser = await UserController.changeUserRole(req.user, userId, role);

            logger.info('User role changed successfully', {
                userId,
                previousRole,
                newRole: role,
                changedBy
            });
            
            res.json({
                id: updatedUser.id,
                username: updatedUser.username,
                role: updatedUser.role,
                previous_role: previousRole,
                changed_by: changedBy,
                changed_at: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Change role error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   PATCH /api/users/:id/status
 * @desc    Change user status (admin only)
 * @access  Private (administrator only)
 * @headers {string} Authorization - Bearer token
 * @params  {number} id - User ID
 * @body    {string} status - New status (active, inactive, suspended)
 * @return  {object} { id, username, status, previous_status, changed_by, changed_at }
 * 
 * ROLE REQUIREMENTS: Administrator only
 * 
 * SECURITY NOTES:
 * - Only admins can change user status
 * - Cannot suspend own account (prevent lockout)
 * - Inactive: User cannot login but account exists
 * - Suspended: Account blocked, activity logged as security event
 * - All status changes logged in audit trail
 */
router.patch(
    '/:id/status',
    authenticateToken,
    requireAdmin,
    RequestValidator.validateSchema(changeStatusSchema),
    async (req, res) => {
        try {
            const userId = parseInt(req.params.id);
            const { status } = req.body;
            const changedBy = req.user.id;
            
            // Prevent admin from suspending/deactivating their own account
            if (userId === changedBy && status !== 'active') {
                logger.warn('Admin attempted to change own status', { userId, status });
                return res.status(403).json({ error: 'You cannot change your own account status' });
            }
            
            // Check if user exists
            const user = await UserController.getUserById(userId);
            if (!user) {
                logger.warn('User not found for status change', { userId, changedBy });
                return res.status(404).json({ error: 'User not found' });
            }
            
            const previousStatus = user.status;
            
            logger.info('Changing user status', {
                userId,
                previousStatus,
                newStatus: status,
                changedBy,
                severity: status === 'suspended' ? 'high' : 'medium'
            });
            
            const updatedUser = await UserController.changeUserStatus(req.user, userId, status);

            logger.info('User status changed successfully', {
                userId,
                previousStatus,
                newStatus: status,
                changedBy
            });
            
            res.json({
                id: updatedUser.id,
                username: updatedUser.username,
                status: updatedUser.status,
                previous_status: previousStatus,
                changed_by: changedBy,
                changed_at: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Change status error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

/**
 * @route   DELETE /api/users/:id
 * @desc    Delete user permanently (admin only)
 * @access  Private (administrator only)
 * @headers {string} Authorization - Bearer token
 * @params  {number} id - User ID
 * @return  {object} { id, username, deleted: true, deleted_by, deleted_at }
 * 
 * ROLE REQUIREMENTS: Administrator only
 * 
 * SECURITY NOTES:
 * - Only admins can delete users
 * - Cannot delete own account (prevent complete lockout)
 * - Deletion is permanent (no soft delete)
 * - User data remains in audit logs
 * - Foreign key constraints may prevent deletion if user has related records
 * - Requires confirmation (optional: implement in controller)
 * - All deletions logged as security events
 */
router.delete(
    '/:id',
    authenticateToken,
    requireAdmin,
    async (req, res) => {
        try {
            const userId = parseInt(req.params.id);
            const deletedBy = req.user.id;
            
            // Prevent admin from deleting their own account
            if (userId === deletedBy) {
                logger.warn('Admin attempted to delete own account', { userId });
                return res.status(403).json({ error: 'You cannot delete your own account' });
            }
            
            // Check if user exists
            const user = await UserController.getUserById(userId);
            if (!user) {
                logger.warn('User not found for deletion', { userId, deletedBy });
                return res.status(404).json({ error: 'User not found' });
            }
            
            logger.warn('Deleting user permanently', {
                userId,
                username: user.username,
                role: user.role,
                deletedBy,
                severity: 'high'
            });
            
            await UserController.deleteUser(req.user, userId);

            logger.warn('User deleted successfully', {
                userId,
                username: user.username,
                deletedBy,
                severity: 'high'
            });
            
            res.json({
                id: userId,
                username: user.username,
                deleted: true,
                deleted_by: deletedBy,
                deleted_at: new Date().toISOString()
            });
        } catch (error) {
            if (error.message.includes('FOREIGN KEY constraint')) {
                logger.warn('Cannot delete user due to related records', { userId, error: error.message });
                return res.status(409).json({
                    error: 'Cannot delete user with related records. Please reassign or delete related data first.'
                });
            }
            logger.error('Delete user error', { error: error.message });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
);

// ================================================
// ERROR HANDLING & MIDDLEWARE
// ================================================

/**
 * Route not found handler
 */
router.use((req, res) => {
    logger.warn('User route not found', {
        method: req.method,
        path: req.path,
        userId: req.user?.id
    });
    res.status(404).json({ error: 'User route not found' });
});

module.exports = router;