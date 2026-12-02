// server.js - Main Express Application
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');

// Import configuration and middleware
const database = require('./config/database');
const logger = require('./utils/logger');
const { customSecurityHeaders } = require('./middleware/securityHeaders');
const RequestValidator = require('./middleware/requestValidator');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const websocketManager = require('./utils/websocketManager');
const realTimeDataService = require('./utils/realTimeDataService');

// Import external API services
const weatherApiService = require('./services/weatherApiService');
const waterLevelApiService = require('./services/waterLevelApiService');
const sensorIngestionService = require('./services/sensorIngestionService');

// Import routes
const authRoutes = require('./routes/authRoutes');
const waterLevelRoutes = require('./routes/waterLevelRoutes');
const reportRoutes = require('./routes/reportRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const alertRoutes = require('./routes/alertRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const userRoutes = require('./routes/userRoutes');
const evacuationRoutes = require('./routes/evacuationRoutes');
const rescueTeamRoutes = require('./routes/rescueTeamRoutes');
const weatherRoutes = require('./routes/weatherRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const riskZoneRoutes = require('./routes/riskZoneRoutes');
const sensorRoutes = require('./routes/sensorRoutes');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// ===== MIDDLEWARE SETUP =====
// Use custom helmet config from securityHeaders.js, not default helmet()
// app.use(helmet()); // REMOVED - using customSecurityHeaders instead
app.use(customSecurityHeaders);

app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ limit: '10mb', extended: true }));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: 'Too many requests from this IP'
});

app.use('/api/', limiter);
app.use(RequestValidator.sanitizeBody());

// Request logging
app.use((req, res, next) => {
    res.on('finish', () => {
        logger.logRequest(req, res);
    });
    next();
});

// ===== SERVE FRONTEND FILES =====
const frontendPath = path.join(__dirname, '../frontend');

// Serve ALL static files (JS, CSS, images)
app.use(express.static(frontendPath));

// Root route - serve login page
app.get('/', (req, res) => {
    res.sendFile(path.join(frontendPath, 'html', 'login.html'));
});

// Dashboard route
app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../frontend/html/dashboard.html'));
});
app.get('/login.html', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../frontend/html/login.html'));
});

// Serve any HTML page dynamically
app.get('/:page.html', (req, res, next) => {
    const filePath = path.join(frontendPath, 'html', req.params.page + '.html');

    res.sendFile(filePath, (err) => {
        if (err) {
            next(); // move to 404 handler instead of crashing
        }
    });
});

// Also support requests without .html extension
app.get('/:page', (req, res, next) => {
    const page = req.params.page;

    // Don't interfere with API routes or static files
    if (page === 'api' || page.startsWith('api/')) {
        return next();
    }

    const filePath = path.join(frontendPath, 'html', page + '.html');

    res.sendFile(filePath, (err) => {
        if (err) {
            next(); // move to 404 handler instead of crashing
        }
    });
});

// ===== ROUTES =====
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date(),
        environment: process.env.NODE_ENV || 'development'
    });
});

app.use('/api/auth', authRoutes);
app.use('/api/water-levels', waterLevelRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/users', userRoutes);
app.use('/api/evacuation-centers', evacuationRoutes);
app.use('/api/rescue-teams', rescueTeamRoutes);
app.use('/api/weather', weatherRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/risk-zones', riskZoneRoutes);
app.use('/api/sensors', sensorRoutes);

// ============ SENSOR API ENDPOINTS ============

/**
 * POST /api/sensors/water-level
 * Receive water level data from sensors
 */
app.post('/api/sensors/water-level', async (req, res) => {
    try {
        const { location_id, location_name, water_level, battery_level, signal_strength, sensor_id } = req.body;

        // Validate required fields
        if (!location_id || !water_level) {
            return res.status(400).json({ 
                error: 'Missing required fields: location_id, water_level' 
            });
        }

        // Get location threshold
        const [location] = await database.pool.query(
            'SELECT name, threshold_level FROM locations WHERE id = ?',
            [location_id]
        );

        const locationName = location[0]?.name || location_name || 'Unknown';
        const threshold = location[0]?.threshold_level || 5.0;
        
        // Determine status
        const status = water_level >= threshold ? 'Critical' :
                      water_level >= threshold * 0.85 ? 'High' :
                      water_level >= threshold * 0.6 ? 'Moderate' : 'Low';

        // Save to database
        const query = `
            INSERT INTO water_levels 
            (location_id, zone, current_level, threshold_level, status, 
             data_source, confidence_score, measured_at, raw_data)
            VALUES (?, ?, ?, ?, ?, 'sensor', 0.95, NOW(), ?)
        `;

        await database.pool.query(query, [
            location_id,
            locationName,
            water_level,
            threshold,
            status,
            JSON.stringify(req.body)
        ]);

        // Broadcast via WebSocket
        if (websocketManager && websocketManager.io) {
            websocketManager.broadcastWaterLevelUpdate({
                location_id: location_id,
                location_name: locationName,
                water_level: parseFloat(water_level),
                threshold_level: threshold,
                status: status,
                data_source: 'sensor',
                recorded_at: new Date()
            });

            // Send alert if critical
            if (status === 'Critical') {
                websocketManager.broadcastAlert({
                    alert_id: `SENSOR-${Date.now()}`,
                    title: `🚨 CRITICAL ALERT - ${locationName}`,
                    message: `Sensor ${sensor_id || 'unknown'} reports water level at ${water_level}m! Immediate action required.`,
                    type: 'Critical',
                    zone: locationName,
                    status: 'Active',
                    created_at: new Date()
                });
            }
        }

        res.json({
            success: true,
            message: 'Water level data received',
            status: status
        });

    } catch (error) {
        logger.error('Error processing sensor data:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/sensors/status
 * Get status of all registered sensors
 */
app.get('/api/sensors/status', async (req, res) => {
    try {
        const [sensors] = await database.pool.query(`
            SELECT 
                location_id,
                zone,
                MAX(measured_at) as last_reading,
                TIMESTAMPDIFF(MINUTE, MAX(measured_at), NOW()) as minutes_since_last
            FROM water_levels
            WHERE data_source = 'sensor'
            GROUP BY location_id, zone
            ORDER BY minutes_since_last ASC
        `);

        res.json(sensors);
    } catch (error) {
        logger.error('Error getting sensor status:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/system/health', async (req, res) => {
    try {
        const dbHealth = await database.getHealth();
        res.json({
            success: true,
            data: {
                server: 'healthy',
                database: dbHealth
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ===== ERROR HANDLING =====
app.use(notFoundHandler);
app.use(errorHandler);

// ===== START SERVER =====
async function startServer() {
    try {
        logger.logInfo('Connecting to database...');
        const connected = await database.testConnection();
        
        if (connected) {
            logger.logInfo('Database connected');
        } else {
            logger.logWarn('Database connection test failed, continuing...');
        }

        const httpServer = http.createServer(app);

        const io = socketIO(httpServer, {
            cors: {
                origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
                methods: ['GET', 'POST']
            }
        });

        websocketManager.initialize(io);

        // Start real-time data service
        realTimeDataService.start();

        // Start external API services (if enabled)
        if (process.env.WEATHER_API_ENABLED === 'true') {
            weatherApiService.start();
        }

        if (process.env.WATER_LEVEL_API_ENABLED === 'true') {
            waterLevelApiService.start();
        }

        // Start sensor ingestion service (if enabled)
        if (process.env.SENSOR_INGESTION_ENABLED === 'true') {
            sensorIngestionService.start();
        }

        httpServer.listen(PORT, () => {
            logger.logInfo('Server running on http://localhost:' + PORT);
            logger.logInfo('Environment: ' + (process.env.NODE_ENV || 'development'));
            logger.logInfo('API: http://localhost:' + PORT + '/api');
            logger.logInfo(`Data source mode: ${process.env.DATA_SOURCE || 'simulation'}`);
            logger.logInfo(`Real-time updates: Enabled (${(parseInt(process.env.DATA_UPDATE_INTERVAL) || 30000) / 1000}s interval)`);
            logger.logInfo(`Weather API: ${process.env.WEATHER_API_ENABLED === 'true' ? 'Enabled' : 'Disabled'}`);
            logger.logInfo(`Water Level API: ${process.env.WATER_LEVEL_API_ENABLED === 'true' ? 'Enabled' : 'Disabled'}`);
            logger.logInfo(`Sensor Ingestion: ${process.env.SENSOR_INGESTION_ENABLED === 'true' ? 'Enabled' : 'Disabled'}`);
            logger.logInfo(`MQTT: ${process.env.MQTT_ENABLED === 'true' ? 'Enabled' : 'Disabled'}`);
        });

    } catch (error) {
        console.error('FATAL ERROR:', error.message);
        logger.logError('Failed to start server: ' + error.message);
        if (error.stack) {
            console.error(error.stack);
        }
        process.exit(1);
    }
}

startServer();

module.exports = app;