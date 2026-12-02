// Script to fetch complete dashboard data from database
require('dotenv').config({ path: './.env' });
const mysql = require('mysql2/promise');

async function fetchDashboardData() {
    let connection;
    
    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'floodmanagement',
        });

        console.log('✓ Connected to database\n');

        // 1. Get dashboard statistics
        const [stats] = await connection.query(`
            SELECT
                (SELECT COUNT(*) FROM incidents) as total_incidents,
                (SELECT COUNT(*) FROM alerts WHERE status IN ('Active', 'Acknowledged')) as active_alerts,
                (SELECT COUNT(*) FROM evacuation_centers) as evacuation_centers,
                (SELECT COUNT(*) FROM rescue_teams WHERE status = 'Active') as active_rescue_teams
        `);

        // 2. Get incidents by region
        const [incidentsByRegion] = await connection.query(`
            SELECT zone, COUNT(*) as incident_count
            FROM incidents
            GROUP BY zone
            ORDER BY incident_count DESC
        `);

        // 3. Get water levels by zone (latest per location)
        const [waterLevels] = await connection.query(`
            SELECT
                wl.zone,
                ml.location_name,
                wl.current_level,
                wl.threshold_level,
                wl.status,
                wl.trend,
                CASE
                    WHEN wl.current_level >= wl.threshold_level THEN 'CRITICAL'
                    WHEN wl.current_level >= wl.threshold_level * 0.8 THEN 'HIGH'
                    WHEN wl.current_level >= wl.threshold_level * 0.5 THEN 'MODERATE'
                    ELSE 'LOW'
                END as risk_display
            FROM water_levels wl
            LEFT JOIN map_locations ml ON wl.location_id = ml.id
            WHERE wl.id IN (
                SELECT MAX(id) FROM water_levels GROUP BY location_id
            )
            ORDER BY wl.current_level DESC
        `);

        // 4. Get recent incidents
        const [recentIncidents] = await connection.query(`
            SELECT
                i.id,
                i.location,
                i.type,
                i.priority,
                i.status,
                i.zone,
                i.description,
                i.reported_at
            FROM incidents i
            ORDER BY i.reported_at DESC
            LIMIT 10
        `);

        // 5. Get active alerts
        const [alerts] = await connection.query(`
            SELECT id, title, message, type, zone, status, created_at
            FROM alerts
            ORDER BY created_at DESC
            LIMIT 5
        `);

        // 6. Get evacuation centers
        const [evacCenters] = await connection.query(`
            SELECT
                name,
                zone,
                max_capacity,
                current_occupancy,
                status,
                ROUND((current_occupancy / max_capacity) * 100, 1) as occupancy_pct
            FROM evacuation_centers
            ORDER BY occupancy_pct DESC
            LIMIT 10
        `);

        // 7. Get rescue teams
        const [rescueTeams] = await connection.query(`
            SELECT
                team_name,
                zone,
                members_count,
                status,
                current_deployment
            FROM rescue_teams
            WHERE status = 'Active'
            ORDER BY zone
            LIMIT 10
        `);

        // Output as JSON
        const dashboardData = {
            stats: stats[0],
            incidentsByRegion: incidentsByRegion,
            waterLevels: waterLevels,
            recentIncidents: recentIncidents,
            alerts: alerts,
            evacuationCenters: evacCenters,
            rescueTeams: rescueTeams
        };
        
        console.log(JSON.stringify(dashboardData, null, 2));

    } catch (error) {
        console.error('Error:', error.message);
        console.error(error.stack);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

fetchDashboardData();
