module.exports = {
    HTTP_STATUS: {
        OK: 200,
        CREATED: 201,
        BAD_REQUEST: 400,
        UNAUTHORIZED: 401,
        FORBIDDEN: 403,
        NOT_FOUND: 404,
        CONFLICT: 409,
        SERVER_ERROR: 500
    },
    
    ERRORS: {
        INVALID_CREDENTIALS: 'Invalid username or password',
        USER_EXISTS: 'Username already exists',
        EMAIL_EXISTS: 'Email already exists',
        USER_NOT_FOUND: 'User not found',
        INVALID_TOKEN: 'Invalid or expired token',
        SERVER_ERROR: 'Internal server error'
    },
    
    ROLES: {
        ADMIN: 'Administrator',
        OPERATOR: 'System Operator',
        RESPONDER: 'Emergency Responder',
        VIEWER: 'Viewer'
    },

    USER_STATUS: {
        ACTIVE: 'Active',
        INACTIVE: 'Inactive',
        SUSPENDED: 'Suspended'
    },

    JWT_EXPIRY: {
        ACCESS: '24h',
        REFRESH: '7d'
    }
};
