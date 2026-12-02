const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

const getTimestamp = () => {
    return new Date().toISOString().replace('T', ' ').substring(0, 19);
};

const logRequest = (req, res) => {
    const timestamp = getTimestamp();
    const log = `[${timestamp}] ${res.statusCode} ${req.method} ${req.url}\n`;
    fs.appendFileSync(path.join(logsDir, 'requests.log'), log);
};

const logInfo = (message) => {
    const timestamp = getTimestamp();
    const log = `[${timestamp}] [INFO] ${message}\n`;
    console.log(`[${timestamp}] [INFO] ${message}`);
    fs.appendFileSync(path.join(logsDir, 'app.log'), log);
};

const logWarn = (message) => {
    const timestamp = getTimestamp();
    const log = `[${timestamp}] [WARN] ${message}\n`;
    console.warn(`[${timestamp}] [WARN] ${message}`);
    fs.appendFileSync(path.join(logsDir, 'app.log'), log);
};

const logError = (message, error) => {
    const timestamp = getTimestamp();
    const log = `[${timestamp}] [ERROR] ${message}\n`;
    console.error(`[${timestamp}] [ERROR] ${message}`);
    fs.appendFileSync(path.join(logsDir, 'error.log'), log);
    
    // Log error stack trace if provided
    if (error && error.stack) {
        const stackLog = `${error.stack}\n`;
        console.error(stackLog);
        fs.appendFileSync(path.join(logsDir, 'error.log'), stackLog);
    } else if (error) {
        const errorLog = `${error}\n`;
        console.error(errorLog);
        fs.appendFileSync(path.join(logsDir, 'error.log'), errorLog);
    }
};

const logDebug = (message) => {
    const timestamp = getTimestamp();
    const log = `[${timestamp}] [DEBUG] ${message}\n`;
    console.log(`[${timestamp}] [DEBUG] ${message}`);
    fs.appendFileSync(path.join(logsDir, 'debug.log'), log);
};

module.exports = {
    logRequest,

    // original functions
    logInfo,
    logWarn,
    logError,
    logDebug,

    // aliases to match logger.info(), logger.error(), etc.
    info: logInfo,
    warn: logWarn,
    error: logError,
    debug: logDebug
};