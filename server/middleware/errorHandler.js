// server/middleware/errorHandler.js

const logger = require('../utils/logger');
const constants = require('../config/constants');

/**
 * Global error handler middleware
 */
const errorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal Server Error';

    // Convert object into string so logger can handle it
    logger.error(
        `Error occurred: ${message} | Status: ${statusCode} | ${req.method} ${req.path}`
    );

    res.status(statusCode).json({
        success: false,
        message,
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
};

/**
 * 404 Not Found handler
 */
const notFoundHandler = (req, res, next) => {
    logger.warn(
        `404 Not Found | ${req.method} ${req.path}`
    );

    res.status(404).json({
        success: false,
        message: 'Route not found',
        path: req.path
    });
};

module.exports = { errorHandler, notFoundHandler };