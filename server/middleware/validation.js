/**
 * server/middleware/validation.js
 * Backend input validation middleware
 */

/**
 * STRICT: Validate username
 * ONLY letters, hyphens, underscores
 * NO numbers allowed
 */
function validateUsername(username) {
    if (!username) {
        return { valid: false, error: 'Username is required' };
    }

    if (username.length < 3 || username.length > 20) {
        return { valid: false, error: 'Username must be 3-20 characters' };
    }

    // STRICT: ONLY letters, hyphens, underscores
    if (!/^[a-zA-Z_-]+$/.test(username)) {
        if (/[0-9]/.test(username)) {
            return { valid: false, error: 'Username cannot contain numbers' };
        }
        return { valid: false, error: 'Username can only contain letters, hyphens, and underscores' };
    }

    return { valid: true };
}

/**
 * STRICT: Validate full name
 * ONLY letters, spaces, hyphens
 * NO numbers allowed
 */
function validateFullName(name) {
    if (!name) {
        return { valid: false, error: 'Full name is required' };
    }

    if (name.length < 2 || name.length > 50) {
        return { valid: false, error: 'Name must be 2-50 characters' };
    }

    // STRICT: ONLY letters, spaces, hyphens
    if (!/^[a-zA-Z\s-]+$/.test(name)) {
        if (/[0-9]/.test(name)) {
            return { valid: false, error: 'Name cannot contain numbers' };
        }
        return { valid: false, error: 'Name can only contain letters, spaces, and hyphens' };
    }

    if (!/[a-zA-Z]/.test(name)) {
        return { valid: false, error: 'Name must contain at least one letter' };
    }

    if (name !== name.trim()) {
        return { valid: false, error: 'Name cannot have leading or trailing spaces' };
    }

    if (name.includes('  ')) {
        return { valid: false, error: 'Name cannot have multiple consecutive spaces' };
    }

    return { valid: true };
}

/**
 * Validate email
 */
function validateEmail(email) {
    if (!email) {
        return { valid: false, error: 'Email is required' };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
        return { valid: false, error: 'Invalid email format' };
    }

    return { valid: true };
}

/**
 * Validate password
 */
function validatePassword(password) {
    if (!password) {
        return { valid: false, error: 'Password is required' };
    }

    if (password.length < 6) {
        return { valid: false, error: 'Password must be at least 6 characters' };
    }

    if (password.length > 100) {
        return { valid: false, error: 'Password is too long' };
    }

    return { valid: true };
}

module.exports = {
    validateUsername,
    validateFullName,
    validateEmail,
    validatePassword
};