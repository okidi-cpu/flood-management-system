// server/utils/helpers.js - Helper Utility Functions

const crypto = require('crypto');
const logger = require('./logger');

/**
 * Helper Utility Functions
 * Common functions used throughout the application
 */
class Helpers {
    /**
     * Generate unique ID
     * @returns {string} - Unique ID
     */
    static generateId() {
        return crypto.randomBytes(16).toString('hex');
    }

    /**
     * Generate UUID v4
     * @returns {string} - UUID v4
     */
    static generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }

    /**
     * Generate random token
     * @param {number} length - Token length
     * @returns {string} - Random token
     */
    static generateToken(length = 32) {
        return crypto.randomBytes(length).toString('hex');
    }

    /**
     * Generate reset token with expiration
     * @param {number} expiryHours - Expiry time in hours
     * @returns {object} - Token and expiry date
     */
    static generateResetToken(expiryHours = 1) {
        const token = this.generateToken(32);
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + expiryHours);

        return {
            token,
            expiresAt,
            expiresIn: expiryHours * 60 * 60 // in seconds
        };
    }

    /**
     * Hash string using SHA256
     * @param {string} value - Value to hash
     * @returns {string} - Hashed value
     */
    static hashString(value) {
        return crypto.createHash('sha256').update(value).digest('hex');
    }

    /**
     * Generate HMAC
     * @param {string} data - Data to hash
     * @param {string} secret - Secret key
     * @returns {string} - HMAC
     */
    static generateHMAC(data, secret) {
        return crypto.createHmac('sha256', secret).update(data).digest('hex');
    }

    /**
     * Sleep for specified milliseconds
     * @param {number} ms - Milliseconds
     * @returns {promise} - Promise that resolves after delay
     */
    static sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Retry async function
     * @param {function} fn - Async function to retry
     * @param {number} maxRetries - Maximum retry attempts
     * @param {number} delayMs - Delay between retries in milliseconds
     * @returns {promise} - Promise that resolves on success or rejects on final failure
     */
    static async retry(fn, maxRetries = 3, delayMs = 1000) {
        let lastError;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                return await fn();
            } catch (error) {
                lastError = error;
                logger.warn(`Attempt ${attempt}/${maxRetries} failed:`, { error: error.message });

                if (attempt < maxRetries) {
                    await this.sleep(delayMs * attempt); // exponential backoff
                }
            }
        }

        throw lastError;
    }

    /**
     * Debounce function
     * @param {function} fn - Function to debounce
     * @param {number} delayMs - Delay in milliseconds
     * @returns {function} - Debounced function
     */
    static debounce(fn, delayMs = 300) {
        let timeoutId;

        return function(...args) {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => fn.apply(this, args), delayMs);
        };
    }

    /**
     * Throttle function
     * @param {function} fn - Function to throttle
     * @param {number} delayMs - Delay in milliseconds
     * @returns {function} - Throttled function
     */
    static throttle(fn, delayMs = 300) {
        let lastCall = 0;

        return function(...args) {
            const now = Date.now();
            if (now - lastCall >= delayMs) {
                lastCall = now;
                fn.apply(this, args);
            }
        };
    }

    /**
     * Deep clone object
     * @param {object} obj - Object to clone
     * @returns {object} - Cloned object
     */
    static deepClone(obj) {
        if (obj === null || typeof obj !== 'object') return obj;
        if (obj instanceof Date) return new Date(obj.getTime());
        if (obj instanceof Array) return obj.map(item => this.deepClone(item));
        if (obj instanceof Object) {
            const cloned = {};
            for (const key in obj) {
                if (obj.hasOwnProperty(key)) {
                    cloned[key] = this.deepClone(obj[key]);
                }
            }
            return cloned;
        }
    }

    /**
     * Merge objects
     * @param {object} target - Target object
     * @param {object} source - Source object
     * @returns {object} - Merged object
     */
    static mergeObjects(target, source) {
        const result = this.deepClone(target);

        for (const key in source) {
            if (source.hasOwnProperty(key)) {
                if (typeof source[key] === 'object' && source[key] !== null) {
                    result[key] = this.mergeObjects(result[key] || {}, source[key]);
                } else {
                    result[key] = source[key];
                }
            }
        }

        return result;
    }

    /**
     * Pick properties from object
     * @param {object} obj - Object
     * @param {array} keys - Keys to pick
     * @returns {object} - New object with picked properties
     */
    static pick(obj, keys) {
        const result = {};
        keys.forEach(key => {
            if (key in obj) {
                result[key] = obj[key];
            }
        });
        return result;
    }

    /**
     * Omit properties from object
     * @param {object} obj - Object
     * @param {array} keys - Keys to omit
     * @returns {object} - New object without omitted properties
     */
    static omit(obj, keys) {
        const result = this.deepClone(obj);
        keys.forEach(key => {
            delete result[key];
        });
        return result;
    }

    /**
     * Flatten nested object
     * @param {object} obj - Object to flatten
     * @param {string} prefix - Key prefix
     * @returns {object} - Flattened object
     */
    static flattenObject(obj, prefix = '') {
        const flattened = {};

        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                const newKey = prefix ? `${prefix}.${key}` : key;
                if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
                    Object.assign(flattened, this.flattenObject(obj[key], newKey));
                } else {
                    flattened[newKey] = obj[key];
                }
            }
        }

        return flattened;
    }

    /**
     * Check if object is empty
     * @param {object} obj - Object to check
     * @returns {boolean} - True if empty
     */
    static isEmpty(obj) {
        if (typeof obj !== 'object' || obj === null) return true;
        return Object.keys(obj).length === 0;
    }

    /**
     * Convert object to query string
     * @param {object} obj - Object to convert
     * @returns {string} - Query string
     */
    static objectToQueryString(obj) {
        const params = new URLSearchParams();
        for (const key in obj) {
            if (obj.hasOwnProperty(key) && obj[key] !== undefined && obj[key] !== null) {
                params.append(key, obj[key]);
            }
        }
        return params.toString();
    }

    /**
     * Parse query string to object
     * @param {string} queryString - Query string
     * @returns {object} - Parsed object
     */
    static queryStringToObject(queryString) {
        const params = new URLSearchParams(queryString);
        const obj = {};
        for (const [key, value] of params) {
            obj[key] = value;
        }
        return obj;
    }

    /**
     * Format date to string
     * @param {date} date - Date to format
     * @param {string} format - Format string (YYYY-MM-DD HH:mm:ss)
     * @returns {string} - Formatted date
     */
    static formatDate(date, format = 'YYYY-MM-DD HH:mm:ss') {
        if (!(date instanceof Date)) date = new Date(date);

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');

        return format
            .replace('YYYY', year)
            .replace('MM', month)
            .replace('DD', day)
            .replace('HH', hours)
            .replace('mm', minutes)
            .replace('ss', seconds);
    }

    /**
     * Parse date from string
     * @param {string} dateString - Date string
     * @param {string} format - Format (YYYY-MM-DD)
     * @returns {date} - Parsed date
     */
    static parseDate(dateString, format = 'YYYY-MM-DD') {
        if (format === 'YYYY-MM-DD') {
            return new Date(dateString + 'T00:00:00Z');
        }
        return new Date(dateString);
    }

    /**
     * Get date difference in days
     * @param {date} date1 - First date
     * @param {date} date2 - Second date
     * @returns {number} - Difference in days
     */
    static getDateDifferenceDays(date1, date2) {
        const d1 = new Date(date1);
        const d2 = new Date(date2);
        const timeDiff = Math.abs(d2.getTime() - d1.getTime());
        return Math.ceil(timeDiff / (1000 * 60 * 60 * 24));
    }

    /**
     * Get number of days in month
     * @param {number} month - Month (1-12)
     * @param {number} year - Year
     * @returns {number} - Days in month
     */
    static getDaysInMonth(month, year) {
        return new Date(year, month, 0).getDate();
    }

    /**
     * Get start of day
     * @param {date} date - Date
     * @returns {date} - Start of day
     */
    static getStartOfDay(date) {
        const d = new Date(date);
        d.setHours(0, 0, 0, 0);
        return d;
    }

    /**
     * Get end of day
     * @param {date} date - Date
     * @returns {date} - End of day
     */
    static getEndOfDay(date) {
        const d = new Date(date);
        d.setHours(23, 59, 59, 999);
        return d;
    }

    /**
     * Capitalize string
     * @param {string} str - String to capitalize
     * @returns {string} - Capitalized string
     */
    static capitalize(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    /**
     * Uppercase first letter of each word
     * @param {string} str - String
     * @returns {string} - Title cased string
     */
    static titleCase(str) {
        return str.split(' ').map(word => this.capitalize(word)).join(' ');
    }

    /**
     * Convert to slug
     * @param {string} str - String to convert
     * @returns {string} - Slug
     */
    static toSlug(str) {
        return str
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-');
    }

    /**
     * Truncate string
     * @param {string} str - String to truncate
     * @param {number} length - Maximum length
     * @param {string} suffix - Suffix (default '...')
     * @returns {string} - Truncated string
     */
    static truncate(str, length, suffix = '...') {
        if (str.length <= length) return str;
        return str.substring(0, length - suffix.length) + suffix;
    }

    /**
     * Count occurrences of string
     * @param {string} str - String to search in
     * @param {string} search - String to search for
     * @returns {number} - Count
     */
    static countOccurrences(str, search) {
        return (str.match(new RegExp(search, 'g')) || []).length;
    }

    /**
     * Is valid email
     * @param {string} email - Email to validate
     * @returns {boolean} - True if valid
     */
    static isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    /**
     * Is valid phone
     * @param {string} phone - Phone to validate
     * @returns {boolean} - True if valid
     */
    static isValidPhone(phone) {
        const phoneRegex = /^[\d\s\-\+\(\)]{10,}$/;
        return phoneRegex.test(phone);
    }

    /**
     * Is valid URL
     * @param {string} url - URL to validate
     * @returns {boolean} - True if valid
     */
    static isValidURL(url) {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Is valid IP address
     * @param {string} ip - IP to validate
     * @returns {boolean} - True if valid
     */
    static isValidIP(ip) {
        const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
        const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
        return ipv4Regex.test(ip) || ipv6Regex.test(ip);
    }

    /**
     * Calculate percentage
     * @param {number} value - Value
     * @param {number} total - Total
     * @returns {number} - Percentage
     */
    static calculatePercentage(value, total) {
        if (total === 0) return 0;
        return Math.round((value / total) * 100 * 100) / 100;
    }

    /**
     * Get average
     * @param {array} numbers - Array of numbers
     * @returns {number} - Average
     */
    static getAverage(numbers) {
        if (numbers.length === 0) return 0;
        const sum = numbers.reduce((a, b) => a + b, 0);
        return sum / numbers.length;
    }

    /**
     * Get median
     * @param {array} numbers - Array of numbers
     * @returns {number} - Median
     */
    static getMedian(numbers) {
        if (numbers.length === 0) return 0;
        const sorted = [...numbers].sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    }

    /**
     * Get min value
     * @param {array} numbers - Array of numbers
     * @returns {number} - Minimum value
     */
    static getMin(numbers) {
        return Math.min(...numbers);
    }

    /**
     * Get max value
     * @param {array} numbers - Array of numbers
     * @returns {number} - Maximum value
     */
    static getMax(numbers) {
        return Math.max(...numbers);
    }

    /**
     * Group array by property
     * @param {array} arr - Array to group
     * @param {string} property - Property to group by
     * @returns {object} - Grouped object
     */
    static groupBy(arr, property) {
        return arr.reduce((groups, item) => {
            const key = item[property];
            if (!groups[key]) {
                groups[key] = [];
            }
            groups[key].push(item);
            return groups;
        }, {});
    }

    /**
     * Filter array by property value
     * @param {array} arr - Array to filter
     * @param {string} property - Property name
     * @param {any} value - Value to match
     * @returns {array} - Filtered array
     */
    static filterBy(arr, property, value) {
        return arr.filter(item => item[property] === value);
    }

    /**
     * Map array property
     * @param {array} arr - Array to map
     * @param {string} property - Property to extract
     * @returns {array} - Array of property values
     */
    static mapProperty(arr, property) {
        return arr.map(item => item[property]);
    }

    /**
     * Remove duplicates from array
     * @param {array} arr - Array
     * @param {string} property - Property to check (optional)
     * @returns {array} - Array without duplicates
     */
    static removeDuplicates(arr, property = null) {
        if (property) {
            const seen = new Set();
            return arr.filter(item => {
                const key = item[property];
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
        }
        return [...new Set(arr)];
    }

    /**
     * Chunk array
     * @param {array} arr - Array to chunk
     * @param {number} size - Chunk size
     * @returns {array} - Array of chunks
     */
    static chunk(arr, size) {
        const chunks = [];
        for (let i = 0; i < arr.length; i += size) {
            chunks.push(arr.slice(i, i + size));
        }
        return chunks;
    }

    /**
     * Flatten array
     * @param {array} arr - Array to flatten
     * @param {number} depth - Depth to flatten (default: Infinity)
     * @returns {array} - Flattened array
     */
    static flattenArray(arr, depth = Infinity) {
        if (depth === 0) return arr;
        return arr.reduce((flat, item) => {
            return flat.concat(Array.isArray(item) ? this.flattenArray(item, depth - 1) : item);
        }, []);
    }

    /**
     * Calculate distance between two coordinates
     * @param {number} lat1 - Latitude 1
     * @param {number} lon1 - Longitude 1
     * @param {number} lat2 - Latitude 2
     * @param {number} lon2 - Longitude 2
     * @returns {number} - Distance in kilometers
     */
    static calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; // Earth's radius in km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    /**
     * Build query string from object
     * @param {object} params - Parameters
     * @returns {string} - Query string
     */
    static buildQueryString(params) {
        return Object.keys(params)
            .filter(key => params[key] !== undefined && params[key] !== null)
            .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
            .join('&');
    }

    /**
     * Parse nested path from object
     * @param {object} obj - Object
     * @param {string} path - Path (e.g., 'user.address.city')
     * @param {any} defaultValue - Default value if not found
     * @returns {any} - Value at path
     */
    static getNestedValue(obj, path, defaultValue = undefined) {
        try {
            const keys = path.split('.');
            let value = obj;
            for (const key of keys) {
                value = value[key];
            }
            return value !== undefined ? value : defaultValue;
        } catch {
            return defaultValue;
        }
    }

    /**
     * Set nested value in object
     * @param {object} obj - Object
     * @param {string} path - Path (e.g., 'user.address.city')
     * @param {any} value - Value to set
     * @returns {object} - Modified object
     */
    static setNestedValue(obj, path, value) {
        const keys = path.split('.');
        const lastKey = keys.pop();
        let current = obj;

        for (const key of keys) {
            if (!current[key] || typeof current[key] !== 'object') {
                current[key] = {};
            }
            current = current[key];
        }

        current[lastKey] = value;
        return obj;
    }

    /**
     * Wait for condition to be true
     * @param {function} condition - Condition function
     * @param {number} timeout - Timeout in milliseconds
     * @param {number} interval - Check interval in milliseconds
     * @returns {promise} - Promise that resolves when condition is true
     */
    static async waitFor(condition, timeout = 5000, interval = 100) {
        const startTime = Date.now();

        while (Date.now() - startTime < timeout) {
            if (await condition()) {
                return true;
            }
            await this.sleep(interval);
        }

        throw new Error('Timeout waiting for condition');
    }
}

module.exports = Helpers;