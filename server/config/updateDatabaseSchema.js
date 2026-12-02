// server/config/updateDatabaseSchema.js
// Run this script to update existing database tables with new fields

require('dotenv').config();
const mysql = require('mysql2/promise');

async function updateDatabaseSchema() {
    let connection;

    try {
        console.log('Connecting to MySQL server...');

        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || ''
        });

        console.log('Connected to MySQL server');

        const dbName = process.env.DB_NAME || 'floodmanagement';
        await connection.query(`USE \`${dbName}\``);
        console.log(`Using database '${dbName}'`);

        // Check if incidents table has incident_id column
        console.log('Updating incidents table...');
        try {
            // Check and add columns one by one since MySQL doesn't support IF NOT EXISTS in ALTER TABLE
            const columnsToAdd = [
                { name: 'incident_id', sql: 'ALTER TABLE incidents ADD COLUMN incident_id VARCHAR(50) UNIQUE AFTER id' },
                { name: 'title', sql: 'ALTER TABLE incidents ADD COLUMN title VARCHAR(200) AFTER incident_id' },
                { name: 'type', sql: 'ALTER TABLE incidents ADD COLUMN type VARCHAR(100) AFTER zone' },
                { name: 'priority', sql: 'ALTER TABLE incidents ADD COLUMN priority ENUM(\'Low\', \'Medium\', \'High\', \'Critical\') DEFAULT \'Medium\' AFTER type' },
                { name: 'water_level', sql: 'ALTER TABLE incidents ADD COLUMN water_level DECIMAL(10, 2) AFTER severity' },
                { name: 'resolved_by', sql: 'ALTER TABLE incidents ADD COLUMN resolved_by INT AFTER assigned_to' },
                { name: 'reported_at', sql: 'ALTER TABLE incidents ADD COLUMN reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER resolved_at' }
            ];

            for (const col of columnsToAdd) {
                try {
                    await connection.query(col.sql);
                    console.log(`Added ${col.name} column`);
                } catch (error) {
                    console.log(`Note: ${col.name} column may already exist`);
                }
            }
            console.log('incidents table updated successfully');
        } catch (error) {
            console.log('Note: incidents table update issue:', error.message);
        }

        // Update users table role ENUM
        console.log('Updating users table...');
        try {
            // Add full_name column if it doesn't exist
            await connection.query(`
                ALTER TABLE users
                ADD COLUMN full_name VARCHAR(100) AFTER password
            `);
            console.log('Added full_name column');
        } catch (error) {
            console.log('Note: full_name column may already exist:', error.message);
        }

        try {
            // Add status column if it doesn't exist
            await connection.query(`
                ALTER TABLE users
                ADD COLUMN status ENUM('active', 'inactive', 'suspended') DEFAULT 'active' AFTER role
            `);
            console.log('Added status column');
        } catch (error) {
            console.log('Note: status column may already exist:', error.message);
        }

        try {
            // Rename password_hash to password if needed
            await connection.query(`
                ALTER TABLE users
                CHANGE COLUMN password_hash password VARCHAR(255) NOT NULL
            `);
            console.log('Renamed password_hash to password');
        } catch (error) {
            console.log('Note: password column may already be correct:', error.message);
        }

        try {
            await connection.query(`
                ALTER TABLE users
                MODIFY COLUMN role ENUM('Administrator', 'System Operator', 'Emergency Responder', 'Viewer') DEFAULT 'Viewer'
            `);
            console.log('users table role ENUM updated');
        } catch (error) {
            console.log('Note: Role ENUM may already be correct:', error.message);
        }

        // Create evacuation_centers table if not exists
        console.log('Creating evacuation_centers table...');
        try {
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
            console.log('evacuation_centers table created/verified');
        } catch (error) {
            console.log('Note: evacuation_centers table may already exist:', error.message);
        }

        // Create rescue_teams table if not exists
        console.log('Creating rescue_teams table...');
        try {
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
            console.log('rescue_teams table created/verified');
        } catch (error) {
            console.log('Note: rescue_teams table may already exist:', error.message);
        }

        console.log('\n========================================');
        console.log('Database schema update completed!');
        console.log('========================================\n');

    } catch (error) {
        console.error('Database schema update failed:', error.message);
        console.error(error.stack);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

// Run update
updateDatabaseSchema();
