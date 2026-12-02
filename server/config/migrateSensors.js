// server/config/migrateSensors.js - Database Migration for Sensor Tables
// Run this script to add sensor-related tables to the database

require('dotenv').config();
const mysql = require('mysql2/promise');
const path = require('path');

async function migrateSensors() {
    let connection;

    try {
        console.log('Connecting to MySQL server...');

        // Connect without specifying database
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'floodmanagement'
        });

        console.log('Connected to MySQL server');
        console.log(`Using database: ${process.env.DB_NAME || 'floodmanagement'}`);

        // Create sensors table
        console.log('\nCreating sensors table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS sensors (
                id INT AUTO_INCREMENT PRIMARY KEY,
                sensor_id VARCHAR(100) UNIQUE NOT NULL,
                sensor_name VARCHAR(200) NOT NULL,
                sensor_type ENUM('ultrasonic', 'pressure', 'rain_gauge', 'flow_meter', 'temperature', 'humidity', 'combined') NOT NULL,
                location_id INT,
                zone VARCHAR(100),
                latitude DECIMAL(10, 8),
                longitude DECIMAL(11, 8),
                installation_date DATE,
                last_calibration DATE,
                calibration_due DATE,
                status ENUM('active', 'inactive', 'maintenance', 'offline', 'decommissioned') DEFAULT 'inactive',
                firmware_version VARCHAR(50),
                hardware_model VARCHAR(100),
                manufacturer VARCHAR(100),
                serial_number VARCHAR(100),
                communication_protocol ENUM('mqtt', 'http', 'lora', 'cellular', 'wifi') DEFAULT 'mqtt',
                battery_level DECIMAL(5, 2),
                signal_strength INT,
                metadata JSON,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_sensor_id (sensor_id),
                INDEX idx_sensor_type (sensor_type),
                INDEX idx_location_id (location_id),
                INDEX idx_zone (zone),
                INDEX idx_status (status),
                FOREIGN KEY (location_id) REFERENCES map_locations(id) ON DELETE SET NULL
            )
        `);
        console.log('✓ sensors table created');

        // Create sensor_readings table
        console.log('\nCreating sensor_readings table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS sensor_readings (
                id INT AUTO_INCREMENT PRIMARY KEY,
                sensor_id INT,
                sensor_uuid VARCHAR(100),
                reading_value DECIMAL(10, 4) NOT NULL,
                reading_type VARCHAR(50) NOT NULL,
                unit VARCHAR(20) NOT NULL,
                quality_score DECIMAL(3, 2) DEFAULT 1.00,
                is_valid BOOLEAN DEFAULT TRUE,
                validation_notes TEXT,
                raw_value DECIMAL(10, 4),
                calibrated_value DECIMAL(10, 4),
                latitude DECIMAL(10, 8),
                longitude DECIMAL(11, 8),
                battery_level DECIMAL(5, 2),
                signal_strength INT,
                temperature DECIMAL(5, 2),
                metadata JSON,
                recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_sensor_id (sensor_id),
                INDEX idx_sensor_uuid (sensor_uuid),
                INDEX idx_reading_type (reading_type),
                INDEX idx_recorded_at (recorded_at),
                INDEX idx_is_valid (is_valid),
                FOREIGN KEY (sensor_id) REFERENCES sensors(id) ON DELETE CASCADE
            )
        `);
        console.log('✓ sensor_readings table created');

        // Add data_source column to water_levels if not exists
        console.log('\nAdding data_source column to water_levels...');
        try {
            await connection.query(`
                ALTER TABLE water_levels 
                ADD COLUMN data_source VARCHAR(50) DEFAULT 'simulation'
                AFTER risk_level
            `);
            console.log('✓ data_source column added to water_levels');
        } catch (error) {
            if (error.code === 'ER_DUP_FIELDNAME') {
                console.log('ⓘ data_source column already exists in water_levels');
            } else {
                throw error;
            }
        }

        // Add confidence_score column to water_levels if not exists
        console.log('\nAdding confidence_score column to water_levels...');
        try {
            await connection.query(`
                ALTER TABLE water_levels 
                ADD COLUMN confidence_score DECIMAL(3, 2) DEFAULT 0.50
                AFTER data_source
            `);
            console.log('✓ confidence_score column added to water_levels');
        } catch (error) {
            if (error.code === 'ER_DUP_FIELDNAME') {
                console.log('ⓘ confidence_score column already exists in water_levels');
            } else {
                throw error;
            }
        }

        // Add measured_at index for performance
        console.log('\nAdding measured_at index to water_levels...');
        try {
            await connection.query(`
                ALTER TABLE water_levels 
                ADD INDEX idx_measured_at (measured_at)
            `);
            console.log('✓ measured_at index added to water_levels');
        } catch (error) {
            if (error.code === 'ER_DUP_KEY') {
                console.log('ⓘ measured_at index already exists on water_levels');
            } else {
                throw error;
            }
        }

        // Insert sample sensor records
        console.log('\nInserting sample sensor records...');
        const sampleSensors = [
            {
                sensor_id: 'SENSOR-WL-001',
                sensor_name: 'Mathare Water Level Sensor',
                sensor_type: 'ultrasonic',
                zone: 'Mathare',
                location_id: 1,
                latitude: -1.2167,
                longitude: 36.8167,
                status: 'active',
                communication_protocol: 'mqtt',
                installation_date: '2026-01-15',
                manufacturer: 'Generic',
                hardware_model: 'HC-SR04'
            },
            {
                sensor_id: 'SENSOR-WL-002',
                sensor_name: 'Dandora Water Level Sensor',
                sensor_type: 'ultrasonic',
                zone: 'Dandora',
                location_id: 2,
                latitude: -1.2500,
                longitude: 36.8833,
                status: 'active',
                communication_protocol: 'mqtt',
                installation_date: '2026-01-15',
                manufacturer: 'Generic',
                hardware_model: 'HC-SR04'
            },
            {
                sensor_id: 'SENSOR-RG-001',
                sensor_name: 'Mathare Rain Gauge',
                sensor_type: 'rain_gauge',
                zone: 'Mathare',
                location_id: 1,
                latitude: -1.2167,
                longitude: 36.8167,
                status: 'active',
                communication_protocol: 'mqtt',
                installation_date: '2026-01-15',
                manufacturer: 'Generic',
                hardware_model: 'Tipping Bucket'
            },
            {
                sensor_id: 'SENSOR-FM-001',
                sensor_name: 'Mathare Flow Meter',
                sensor_type: 'flow_meter',
                zone: 'Mathare',
                location_id: 1,
                latitude: -1.2167,
                longitude: 36.8167,
                status: 'active',
                communication_protocol: 'http',
                installation_date: '2026-01-15',
                manufacturer: 'Generic',
                hardware_model: 'Electromagnetic'
            }
        ];

        for (const sensor of sampleSensors) {
            await connection.query(`
                INSERT IGNORE INTO sensors 
                (sensor_id, sensor_name, sensor_type, zone, location_id, latitude, longitude, 
                 status, communication_protocol, installation_date, manufacturer, hardware_model)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                sensor.sensor_id,
                sensor.sensor_name,
                sensor.sensor_type,
                sensor.zone,
                sensor.location_id,
                sensor.latitude,
                sensor.longitude,
                sensor.status,
                sensor.communication_protocol,
                sensor.installation_date,
                sensor.manufacturer,
                sensor.hardware_model
            ]);
        }
        console.log(`✓ ${sampleSensors.length} sample sensors inserted`);

        console.log('\n========================================');
        console.log('Sensor database migration completed!');
        console.log('========================================');
        console.log('Tables created/updated:');
        console.log('  ✓ sensors');
        console.log('  ✓ sensor_readings');
        console.log('  ✓ water_levels (enhanced with data_source, confidence_score)');
        console.log('\nSample sensors inserted: 4');
        console.log('========================================\n');

    } catch (error) {
        console.error('\n✗ Database migration failed:', error.message);
        console.error(error.stack);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
            console.log('Database connection closed');
        }
    }
}

// Run migration
migrateSensors();
