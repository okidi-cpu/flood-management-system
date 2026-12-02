/**
 * server/routes/dashboardRoutes.js
 * Routes for fetching dashboard data
 */

const express = require('express');
const router = express.Router();
const DashboardController = require('../controllers/dashboardController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// All dashboard routes require authentication
router.use(authenticateToken);

/**
 * GET /api/dashboard/main
 * Get comprehensive dashboard data including:
 * - Active alerts
 * - Recent incidents
 * - Water levels
 * - Risk zones
 * - Statistics
 */
router.get('/main', DashboardController.getDashboardData);

/**
 * GET /api/dashboard/incidents-by-region
 * Get incidents grouped by region for chart display
 */
router.get('/incidents-by-region', DashboardController.getIncidentsByRegion);

/**
 * GET /api/dashboard/water-level-trends
 * Get water level trends for chart display
 */
router.get('/water-level-trends', DashboardController.getWaterLevelTrends);

/**
 * POST /api/dashboard/seed
 * Seed database with hardcoded data from dashboard.html
 * Admin only - populates all tables with predefined data
 */
router.post('/seed', requireAdmin, async (req, res) => {
    try {
        const { runSeed } = require('../utils/seedDatabase');
        
        // Run seed in background and return immediately
        runSeed().catch(err => {
            console.error('Seed error:', err);
        });
        
        res.json({
            success: true,
            message: 'Database seeding initiated. Check server console for progress.'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to initiate seeding: ' + error.message
        });
    }
});

module.exports = router;
