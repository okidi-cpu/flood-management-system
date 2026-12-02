/**
 * server/controllers/dashboardController.js
 * Fetches real-time data for dashboard display
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');

class DashboardController {

    /**
     * Get comprehensive dashboard data
     * Returns alerts, incidents, water levels, risk zones, and statistics
     */
    static async getDashboardData(req, res) {
        try {
            // 1. Get active alerts (latest 5)
            const [alerts] = await pool.query(`
                SELECT 
                    a.id,
                    a.title,
                    a.message,
                    a.type,
                    a.zone,
                    a.status,
                    a.created_at,
                    u.username as created_by_name
                FROM alerts a
                LEFT JOIN users u ON u.id = a.created_by
                ORDER BY a.created_at DESC
                LIMIT 5
            `);

            // 2. Get incident reports (latest 5)
            const [incidents] = await pool.query(`
                SELECT 
                    i.id,
                    i.location,
                    i.type,
                    i.priority,
                    i.status,
                    i.description,
                    i.zone,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                ORDER BY i.reported_at DESC
                LIMIT 5
            `);

            // 3. Get latest water levels for all locations
            const [waterLevels] = await pool.query(`
                SELECT
                    wl.id,
                    wl.zone as location_name,
                    wl.current_level,
                    wl.threshold_level,
                    wl.status,
                    wl.trend,
                    wl.measured_at
                FROM water_levels wl
                WHERE wl.id IN (
                    SELECT MAX(id)
                    FROM water_levels
                    GROUP BY zone
                )
                ORDER BY wl.current_level DESC
            `);

            // 4. Get risk zones with statistics
            const [riskZones] = await pool.query(`
                SELECT 
                    rz.id,
                    rz.zone,
                    rz.risk_level,
                    rz.population_at_risk,
                    rz.description,
                    rz.latitude,
                    rz.longitude,
                    COUNT(DISTINCT i.id) as incident_count,
                    COUNT(DISTINCT a.id) as alert_count
                FROM risk_zones rz
                LEFT JOIN incidents i ON i.zone = rz.zone
                LEFT JOIN alerts a ON a.zone = rz.zone
                GROUP BY rz.id, rz.zone, rz.risk_level, rz.population_at_risk, 
                         rz.description, rz.latitude, rz.longitude
                ORDER BY FIELD(rz.risk_level, 'Critical', 'High', 'Moderate', 'Low')
            `);

            // 5. Get dashboard statistics
            const [stats] = await pool.query(`
                SELECT 
                    (SELECT COUNT(*) FROM incidents) as total_incidents,
                    (SELECT COUNT(*) FROM alerts WHERE status IN ('Active', 'Acknowledged')) as active_alerts,
                    (SELECT COUNT(*) FROM evacuation_centers) as evacuation_centers,
                    (SELECT COUNT(*) FROM rescue_teams WHERE status = 'Active') as active_rescue_teams,
                    (SELECT COUNT(*) FROM risk_zones WHERE risk_level = 'Critical') as critical_zones,
                    (SELECT COUNT(*) FROM risk_zones WHERE risk_level = 'High') as high_zones,
                    (SELECT COUNT(*) FROM risk_zones WHERE risk_level = 'Moderate') as moderate_zones,
                    (SELECT COUNT(*) FROM risk_zones WHERE risk_level = 'Low') as low_zones
            `);

            // 6. Get evacuation centers status
            const [evacuationCenters] = await pool.query(`
                SELECT 
                    id,
                    name,
                    zone,
                    max_capacity,
                    current_occupancy,
                    status,
                    ROUND((current_occupancy / max_capacity) * 100, 1) as occupancy_pct
                FROM evacuation_centers
                ORDER BY occupancy_pct DESC
                LIMIT 5
            `);

            // 7. Get rescue teams status
            const [rescueTeams] = await pool.query(`
                SELECT 
                    id,
                    team_name,
                    zone,
                    members_count,
                    status,
                    current_deployment
                FROM rescue_teams
                WHERE status = 'Active'
                ORDER BY zone
                LIMIT 5
            `);

            // Calculate risk zone percentages
            const totalZones = riskZones.length || 1;
            const riskStats = {
                low: Math.round((riskZones.filter(z => z.risk_level === 'Low').length / totalZones) * 100),
                moderate: Math.round((riskZones.filter(z => z.risk_level === 'Moderate').length / totalZones) * 100),
                high: Math.round((riskZones.filter(z => z.risk_level === 'High').length / totalZones) * 100),
                critical: Math.round((riskZones.filter(z => z.risk_level === 'Critical').length / totalZones) * 100)
            };

            res.json({
                success: true,
                data: {
                    alerts,
                    incidents,
                    waterLevels,
                    riskZones,
                    stats: stats[0],
                    evacuationCenters,
                    rescueTeams,
                    riskStats,
                    lastUpdated: new Date().toISOString()
                },
                message: 'Dashboard data retrieved successfully'
            });

        } catch (error) {
            logger.error('Error fetching dashboard data: ' + error.message);
            console.error('FULL ERROR:', error);
            res.status(500).json({
                success: false,
                message: 'Error fetching dashboard data',
                error: error.message
            });
        }
    }

    /**
     * Get incidents by region for chart
     */
    static async getIncidentsByRegion(req, res) {
        try {
            const [results] = await pool.query(`
                SELECT 
                    zone,
                    COUNT(*) as incident_count
                FROM incidents
                GROUP BY zone
                ORDER BY incident_count DESC
            `);

            res.json({
                success: true,
                data: results,
                message: 'Incidents by region retrieved successfully'
            });

        } catch (error) {
            logger.error('Error fetching incidents by region: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error fetching incidents by region',
                error: error.message
            });
        }
    }

    /**
     * Get water level trends for chart
     */
    static async getWaterLevelTrends(req, res) {
        try {
            const [results] = await pool.query(`
                SELECT
                    wl.zone as location_name,
                    wl.current_level,
                    wl.threshold_level,
                    wl.status,
                    wl.trend,
                    wl.measured_at
                FROM water_levels wl
                WHERE wl.id IN (
                    SELECT MAX(id)
                    FROM water_levels
                    GROUP BY zone
                )
                ORDER BY wl.current_level DESC
            `);

            res.json({
                success: true,
                data: results,
                message: 'Water level trends retrieved successfully'
            });

        } catch (error) {
            logger.error('Error fetching water level trends: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error fetching water level trends',
                error: error.message
            });
        }
    }
}

module.exports = DashboardController;
