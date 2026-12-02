// server/middleware/requestValidator.js - Request Validation Middleware

const logger = require('../utils/logger');
const constants = require('../config/constants');

class RequestValidator {
    /**
     * Validate required fields in request body
     * Usage: app.use(RequestValidator.validateRequired(['email', 'password']))
     */
    static validateRequired(requiredFields) {
        return (req, res, next) => {
            try {
                const missingFields = [];

                // Check if all required fields are present and not empty
                requiredFields.forEach(field => {
                    if (!req.body[field] || req.body[field].toString().trim() === '') {
                        missingFields.push(field);
                    }
                });

                // If any fields are missing, return error
                if (missingFields.length > 0) {
                    logger.warn('Missing required fields:', { 
                        path: req.path,
                        missingFields 
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: 'Validation error',
                        errors: missingFields.map(field => `${field} is required`)
                    });
                }

                next();
            } catch (error) {
                logger.error('Required fields validation error:', error);
                return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                    success: false,
                    message: constants.ERRORS.SERVER_ERROR
                });
            }
        };
    }

    /**
     * Validate request body against schema
     * Usage: app.use(RequestValidator.validateSchema(schema))
     */
    static validateSchema(schema) {
        return (req, res, next) => {
            try {
                const errors = [];

                // Validate each field in schema
                Object.keys(schema).forEach(field => {
                    const rule = schema[field];
                    const value = req.body[field];

                    // Check required
                    if (rule.required && (!value || value.toString().trim() === '')) {
                        errors.push(`${field} is required`);
                        return;
                    }

                    // Check type
                    if (value && rule.type) {
                        const actualType = typeof value;
                        if (actualType !== rule.type) {
                            errors.push(`${field} must be of type ${rule.type}`);
                        }
                    }

                    // Check min length
                    if (value && rule.minLength && value.toString().length < rule.minLength) {
                        errors.push(`${field} must be at least ${rule.minLength} characters`);
                    }

                    // Check max length
                    if (value && rule.maxLength && value.toString().length > rule.maxLength) {
                        errors.push(`${field} must not exceed ${rule.maxLength} characters`);
                    }

                    // Check pattern (regex)
                    if (value && rule.pattern && !rule.pattern.test(value)) {
                        errors.push(`${field} format is invalid`);
                    }

                    // Check enum values
                    if (value && rule.enum && !rule.enum.includes(value)) {
                        errors.push(`${field} must be one of: ${rule.enum.join(', ')}`);
                    }

                    // Check minimum value
                    if (value !== undefined && value !== null && rule.min !== undefined && Number(value) < rule.min) {
                        errors.push(`${field} must be at least ${rule.min}`);
                    }

                    // Check maximum value
                    if (value !== undefined && value !== null && rule.max !== undefined && Number(value) > rule.max) {
                        errors.push(`${field} must not exceed ${rule.max}`);
                    }
                });

                // Return errors if any
                if (errors.length > 0) {
                    logger.warn('Schema validation failed:', { 
                        path: req.path,
                        errors 
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: 'Validation error',
                        errors
                    });
                }

                next();
            } catch (error) {
                logger.error('Schema validation error:', error);
                return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                    success: false,
                    message: constants.ERRORS.SERVER_ERROR
                });
            }
        };
    }

    /**
     * Sanitize request body - remove extra whitespace and trim strings
     * Usage: app.use(RequestValidator.sanitizeBody())
     */
    static sanitizeBody() {
        return (req, res, next) => {
            try {
                if (req.body && typeof req.body === 'object') {
                    // Recursively sanitize all string fields
                    const sanitize = (obj) => {
                        Object.keys(obj).forEach(key => {
                            if (typeof obj[key] === 'string') {
                                // Trim whitespace and remove extra spaces
                                obj[key] = obj[key].trim().replace(/\s+/g, ' ');
                            } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                                sanitize(obj[key]);
                            }
                        });
                    };

                    sanitize(req.body);
                }

                next();
            } catch (error) {
                logger.error('Body sanitization error:', error);
                next(); // Continue even if sanitization fails
            }
        };
    }

    /**
     * Validate email format
     * Usage: RequestValidator.validateEmail(email)
     */
    static validateEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    /**
     * Validate password strength
     * Usage: RequestValidator.validatePassword(password)
     * Requirements: At least 6 characters
     */
    static validatePassword(password) {
        if (!password) return false;
        if (password.length < 6) return false;
        return true;
    }

    /**
     * Validate username format
     * Usage: RequestValidator.validateUsername(username)
     * Requirements: 3-20 chars, alphanumeric and underscore
     */
    static validateUsername(username) {
        const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
        return usernameRegex.test(username);
    }

    /**
     * Validate phone number format
     * Usage: RequestValidator.validatePhone(phone)
     */
    static validatePhone(phone) {
        const phoneRegex = /^[\d\s\-\+\(\)]{10,}$/;
        return phoneRegex.test(phone);
    }

    /**
     * Validate URL format
     * Usage: RequestValidator.validateUrl(url)
     */
    static validateUrl(url) {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Validate coordinates (latitude/longitude)
     * Usage: RequestValidator.validateCoordinates(latitude, longitude)
     */
    static validateCoordinates(latitude, longitude) {
        const lat = parseFloat(latitude);
        const lon = parseFloat(longitude);

        if (isNaN(lat) || isNaN(lon)) return false;
        if (lat < -90 || lat > 90) return false;
        if (lon < -180 || lon > 180) return false;

        return true;
    }

    /**
     * Validate date format (YYYY-MM-DD)
     * Usage: RequestValidator.validateDate(date)
     */
    static validateDate(date) {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(date)) return false;

        const dateObj = new Date(date);
        return dateObj instanceof Date && !isNaN(dateObj);
    }

    /**
     * Validate ISO date format
     * Usage: RequestValidator.validateISODate(date)
     */
    static validateISODate(date) {
        const dateObj = new Date(date);
        return dateObj instanceof Date && !isNaN(dateObj) && dateObj.toISOString() === date;
    }

    /**
     * Validate file upload
     * Usage: app.post('/upload', RequestValidator.validateFileUpload(options), handler)
     */
    static validateFileUpload(options = {}) {
        const {
            maxSize = 10 * 1024 * 1024, // 10MB default
            allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'],
            fieldName = 'file'
        } = options;

        return (req, res, next) => {
            try {
                if (!req.file) {
                    logger.warn('File upload: No file provided');
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: 'No file provided'
                    });
                }

                const file = req.file;

                // Check file size
                if (file.size > maxSize) {
                    logger.warn('File upload: File too large', {
                        fileName: file.originalname,
                        size: file.size,
                        maxSize
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: `File size must not exceed ${maxSize / (1024 * 1024)}MB`
                    });
                }

                // Check file type
                if (!allowedTypes.includes(file.mimetype)) {
                    logger.warn('File upload: Invalid file type', {
                        fileName: file.originalname,
                        type: file.mimetype
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: `File type must be one of: ${allowedTypes.join(', ')}`
                    });
                }

                next();
            } catch (error) {
                logger.error('File upload validation error:', error);
                return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                    success: false,
                    message: constants.ERRORS.SERVER_ERROR
                });
            }
        };
    }

    /**
     * Validate request query parameters
     * Usage: app.use(RequestValidator.validateQuery(querySchema))
     */
    static validateQuery(schema) {
        return (req, res, next) => {
            try {
                const errors = [];

                Object.keys(schema).forEach(param => {
                    const rule = schema[param];
                    const value = req.query[param];

                    // Check required
                    if (rule.required && !value) {
                        errors.push(`Query parameter '${param}' is required`);
                        return;
                    }

                    // Check type
                    if (value && rule.type) {
                        if (rule.type === 'number' && isNaN(value)) {
                            errors.push(`Query parameter '${param}' must be a number`);
                        }
                    }

                    // Check enum values
                    if (value && rule.enum && !rule.enum.includes(value)) {
                        errors.push(`Query parameter '${param}' must be one of: ${rule.enum.join(', ')}`);
                    }
                });

                if (errors.length > 0) {
                    logger.warn('Query validation failed:', { 
                        path: req.path,
                        errors 
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: 'Validation error',
                        errors
                    });
                }

                next();
            } catch (error) {
                logger.error('Query validation error:', error);
                return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                    success: false,
                    message: constants.ERRORS.SERVER_ERROR
                });
            }
        };
    }

    /**
     * Validate and sanitize all inputs (body, query, params)
     * Usage: app.use(RequestValidator.validateAll(schema))
     */
    static validateAll(schema) {
        return (req, res, next) => {
            try {
                const errors = [];

                // Validate body fields
                if (schema.body) {
                    Object.keys(schema.body).forEach(field => {
                        const rule = schema.body[field];
                        const value = req.body[field];

                        if (rule.required && (!value || value.toString().trim() === '')) {
                            errors.push(`${field} is required`);
                        }

                        if (value && rule.type && typeof value !== rule.type) {
                            errors.push(`${field} must be of type ${rule.type}`);
                        }

                        if (value && rule.minLength && value.toString().length < rule.minLength) {
                            errors.push(`${field} must be at least ${rule.minLength} characters`);
                        }

                        if (value && rule.pattern && !rule.pattern.test(value)) {
                            errors.push(`${field} format is invalid`);
                        }
                    });
                }

                // Validate query parameters
                if (schema.query) {
                    Object.keys(schema.query).forEach(param => {
                        const rule = schema.query[param];
                        const value = req.query[param];

                        if (rule.required && !value) {
                            errors.push(`Query parameter '${param}' is required`);
                        }

                        if (value && rule.type === 'number' && isNaN(value)) {
                            errors.push(`Query parameter '${param}' must be a number`);
                        }
                    });
                }

                // Validate URL parameters
                if (schema.params) {
                    Object.keys(schema.params).forEach(param => {
                        const rule = schema.params[param];
                        const value = req.params[param];

                        if (rule.required && !value) {
                            errors.push(`URL parameter '${param}' is required`);
                        }

                        if (value && rule.pattern && !rule.pattern.test(value)) {
                            errors.push(`URL parameter '${param}' format is invalid`);
                        }
                    });
                }

                if (errors.length > 0) {
                    logger.warn('Validation failed:', { 
                        path: req.path,
                        errors 
                    });
                    return res.status(constants.HTTP_STATUS.BAD_REQUEST).json({
                        success: false,
                        message: 'Validation error',
                        errors
                    });
                }

                next();
            } catch (error) {
                logger.error('Validation error:', error);
                return res.status(constants.HTTP_STATUS.SERVER_ERROR).json({
                    success: false,
                    message: constants.ERRORS.SERVER_ERROR
                });
            }
        };
    }

    /**
     * Validate string length
     * Usage: RequestValidator.validateLength(value, min, max)
     */
    static validateLength(value, min, max) {
        if (!value) return false;
        const length = value.toString().length;
        return length >= min && length <= max;
    }

    /**
     * Validate number range
     * Usage: RequestValidator.validateRange(value, min, max)
     */
    static validateRange(value, min, max) {
        const num = parseFloat(value);
        if (isNaN(num)) return false;
        return num >= min && num <= max;
    }

    /**
     * Validate array
     * Usage: RequestValidator.validateArray(value)
     */
    static validateArray(value) {
        return Array.isArray(value) && value.length > 0;
    }

    /**
     * Validate object
     * Usage: RequestValidator.validateObject(value)
     */
    static validateObject(value) {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    }

    /**
     * Sanitize HTML special characters
     * Usage: RequestValidator.sanitizeHtml(value)
     */
    static sanitizeHtml(value) {
        if (typeof value !== 'string') return value;
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/\//g, '&#x2F;');
    }

    /**
     * Validate SQL injection attempts
     * Usage: RequestValidator.validateNoSqlInjection(value)
     */
    static validateNoSqlInjection(value) {
        if (typeof value !== 'string') return true;
        
        const sqlPatterns = [
            /(\b(UNION|SELECT|INSERT|UPDATE|DELETE|DROP|EXEC|EXECUTE)\b)/gi,
            /(-{2}|\/\*|\*\/|;)/g,
            /(xp_|sp_)/gi
        ];

        return !sqlPatterns.some(pattern => pattern.test(value));
    }

    /**
     * Validate no script injection
     * Usage: RequestValidator.validateNoScriptInjection(value)
     */
    static validateNoScriptInjection(value) {
        if (typeof value !== 'string') return true;
        
        const scriptPatterns = [
            /<script[^>]*>.*?<\/script>/gi,
            /javascript:/gi,
            /on\w+\s*=/gi,
            /<iframe/gi,
            /<object/gi,
            /<embed/gi
        ];

        return !scriptPatterns.some(pattern => pattern.test(value));
    }

    /**
     * Validate alphanumeric only
     * Usage: RequestValidator.validateAlphanumeric(value)
     */
    static validateAlphanumeric(value) {
        const alphanumericRegex = /^[a-zA-Z0-9]+$/;
        return alphanumericRegex.test(value);
    }

    /**
     * Validate numeric only
     * Usage: RequestValidator.validateNumeric(value)
     */
    static validateNumeric(value) {
        return /^\d+$/.test(value.toString());
    }
}

module.exports = RequestValidator;