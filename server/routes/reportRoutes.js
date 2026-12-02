/**
 * server/routes/reportRoutes.js
 * Report generation endpoints - PDF downloads
 */

const express = require('express');
const router = express.Router();
const ReportController = require('../controllers/reportController');
const { authenticateToken } = require('../middleware/auth');

// All report routes require authentication
router.use(authenticateToken);

// GET /api/reports/stats - Get report statistics
router.get('/stats', ReportController.getReportStats);

// GET /api/reports/monthly?month=1&year=2026 - Download monthly PDF
router.get('/monthly', ReportController.generateMonthlyReport);

// GET /api/reports/critical - Download critical incidents PDF
router.get('/critical', ReportController.generateCriticalReport);

// GET /api/reports/high - Download high priority incidents PDF
router.get('/high', ReportController.generateHighReport);

// GET /api/reports/low - Download low priority incidents PDF
router.get('/low', ReportController.generateLowReport);

module.exports = router;