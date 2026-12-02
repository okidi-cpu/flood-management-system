// server/utils/realTimeDataService.js - Real-time Data Service
// Supports multiple data sources: simulation, external APIs, and physical sensors

const database = require('../config/database');
const websocketManager = require('../utils/websocketManager');
const logger = require('./logger');

class RealTimeDataService {
    constructor() {
        this.intervalId = null;
        this.isRunning = false;
        this.updateInterval = parseInt(process.env.DATA_UPDATE_INTERVAL) || 30000; // 30 seconds default
        
        // Data source configuration
        this.dataSource = process.env.DATA_SOURCE || 'simulation'; // simulation | api | sensor | hybrid
        
        // Simulation mode locations (used when dataSource is 'simulation')
        this.locations = [
            { id: 1, name: 'Mathare', baseLevel: 8.0, threshold: 7.0, variability: 0.3 },
            { id: 2, name: 'Dandora', baseLevel: 7.0, threshold: 6.5, variability: 0.2 },
            { id: 3, name: 'Mukuru', baseLevel: 6.8, threshold: 6.5, variability: 0.25 },
            { id: 4, name: 'Kasarani', baseLevel: 5.2, threshold: 6.0, variability: 0.15 },
            { id: 5, name: 'Westlands', baseLevel: 3.5, threshold: 5.0, variability: 0.1 },
            { id: 6, name: 'Lavington', baseLevel: 2.8, threshold: 4.5, variability: 0.1 },
            { id: 7, name: 'Kayole', baseLevel: 6.5, threshold: 6.0, variability: 0.2 },
            { id: 8, name: 'Kariobangi', baseLevel: 6.2, threshold: 6.0, variability: 0.2 }
        ];
    }

    /**
     * Start real-time data service
     */
    start() {
        if (this.isRunning) {
            logger.warn('Real-time data service is already running');
            return;
        }

        this.isRunning = true;
        logger.info(`Starting real-time data service (Mode: ${this.dataSource})`);

        // Update data immediately
        this.updateData();

        // Then update at regular intervals
        this.intervalId = setInterval(() => {
            this.updateData();
        }, this.updateInterval);
    }

    /**
     * Stop real-time data service
     */
    stop() {
        if (!this.isRunning) {
            return;
        }

        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        this.isRunning = false;
        logger.info('Real-time data service stopped');
    }

    /**
     * Update data based on configured data source
     */
    async updateData() {
        try {
            if (this.dataSource === 'simulation') {
                await this.updateSimulationData();
            } else if (this.dataSource === 'hybrid') {
                // Hybrid: try real sources first, fall back to simulation
                const hasRealData = await this.updateFromRealSources();
                if (!hasRealData) {
                    await this.updateSimulationData();
                }
            }
            // For 'api' and 'sensor' modes, external services handle updates

            // Broadcast dashboard update regardless of mode
            if (websocketManager && websocketManager.io) {
                const dashboardData = await this.getDashboardSummary();
                websocketManager.broadcastDashboardUpdate(dashboardData);
            }
        } catch (error) {
            logger.error('Error updating data:', error);
        }
    }

    /**
     * Update data from real sources (APIs and sensors)
     * Returns true if successful, false if should fall back to simulation
     */
    async updateFromRealSources() {
        try {
            // Check if we have recent data from external services
            // The actual data is pushed by weatherApiService and waterLevelApiService
            // This method just ensures we have recent data
            
            const query = `
                SELECT COUNT(*) as recent_count 
                FROM water_levels 
                WHERE measured_at >= DATE_SUB(NOW(), INTERVAL ? SECOND)
                AND data_source != 'simulation'
            `;
            
            const [results] = await database.pool.query(query, [this.updateInterval / 1000]);
            const recentCount = results[0]?.recent_count || 0;
            
            return recentCount > 0;
        } catch (error) {
            logger.error('Error checking for real data:', error);
            return false;
        }
    }

    /**
     * Update sensor data for all locations (simulation mode)
     */
    async updateSimulationData() {
        try {
            logger.debug('Updating simulation data for all locations');

            for (const location of this.locations) {
                await this.simulateSensorReading(location);
            }
        } catch (error) {
            logger.error('Error updating simulation data:', error);
        }
    }

    /**
     * Simulate a sensor reading for a location
     */
    async simulateSensorReading(location) {
        try {
            // Generate realistic variation
            const variation = (Math.random() - 0.5) * 2 * location.variability;
            const newLevel = Math.max(0, location.baseLevel + variation);

            // Determine status based on level vs threshold
            const status = newLevel >= location.threshold ? 'Critical' :
                          newLevel >= location.threshold * 0.85 ? 'High' :
                          newLevel >= location.threshold * 0.6 ? 'Moderate' : 'Low';

            // Ensure data_source column exists
            await this.ensureDataSourceColumn();

            // Insert into database
            await database.pool.query(
                `INSERT INTO water_levels (location_id, zone, current_level, threshold_level, status, data_source, confidence_score, measured_at)
                 VALUES (?, ?, ?, ?, ?, 'simulation', 0.50, NOW())`,
                [location.id, location.name, newLevel, location.threshold, status]
            );

            // Broadcast real-time update
            if (websocketManager && websocketManager.io) {
                const waterLevelData = {
                    location_id: location.id,
                    location_name: location.name,
                    water_level: parseFloat(newLevel.toFixed(2)),
                    threshold_level: location.threshold,
                    status: status,
                    data_source: 'simulation',
                    recorded_at: new Date()
                };

                websocketManager.broadcastWaterLevelUpdate(waterLevelData);

                // Broadcast flood risk update if status is critical or high
                if (status === 'Critical' || status === 'High') {
                    websocketManager.broadcastFloodRiskUpdate({
                        location_id: location.id,
                        location_name: location.name,
                        risk_level: status,
                        water_level: parseFloat(newLevel.toFixed(2)),
                        data_source: 'simulation',
                        timestamp: new Date()
                    });

                    // Also broadcast as an alert for critical situations
                    if (status === 'Critical') {
                        websocketManager.broadcastAlert({
                            alert_id: `AUTO-${Date.now()}`,
                            title: `🚨 Critical Water Level - ${location.name}`,
                            message: `Water level at ${location.name} has reached ${newLevel.toFixed(2)}m (threshold: ${location.threshold}m). Data source: Simulation.`,
                            type: 'Critical',
                            zone: location.name,
                            status: 'Active',
                            created_at: new Date()
                        });
                    }
                }
            }

            logger.debug(`Simulation data updated for ${location.name}: ${newLevel.toFixed(2)}m (${status})`);
        } catch (error) {
            logger.error(`Error simulating sensor reading for ${location.name}: ${error.message}`);
            logger.error(`Stack trace: ${error.stack}`);
        }
    }

    /**
     * Ensure data_source column exists in water_levels table
     */
    async ensureDataSourceColumn() {
        try {
            await database.pool.query(`
                ALTER TABLE water_levels 
                ADD COLUMN data_source VARCHAR(50) DEFAULT 'simulation'
                AFTER risk_level
            `);
        } catch (error) {
            // Column might already exist
            if (!error.message.includes('Duplicate column')) {
                logger.debug('data_source column already exists or error:', error.message);
            }
        }

        try {
            await database.pool.query(`
                ALTER TABLE water_levels 
                ADD COLUMN confidence_score DECIMAL(3, 2) DEFAULT 0.50
                AFTER data_source
            `);
        } catch (error) {
            if (!error.message.includes('Duplicate column')) {
                logger.debug('confidence_score column already exists or error:', error.message);
            }
        }
    }

    /**
     * Get dashboard summary data
     */
  /**
 * Get dashboard summary data
 */
async getDashboardSummary() {
    try {
        const query = `
            SELECT
                COUNT(DISTINCT wl.location_id) as total_locations,
                AVG(wl.current_level) as avg_level,
                MAX(wl.current_level) as max_level,
                COUNT(CASE WHEN wl.status = 'Critical' THEN 1 END) as critical_count,
                COUNT(CASE WHEN wl.status = 'High' THEN 1 END) as high_count,
                COUNT(CASE WHEN wl.data_source = 'sensor' THEN 1 END) as sensor_count,
                COUNT(CASE WHEN wl.data_source = 'api' THEN 1 END) as api_count,
                COUNT(CASE WHEN wl.data_source = 'simulation' THEN 1 END) as simulation_count
            FROM water_levels wl
            INNER JOIN (
                SELECT location_id, MAX(measured_at) as max_time
                FROM water_levels
                WHERE measured_at IS NOT NULL
                GROUP BY location_id
            ) latest ON wl.location_id = latest.location_id
                AND wl.measured_at = latest.max_time
        `;

        const [results] = await database.pool.query(query);
        const stats = results[0];

        // Safe number conversion function
        const safeFloat = (value, defaultValue = 0) => {
            if (value === null || value === undefined) return defaultValue;
            const num = parseFloat(value);
            return isNaN(num) ? defaultValue : num;
        };

        const safeInt = (value, defaultValue = 0) => {
            if (value === null || value === undefined) return defaultValue;
            const num = parseInt(value);
            return isNaN(num) ? defaultValue : num;
        };

        return {
            total_locations: safeInt(stats.total_locations),
            average_water_level: safeFloat(safeFloat(stats.avg_level).toFixed(2)),
            max_water_level: safeFloat(safeFloat(stats.max_level).toFixed(2)),
            critical_locations: safeInt(stats.critical_count),
            high_risk_locations: safeInt(stats.high_count),
            data_sources: {
                sensor: safeInt(stats.sensor_count),
                api: safeInt(stats.api_count),
                simulation: safeInt(stats.simulation_count)
            },
            timestamp: new Date()
        };
    } catch (error) {
        logger.error('Error getting dashboard summary:', error);
        return {
            total_locations: 0,
            average_water_level: 0,
            max_water_level: 0,
            critical_locations: 0,
            high_risk_locations: 0,
            data_sources: {
                sensor: 0,
                api: 0,
                simulation: 0
            },
            timestamp: new Date()
        };
    }
}

    /**
     * Set update interval
     */
    setInterval(milliseconds) {
        this.updateInterval = milliseconds;
        logger.info(`Real-time data update interval set to ${milliseconds}ms`);

        // Restart with new interval if currently running
        if (this.isRunning) {
            this.stop();
            this.start();
        }
    }

    /**
     * Get service status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            updateInterval: this.updateInterval,
            dataSource: this.dataSource,
            monitoredLocations: this.locations.length,
            timestamp: new Date()
        };
    }

    /**
     * Get monitored locations
     */
    getLocations() {
        return this.locations;
    }
}

// Export singleton instance
const realTimeDataService = new RealTimeDataService();

// Auto-start the service when the module is loaded
// This ensures real-time updates begin as soon as the server starts
setTimeout(() => {
    if (process.env.NODE_ENV !== 'test') {
        realTimeDataService.start();
        logger.info(`Real-time data service auto-started (Mode: ${process.env.DATA_SOURCE || 'simulation'})`);
    }
}, 5000); // Start after 5 seconds to allow server to fully initialize

module.exports = realTimeDataService;
