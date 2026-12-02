/**
 * server/utils/seedDatabase.js
 * Seed database with data from JSON files
 *
 * This script populates the database with data from seed-data JSON files.
 * Edit the JSON files in the seed-data/ directory to customize the data.
 */

require('dotenv').config();
const { pool } = require('../config/database');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════════════════════════
// LOAD DATA FROM JSON FILES
// ═══════════════════════════════════════════════════════════════

const seedDataDir = path.join(__dirname, '..', '..', 'seed-data');

function loadJsonFile(filename) {
    try {
        const filePath = path.join(seedDataDir, filename);
        const data = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.warn(`⚠️  Could not load ${filename}: ${error.message}`);
        return [];
    }
}

// Load all data from JSON files
const riskZones = loadJsonFile('risk-zones.json');
const waterLevels = loadJsonFile('water-levels.json');
const alerts = loadJsonFile('alerts.json');
const incidents = loadJsonFile('incidents.json');
const evacuationCenters = loadJsonFile('evacuation-centers.json');
const rescueTeams = loadJsonFile('rescue-teams.json');
const weatherData = loadJsonFile('weather-data.json');
const communityFeedback = loadJsonFile('community-feedback.json');

// ═══════════════════════════════════════════════════════════════
// SEED FUNCTIONS
// ═══════════════════════════════════════════════════════════════

async function clearExistingData() {
    console.log('🗑️  Clearing existing data...');
    
    const tables = [
        'community_feedback',
        'weather_data',
        'rescue_teams',
        'evacuation_centers',
        'water_levels',
        'incidents',
        'alerts',
        'risk_zones'
    ];
    
    for (const table of tables) {
        try {
            await pool.query(`DELETE FROM ${table}`);
            console.log(`   ✓ Cleared ${table}`);
        } catch (error) {
            console.log(`   ⚠ Table ${table} may not exist or is already empty`);
        }
    }
    
    // Reset auto-increment
    for (const table of tables) {
        try {
            await pool.query(`ALTER TABLE ${table} AUTO_INCREMENT = 1`);
        } catch (error) {
            // Ignore errors for tables without auto-increment
        }
    }
}

async function seedRiskZones() {
    console.log('📍 Seeding risk zones...');
    
    for (const zone of riskZones) {
        await pool.query(`
            INSERT INTO risk_zones (zone, risk_level, population_at_risk, description, latitude, longitude, created_at)
            VALUES (?, ?, ?, ?, ?, ?, NOW())
        `, [zone.zone, zone.risk_level, zone.population_at_risk, zone.description, zone.latitude, zone.longitude]);
    }
    
    console.log(`   ✓ Inserted ${riskZones.length} risk zones`);
}

async function seedWaterLevels() {
    console.log('💧 Seeding water levels...');
    
    for (const wl of waterLevels) {
        await pool.query(`
            INSERT INTO water_levels (zone, current_level, threshold_level, status, trend, measured_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        `, [wl.zone, wl.current_level, wl.threshold_level, wl.status, wl.trend]);
    }
    
    console.log(`   ✓ Inserted ${waterLevels.length} water level readings`);
}

async function seedAlerts(userId = 1) {
    console.log('🚨 Seeding alerts...');

    for (const alert of alerts) {
        const alertId = `ALT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
        await pool.query(`
            INSERT INTO alerts (alert_id, title, message, type, zone, status, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
        `, [alertId, alert.title, alert.message, alert.type, alert.zone, alert.status, userId]);
    }

    console.log(`   ✓ Inserted ${alerts.length} alerts`);
}

async function seedIncidents(userId = 1) {
    console.log('📋 Seeding incidents...');

    for (const incident of incidents) {
        const incidentId = `INC-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
        await pool.query(`
            INSERT INTO incidents (incident_id, location, zone, type, priority, status, description, reported_by, reported_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [incidentId, incident.location, incident.zone, incident.type, incident.priority, incident.status, incident.description, userId]);
    }

    console.log(`   ✓ Inserted ${incidents.length} incidents`);
}

async function seedEvacuationCenters() {
    console.log('🛡️  Seeding evacuation centers...');

    for (const center of evacuationCenters) {
        const centerId = `EC-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
        await pool.query(`
            INSERT INTO evacuation_centers (center_id, name, zone, max_capacity, current_occupancy, status, contact_person, phone, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [centerId, center.name, center.zone, center.max_capacity, center.current_occupancy, center.status, center.contact_person, center.phone]);
    }

    console.log(`   ✓ Inserted ${evacuationCenters.length} evacuation centers`);
}

async function seedRescueTeams(userId = 1) {
    console.log('👥 Seeding rescue teams...');

    for (const team of rescueTeams) {
        await pool.query(`
            INSERT INTO rescue_teams (team_name, zone, members_count, status, current_deployment, leader_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, NOW())
        `, [team.team_name, team.zone, team.members_count, team.status, team.current_deployment, userId]);
    }

    console.log(`   ✓ Inserted ${rescueTeams.length} rescue teams`);
}

async function seedWeatherData() {
    console.log('🌤️  Seeding weather data...');

    for (const weather of weatherData) {
        await pool.query(`
            INSERT INTO weather_data (zone, temperature, rainfall, humidity, weather_condition, measured_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        `, [weather.zone, weather.temperature, weather.rainfall, weather.humidity, weather.weather_condition]);
    }

    console.log(`   ✓ Inserted ${weatherData.length} weather records`);
}

async function seedCommunityFeedback(userId = 1) {
    console.log('💬 Seeding community feedback...');

    for (const feedback of communityFeedback) {
        const feedbackId = `FB-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`.toUpperCase();
        await pool.query(`
            INSERT INTO community_feedback (feedback_id, user_name, zone, message, created_at)
            VALUES (?, ?, ?, ?, NOW())
        `, [feedbackId, feedback.user_name, feedback.zone, feedback.message]);
    }

    console.log(`   ✓ Inserted ${communityFeedback.length} feedback entries`);
}

async function getOrCreateSystemUser() {
    console.log('👤 Getting system user...');

    // Try to find admin user
    const [users] = await pool.query("SELECT id FROM users WHERE username = 'admin' LIMIT 1");

    if (users.length > 0) {
        console.log(`   ✓ Found admin user (ID: ${users[0].id})`);
        return users[0].id;
    }

    // Create system user with environment variable password
    const adminPassword = process.env.ADMIN_PASSWORD || 'changeme123';
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    const [result] = await pool.query(`
        INSERT INTO users (username, email, password, full_name, role, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, ['system_admin', 'system@flood.gov', hashedPassword, 'System Administrator', 'Administrator', 'Active']);

    console.log(`   ✓ Created system user (ID: ${result.insertId})`);
    return result.insertId;
}

async function runSeed() {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║   🌊 FLOOD MANAGEMENT SYSTEM - DATABASE SEEDER      ║');
    console.log('╚════════════════════════════════════════════════════════╝\n');
    
    try {
        // Test connection
        console.log('🔌 Testing database connection...');
        const [rows] = await pool.query('SELECT 1 as test');
        console.log('   ✓ Database connected\n');
        
        // Get or create system user
        const userId = await getOrCreateSystemUser();
        
        // Clear existing data
        await clearExistingData();
        console.log('');
        
        // Seed all tables
        await seedRiskZones();
        await seedWaterLevels();
        await seedAlerts(userId);
        await seedIncidents(userId);
        await seedEvacuationCenters();
        await seedRescueTeams(userId);
        await seedWeatherData();
        await seedCommunityFeedback(userId);
        
        console.log('\n╔════════════════════════════════════════════════════════╗');
        console.log('║   ✅ DATABASE SEEDED SUCCESSFULLY!                  ║');
        console.log('╚════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 Summary:');
        console.log(`   • ${riskZones.length} Risk Zones`);
        console.log(`   • ${waterLevels.length} Water Level Readings`);
        console.log(`   • ${alerts.length} Alerts`);
        console.log(`   • ${incidents.length} Incidents`);
        console.log(`   • ${evacuationCenters.length} Evacuation Centers`);
        console.log(`   • ${rescueTeams.length} Rescue Teams`);
        console.log(`   • ${weatherData.length} Weather Records`);
        console.log(`   • ${communityFeedback.length} Community Feedback\n`);
        
        console.log('📝 You can now generate reports using the seeded data!\n');
        
        process.exit(0);
        
    } catch (error) {
        console.error('\n❌ SEED ERROR:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the seed
runSeed();

module.exports = { runSeed };
