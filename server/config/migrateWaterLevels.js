// server/config/migrateWaterLevels.js - Fix water_levels table schema
// Run this script to add DEFAULT value to the zone column

require('dotenv').config();
const mysql = require('mysql2/promise');

async function migrateWaterLevelsTable() {
    let connection;

    try {
        console.log('Connecting to MySQL server...');

        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'floodmanagement'
        });

        console.log('Connected to MySQL server');

        // Alter water_levels table to add DEFAULT value for zone column
        console.log('Updating water_levels table schema...');
        await connection.query(`
            ALTER TABLE water_levels 
            MODIFY COLUMN zone VARCHAR(100) DEFAULT NULL
        `);
        console.log('water_levels.zone column modified to allow NULL with DEFAULT NULL');

        // Also fix the recorded_at column to allow NULL (in case it's used)
        await connection.query(`
            ALTER TABLE water_levels 
            MODIFY COLUMN recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        `);
        console.log('water_levels.recorded_at column verified');

        console.log('\n========================================');
        console.log('Migration completed successfully!');
        console.log('========================================\n');

    } catch (error) {
        console.error('Migration failed:', error.message);
        console.error(error.stack);
        process.exit(1);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

// Run migration
migrateWaterLevelsTable();
