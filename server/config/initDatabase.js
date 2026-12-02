// server/config/initDatabase.js - Database Initialization Script
// Run this script to create the necessary tables for the Flood Management System

require('dotenv').config();
const mysql = require('mysql2/promise');
const path = require('path');

async function initializeDatabase() {
    let connection;
    
    try {
        console.log('Connecting to MySQL server...');
        
        // Connect without specifying database
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || ''
        });
        
        console.log('Connected to MySQL server');
        
        // Create database if it doesn't exist
        const dbName = process.env.DB_NAME || 'floodmanagement';
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
        console.log(`Database '${dbName}' created or already exists`);
        
        // Use the database
        await connection.query(`USE \`${dbName}\``);
        console.log(`Using database '${dbName}'`);
        
        // Create map_locations table
        console.log('Creating map_locations table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS map_locations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                location_name VARCHAR(100) NOT NULL UNIQUE,
                latitude DECIMAL(10, 8),
                longitude DECIMAL(11, 8),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('map_locations table created');
        
        // Create water_levels table
        console.log('Creating water_levels table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS water_levels (
                id INT AUTO_INCREMENT PRIMARY KEY,
                location_id INT,
                zone VARCHAR(100) DEFAULT NULL,
                water_level DECIMAL(10, 2),
                current_level DECIMAL(10, 2),
                threshold_level DECIMAL(10, 2) DEFAULT 5.0,
                status ENUM('Low', 'Moderate', 'High', 'Critical') DEFAULT 'Low',
                risk_level ENUM('Low', 'Medium', 'High', 'Critical'),
                recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                measured_at TIMESTAMP DEFAULT NULL,
                recorded_by INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_location_id (location_id),
                INDEX idx_recorded_at (recorded_at),
                INDEX idx_status (status),
                FOREIGN KEY (location_id) REFERENCES map_locations(id) ON DELETE SET NULL
            )
        `);
        console.log('water_levels table created');
        
        // Create users table
        console.log('Creating users table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(50) NOT NULL UNIQUE,
                email VARCHAR(100) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                full_name VARCHAR(100),
                role ENUM('Administrator', 'System Operator', 'Emergency Responder', 'Viewer') DEFAULT 'Viewer',
                status ENUM('active', 'inactive', 'suspended') DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log('users table created');
        
        // Create alerts table
        console.log('Creating alerts table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS alerts (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(200) NOT NULL,
                message TEXT,
                type ENUM('Low', 'Medium', 'High', 'Critical') DEFAULT 'Low',
                zone VARCHAR(100),
                location_id INT,
                status ENUM('Active', 'Acknowledged', 'Resolved', 'Closed') DEFAULT 'Active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                resolved_at TIMESTAMP NULL,
                created_by INT,
                INDEX idx_status (status),
                INDEX idx_type (type),
                FOREIGN KEY (location_id) REFERENCES map_locations(id) ON DELETE SET NULL
            )
        `);
        console.log('alerts table created');
        
        // Create incidents table
        console.log('Creating incidents table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS incidents (
                id INT AUTO_INCREMENT PRIMARY KEY,
                incident_id VARCHAR(50) UNIQUE NOT NULL,
                title VARCHAR(200) NOT NULL,
                description TEXT,
                location VARCHAR(200),
                zone VARCHAR(100),
                type VARCHAR(100),
                priority ENUM('Low', 'Medium', 'High', 'Critical') DEFAULT 'Medium',
                status ENUM('Open', 'In Progress', 'Resolved', 'Closed') DEFAULT 'Open',
                severity ENUM('Low', 'Medium', 'High', 'Critical') DEFAULT 'Low',
                water_level DECIMAL(10, 2),
                reported_by INT,
                assigned_to INT,
                resolved_by INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                resolved_at TIMESTAMP NULL,
                reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_incident_id (incident_id),
                INDEX idx_status (status),
                INDEX idx_severity (severity),
                INDEX idx_priority (priority),
                INDEX idx_zone (zone),
                FOREIGN KEY (location_id) REFERENCES map_locations(id) ON DELETE SET NULL,
                FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
            )
        `);
        console.log('incidents table created');
        
        // Create activity_logs table
        console.log('Creating activity_logs table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT,
                action VARCHAR(50) NOT NULL,
                entity_type VARCHAR(50),
                entity_id INT,
                description TEXT,
                ip_address VARCHAR(45),
                user_agent TEXT,
                status ENUM('success', 'failure') DEFAULT 'success',
                old_values JSON,
                new_values JSON,
                metadata JSON,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_user_id (user_id),
                INDEX idx_action (action),
                INDEX idx_created_at (created_at)
            )
        `);
        console.log('activity_logs table created');
        
        // Create evacuation_centers table
        console.log('Creating evacuation_centers table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS evacuation_centers (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                zone VARCHAR(100),
                max_capacity INT DEFAULT 0,
                current_occupancy INT DEFAULT 0,
                status ENUM('Active', 'Inactive', 'Full', 'Closed') DEFAULT 'Active',
                contact_person VARCHAR(100),
                phone VARCHAR(20),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log('evacuation_centers table created');
        
        // Create rescue_teams table
        console.log('Creating rescue_teams table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS rescue_teams (
                id INT AUTO_INCREMENT PRIMARY KEY,
                team_name VARCHAR(200) NOT NULL,
                zone VARCHAR(100),
                members_count INT DEFAULT 0,
                status ENUM('Active', 'Inactive', 'Deployed', 'Standby') DEFAULT 'Active',
                current_deployment VARCHAR(200),
                equipment TEXT,
                leader_id INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE SET NULL
            )
        `);
        console.log('rescue_teams table created');
        
        // Insert default locations
        console.log('Inserting default locations...');
        const locations = [
            { name: 'Mathare', lat: -1.2167, lng: 36.8167 },
            { name: 'Dandora', lat: -1.2500, lng: 36.8833 },
            { name: 'Mukuru', lat: -1.3167, lng: 36.8500 },
            { name: 'Kasarani', lat: -1.2167, lng: 36.9000 },
            { name: 'Westlands', lat: -1.2667, lng: 36.8000 },
            { name: 'Lavington', lat: -1.2833, lng: 36.7833 },
            { name: 'Kayole', lat: -1.2833, lng: 36.8833 },
            { name: 'Kariobangi', lat: -1.2333, lng: 36.8667 }
        ];
        
        for (const loc of locations) {
            await connection.query(`
                INSERT IGNORE INTO map_locations (location_name, latitude, longitude)
                VALUES (?, ?, ?)
            `, [loc.name, loc.lat, loc.lng]);
        }
        console.log('Default locations inserted');
        
        console.log('\n========================================');
        console.log('Database initialization completed!');
        console.log('========================================');
        console.log(`Database: ${dbName}`);
        console.log(`Tables created:`);
        console.log(`  - map_locations`);
        console.log(`  - water_levels`);
        console.log(`  - users (Administrator, System Operator, Emergency Responder, Viewer)`);
        console.log(`  - alerts (managed by System Operator+)`);
        console.log(`  - incidents (managed by Emergency Responder+)`);
        console.log(`  - activity_logs`);
        console.log(`  - evacuation_centers (managed by System Operator+)`);
        console.log(`  - rescue_teams (managed by System Operator+)`);
        console.log(`Default locations: ${locations.length}`);
        console.log('========================================\n');
        
    } catch (error) {
        console.error('Database initialization failed:', error.message);
        console.error(error.stack);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

// Run initialization
initializeDatabase();
