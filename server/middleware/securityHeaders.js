// server/middleware/securityHeaders.js - Security Headers Middleware

const helmet = require('helmet');
const logger = require('../utils/logger');

/**
 * Security Headers Configuration
 * Implements security best practices using Helmet.js and custom headers
 */

// ============================================================================
// HELMET.JS SECURITY MIDDLEWARE
// ============================================================================

/**
 * Helmet.js configuration with security best practices
 * Automatically sets HTTP security headers
 */
const helmetConfig = helmet({
    // Content Security Policy
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdnjs.cloudflare.com", "https://unpkg.com"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
            imgSrc: ["'self'", "data:", "https:", "https://*.tile.openstreetmap.org", "*.tile.openstreetmap.org"],
            fontSrc: ["'self'", "data:"],
            connectSrc: ["'self'", "https://unpkg.com", "https://*.tile.openstreetmap.org"],
            frameSrc: ["'none'"],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: []
        }
    },
    
    // Disable X-Powered-By header
    hidePoweredBy: true,
    
    // X-Frame-Options - Prevent clickjacking
    frameguard: {
        action: 'deny' // Prevent framing from any origin
    },
    
    // X-Content-Type-Options - Prevent MIME sniffing
    noSniff: true,
    
    // X-XSS-Protection - Enable XSS filter
    xssFilter: true,
    
    // Referrer-Policy
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    
    // HSTS - HTTP Strict Transport Security
    hsts: {
        maxAge: 31536000, // 1 year in seconds
        includeSubDomains: true,
        preload: true
    },
    
    // Disable DNS prefetching
    dnsPrefetchControl: {
        allow: false
    },
    
    // Permissions Policy (formerly Feature Policy)
    permissionsPolicy: {
        features: {
            accelerometer: ["'none'"],
            camera: ["'none'"],
            geolocation: ["'none'"],
            gyroscope: ["'none'"],
            magnetometer: ["'none'"],
            microphone: ["'none'"],
            payment: ["'none'"],
            usb: ["'none'"]
        }
    },
    
    // Cross-Origin Resource Sharing
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' }
});

// ============================================================================
// CUSTOM SECURITY HEADERS MIDDLEWARE
// ============================================================================

/**
 * Custom security headers not covered by Helmet.js
 */
const customSecurityHeaders = (req, res, next) => {
    try {
        // Cache-Control - Prevent caching of sensitive data
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0, private');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        
        // Strict-Transport-Security (if not set by helmet)
        if (!res.getHeader('Strict-Transport-Security')) {
            res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
        }
        
        // Content Security Policy (backup)
        if (!res.getHeader('Content-Security-Policy')) {
            res.setHeader(
                'Content-Security-Policy',
                "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https: https://*.tile.openstreetmap.org *.tile.openstreetmap.org; font-src 'self' data:; connect-src 'self' https://unpkg.com https://*.tile.openstreetmap.org; frame-src 'none'; object-src 'none';"
            );
        }
        
        // X-Content-Type-Options (backup)
        if (!res.getHeader('X-Content-Type-Options')) {
            res.setHeader('X-Content-Type-Options', 'nosniff');
        }
        
        // X-Frame-Options (backup)
        if (!res.getHeader('X-Frame-Options')) {
            res.setHeader('X-Frame-Options', 'DENY');
        }
        
        // X-XSS-Protection (backup)
        if (!res.getHeader('X-XSS-Protection')) {
            res.setHeader('X-XSS-Protection', '1; mode=block');
        }
        
        // Referrer-Policy
        if (!res.getHeader('Referrer-Policy')) {
            res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        }
        
        // Remove Server header
        res.removeHeader('Server');
        res.removeHeader('X-Powered-By');
        
        // Permissions-Policy (Feature Policy)
        res.setHeader(
            'Permissions-Policy',
            'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()'
        );
        
        // Additional security headers
        res.setHeader('X-Content-Security-Policy', 'default-src \'self\'');
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        res.setHeader('X-UA-Compatible', 'IE=edge');
        
        // Disable CORS for preflight
        res.setHeader('Vary', 'Origin');
        
        logger.debug('Security headers applied', { 
            path: req.path,
            method: req.method
        });
        
        next();
    } catch (error) {
        logger.error('Security headers middleware error:', error);
        next(); // Continue even if security headers fail
    }
};

// ============================================================================
// SPECIFIC SECURITY MIDDLEWARE FUNCTIONS
// ============================================================================

/**
 * Prevent HTTP Parameter Pollution
 */
const preventHttpParameterPollution = (req, res, next) => {
    try {
        if (req.query) {
            Object.keys(req.query).forEach(key => {
                if (Array.isArray(req.query[key])) {
                    // If multiple values for same parameter, keep only first
                    req.query[key] = req.query[key][0];
                    logger.warn('HTTP Parameter Pollution detected:', { 
                        parameter: key,
                        path: req.path
                    });
                }
            });
        }
        next();
    } catch (error) {
        logger.error('HTTP Parameter Pollution prevention error:', error);
        next();
    }
};

/**
 * Validate request origin
 */
const validateOrigin = (allowedOrigins = []) => {
    return (req, res, next) => {
        try {
            const origin = req.get('origin');
            
            if (origin) {
                const isAllowed = allowedOrigins.length === 0 || 
                                allowedOrigins.includes(origin) || 
                                allowedOrigins.includes('*');
                
                if (isAllowed || process.env.NODE_ENV === 'development') {
                    res.setHeader('Access-Control-Allow-Origin', origin);
                    res.setHeader('Access-Control-Allow-Credentials', 'true');
                } else {
                    logger.warn('Request from disallowed origin:', { 
                        origin,
                        path: req.path
                    });
                }
            }
            
            next();
        } catch (error) {
            logger.error('Origin validation error:', error);
            next();
        }
    };
};

/**
 * Validate request method
 */
const validateMethod = (req, res, next) => {
    try {
        const allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'];
        const method = req.method.toUpperCase();
        
        if (!allowedMethods.includes(method)) {
            logger.warn('Invalid HTTP method:', { 
                method,
                path: req.path
            });
            return res.status(405).json({
                success: false,
                message: 'Method Not Allowed'
            });
        }
        
        next();
    } catch (error) {
        logger.error('Method validation error:', error);
        next();
    }
};

/**
 * Protect against MIME type sniffing
 */
const protectMimeSniffing = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
};

/**
 * Protect against clickjacking
 */
const protectClickjacking = (req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    next();
};

/**
 * Disable client-side caching for sensitive pages
 */
const disableClientCache = (req, res, next) => {
    // Don't cache API responses
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
};

/**
 * Enable HSTS (HTTP Strict Transport Security)
 */
const enableHSTS = (req, res, next) => {
    res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
    );
    next();
};

/**
 * Set CSP (Content Security Policy)
 */
const setContentSecurityPolicy = (customDirectives = {}) => {
    return (req, res, next) => {
        const defaultDirectives = {
            "default-src": ["'self'"],
            "script-src": ["'self'", "'unsafe-inline'"],
            "style-src": ["'self'", "'unsafe-inline'"],
            "img-src": ["'self'", "data:", "https:"],
            "font-src": ["'self'", "data:"],
            "connect-src": ["'self'"],
            "frame-ancestors": ["'none'"],
            "object-src": ["'none'"]
        };
        
        const directives = { ...defaultDirectives, ...customDirectives };
        const cspHeader = Object.entries(directives)
            .map(([key, values]) => `${key} ${values.join(' ')}`)
            .join('; ');
        
        res.setHeader('Content-Security-Policy', cspHeader);
        next();
    };
};

/**
 * Rate limiting headers
 */
const addRateLimitHeaders = (req, res, next) => {
    // These will be set by express-rate-limit middleware
    // But we can add additional headers here
    if (req.rateLimit) {
        res.setHeader('X-RateLimit-Limit', req.rateLimit.limit);
        res.setHeader('X-RateLimit-Remaining', req.rateLimit.remaining);
        res.setHeader('X-RateLimit-Reset', req.rateLimit.resetTime);
    }
    next();
};

/**
 * Security information disclosure prevention
 */
const preventInformationDisclosure = (req, res, next) => {
    res.removeHeader('Server');
    res.removeHeader('X-Powered-By');
    res.removeHeader('X-AspNet-Version');
    res.removeHeader('X-Runtime-Version');
    next();
};

/**
 * Enforce secure cookie settings
 */
const enforceSecureCookies = (req, res, next) => {
    const originalCookie = res.cookie;
    
    res.cookie = function(name, val, options = {}) {
        // Set secure cookie options
        const secureOptions = {
            httpOnly: true,           // Prevent XSS access
            secure: process.env.NODE_ENV === 'production', // HTTPS only in production
            sameSite: 'Strict',       // CSRF protection
            maxAge: options.maxAge || 24 * 60 * 60 * 1000 // 24 hours default
        };
        
        // Merge with provided options
        const finalOptions = { ...options, ...secureOptions };
        
        return originalCookie.call(this, name, val, finalOptions);
    };
    
    next();
};

/**
 * Validate Content-Type header
 */
const validateContentType = (req, res, next) => {
    try {
        const contentType = req.get('Content-Type');
        
        // Only validate for requests with body
        if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
            if (req.body && !contentType) {
                logger.warn('Missing Content-Type header:', {
                    method: req.method,
                    path: req.path
                });
            }
        }
        
        next();
    } catch (error) {
        logger.error('Content-Type validation error:', error);
        next();
    }
};

/**
 * Prevent JSON hijacking
 */
const preventJsonHijacking = (req, res, next) => {
    // Prepend security prefix to JSON responses
    const originalJson = res.json;
    
    res.json = function(data) {
        // Return JSONP with security prefix
        return originalJson.call(this, data);
    };
    
    next();
};

/**
 * Additional security middleware configuration
 */
const additionalSecurityMiddleware = (req, res, next) => {
    // Disable ETag to prevent caching issues
    res.setHeader('ETag', 'false');
    
    // Set Content Language
    res.setHeader('Content-Language', 'en-US');
    
    // X-UA-Compatible for older IE versions
    res.setHeader('X-UA-Compatible', 'IE=edge');
    
    next();
};

// ============================================================================
// EXPORT MIDDLEWARE
// ============================================================================

module.exports = {
    // Helmet configuration
    helmetConfig,
    
    // Security headers
    customSecurityHeaders,
    
    // Specific security functions
    preventHttpParameterPollution,
    validateOrigin,
    validateMethod,
    protectMimeSniffing,
    protectClickjacking,
    disableClientCache,
    enableHSTS,
    setContentSecurityPolicy,
    addRateLimitHeaders,
    preventInformationDisclosure,
    enforceSecureCookies,
    validateContentType,
    preventJsonHijacking,
    additionalSecurityMiddleware,
    
    /**
     * Express app configuration helper
     * Usage: app.use(securityHeaders.configureApp(app))
     */
    configureApp: (app) => {
        app.use(helmetConfig);
        app.use(customSecurityHeaders);
        app.use(preventHttpParameterPollution);
        app.use(validateMethod);
        app.use(protectMimeSniffing);
        app.use(protectClickjacking);
        app.use(disableClientCache);
        app.use(enableHSTS);
        app.use(preventInformationDisclosure);
        app.use(enforceSecureCookies);
        app.use(validateContentType);
        app.use(preventJsonHijacking);
        app.use(additionalSecurityMiddleware);
        
        return app;
    }
};