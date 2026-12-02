// server/config/database.js
const mysql = require('mysql2/promise');
const logger = require('../utils/logger');

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'floodmanagement',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Test connection
async function testConnection() {
    try {
        const connection = await pool.getConnection();
        logger.logInfo('MySQL Database connected successfully');
        connection.release();
        return true;
    } catch (error) {
        logger.logError('Database connection failed: ' + error.message);
        return false;
    }
}

// Get health status
async function getHealth() {
    try {
        const connection = await pool.getConnection();
        const [rows] = await connection.query('SELECT 1 as test');
        connection.release();
        return { status: 'healthy', connected: true };
    } catch (error) {
        return { status: 'unhealthy', connected: false, error: error.message };
    }
}

// Helper query function for controllers
async function query(sql, params) {
    const [results] = await pool.query(sql, params);
    return results;
}

module.exports = {
    pool,
    query,
    testConnection,
    getHealth
};