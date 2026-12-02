// server/routes/sensorRoutes.js - Sensor Management Routes

const express = require('express');
const router = express.Router();
const sensorController = require('../controllers/sensorController');
const { authenticateSensor, requireSensorAdmin } = require('../middleware/sensorAuth');
const authMiddleware = require('../middleware/auth');

// Public routes (sensor device authentication)
router.post('/data', authenticateSensor, sensorController.submitSensorData);

// Protected routes (require user authentication + sensor admin role)
router.use(authMiddleware.authenticateToken);
router.use(requireSensorAdmin);

// Sensor management routes
router.get('/', sensorController.getAllSensors);
router.get('/statistics', sensorController.getSensorStatistics);
router.get('/zone/:zone', sensorController.getSensorsByZone);
router.get('/:id', sensorController.getSensorById);
router.get('/:id/readings', sensorController.getSensorReadings);
router.post('/', sensorController.createSensor);
router.put('/:id', sensorController.updateSensor);
router.delete('/:id', sensorController.deleteSensor);

// Sensor status routes
router.patch('/:id/activate', sensorController.activateSensor);
router.patch('/:id/deactivate', sensorController.deactivateSensor);
router.patch('/:id/calibrate', sensorController.calibrateSensor);

module.exports = router;
