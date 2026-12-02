const express = require('express');
const router = express.Router();
const { getAllowedPagesForRole, getPermissionsForRole } = require('../config/permissions');
const { authenticateToken } = require('../middleware/auth');

// Import correctly based on your fixed controller export
const { register, login } = require('../controllers/authController');

// Public routes
router.post('/register', register);
router.post('/login', login);

// Protected route - Get user permissions
router.get('/permissions', authenticateToken, (req, res) => {
    try {
        const userRole = req.user.role;
        const allowedPages = getAllowedPagesForRole(userRole);
        const permissions = getPermissionsForRole(userRole);

        return res.status(200).json({
            success: true,
            data: {
                role: userRole,
                allowedPages,
                permissions
            }
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch permissions'
        });
    }
});

module.exports = router;