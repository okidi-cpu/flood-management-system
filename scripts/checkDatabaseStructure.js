// Script to check database table structure
require('dotenv').config({ path: './.env' });
const mysql = require('mysql2/promise');

async function checkTables() {
    let connection;
    
    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'floodmanagement',
        });

        console.log('✓ Connected to database\n');

        // Check map_locations table
        console.log('=== map_locations table structure ===');
        const [mapLocCols] = await connection.query(`
            SELECT COLUMN_NAME, DATA_TYPE 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'floodmanagement' 
            AND TABLE_NAME = 'map_locations'
        `);
        mapLocCols.forEach(col => console.log(`${col.COLUMN_NAME} (${col.DATA_TYPE})`));
        console.log('');

        // Check water_levels table
        console.log('=== water_levels table structure ===');
        const [wlCols] = await connection.query(`
            SELECT COLUMN_NAME, DATA_TYPE 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'floodmanagement' 
            AND TABLE_NAME = 'water_levels'
        `);
        wlCols.forEach(col => console.log(`${col.COLUMN_NAME} (${col.DATA_TYPE})`));
        console.log('');

        // Check risk_zones table
        console.log('=== risk_zones table structure ===');
        const [rzCols] = await connection.query(`
            SELECT COLUMN_NAME, DATA_TYPE 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = 'floodmanagement' 
            AND TABLE_NAME = 'risk_zones'
        `);
        rzCols.forEach(col => console.log(`${col.COLUMN_NAME} (${col.DATA_TYPE})`));
        console.log('');

        // Get all data from map_locations
        console.log('=== map_locations data ===');
        const [mapLocData] = await connection.query('SELECT * FROM map_locations LIMIT 5');
        console.log(JSON.stringify(mapLocData, null, 2));
        console.log('');

        // Get all data from water_levels
        console.log('=== water_levels data ===');
        const [wlData] = await connection.query('SELECT * FROM water_levels ORDER BY measured_at DESC LIMIT 10');
        console.log(JSON.stringify(wlData, null, 2));
        console.log('');

        // Get risk_zones data
        console.log('=== risk_zones data ===');
        const [rzData] = await connection.query('SELECT * FROM risk_zones');
        console.log(JSON.stringify(rzData, null, 2));

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

checkTables();
