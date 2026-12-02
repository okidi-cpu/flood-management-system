const express = require('express');
const router = express.Router();
const WeatherController = require('../controllers/weatherController');
const { authenticateToken } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissionCheck');

router.use(authenticateToken);

router.get('/', checkPermission('manage_weather'), WeatherController.getAll);
router.get('/latest', checkPermission('manage_weather'), WeatherController.getLatest);
router.get('/latest/:zone', checkPermission('manage_weather'), WeatherController.getLatestByZone);
router.get('/history/:zone', checkPermission('manage_weather'), WeatherController.getHistory);
router.get('/status', checkPermission('manage_weather'), WeatherController.getServiceStatus);
router.post('/', checkPermission('manage_weather'), WeatherController.create);
router.put('/:id', checkPermission('manage_weather'), WeatherController.update);
router.delete('/:id', checkPermission('manage_weather'), WeatherController.delete);

module.exports = router;
