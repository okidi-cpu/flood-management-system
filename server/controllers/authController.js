/**
 * server/controllers/authController.js
 * Updated with backend validation
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const {
    validateUsername,
    validateFullName,
    validateEmail,
    validatePassword
} = require('../middleware/validation');

class AuthController {
    static async register(req, res) {
        try {
            const { username, email, password, full_name } = req.body;

            const usernameValidation = validateUsername(username);
            if (!usernameValidation.valid) {
                logger.warn('Registration: Invalid username', { username });
                return res.status(400).json({
                    success: false,
                    message: usernameValidation.error
                });
            }

            const nameValidation = validateFullName(full_name);
            if (!nameValidation.valid) {
                logger.warn('Registration: Invalid name', { full_name });
                return res.status(400).json({
                    success: false,
                    message: nameValidation.error
                });
            }

            const emailValidation = validateEmail(email);
            if (!emailValidation.valid) {
                logger.warn('Registration: Invalid email', { email });
                return res.status(400).json({
                    success: false,
                    message: emailValidation.error
                });
            }

            const passwordValidation = validatePassword(password);
            if (!passwordValidation.valid) {
                logger.warn('Registration: Invalid password');
                return res.status(400).json({
                    success: false,
                    message: passwordValidation.error
                });
            }

            const existingUsername = await User.findByUsername(username);
            if (existingUsername) {
                logger.warn('Registration: Username already exists', { username });
                return res.status(409).json({
                    success: false,
                    message: 'Username already exists'
                });
            }

            const existingEmail = await User.findByEmail(email);
            if (existingEmail) {
                logger.warn('Registration: Email already exists', { email });
                return res.status(409).json({
                    success: false,
                    message: 'Email already registered'
                });
            }

            const user = await User.create({
                username,
                email,
                password,
                full_name,
                role: 'Viewer'
            });

            logger.info('User registered successfully', { userId: user.id });

            return res.status(201).json({
                success: true,
                message: 'Registration successful',
                data: {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    full_name: user.full_name
                }
            });

        } catch (error) {
            logger.error('Registration error:', error);
            return res.status(500).json({
                success: false,
                message: 'Registration failed'
            });
        }
    }

    static async login(req, res) {
        try {
            const { username, password } = req.body;

            const usernameValidation = validateUsername(username);
            if (!usernameValidation.valid) {
                logger.warn('Login: Invalid username format', { username });
                return res.status(400).json({
                    success: false,
                    message: usernameValidation.error
                });
            }

            const passwordValidation = validatePassword(password);
            if (!passwordValidation.valid) {
                logger.warn('Login: Invalid password format');
                return res.status(400).json({
                    success: false,
                    message: passwordValidation.error
                });
            }

            const user = await User.findByUsername(username);
            if (!user) {
                logger.warn('Login: User not found', { username });
                return res.status(401).json({
                    success: false,
                    message: 'Invalid username or password'
                });
            }

            if (user.status && user.status.toLowerCase() !== 'active') {
                logger.warn('Login: User inactive', { username });
                return res.status(401).json({
                    success: false,
                    message: 'User account is not active'
                });
            }

            const isPasswordValid = await User.verifyPassword(password, user.password);
            if (!isPasswordValid) {
                logger.warn('Login: Invalid password', { username });
                return res.status(401).json({
                    success: false,
                    message: 'Invalid username or password'
                });
            }

            const token = jwt.sign(
                {
                    id: user.id,
                    username: user.username,
                    role: user.role
                },
                process.env.JWT_SECRET || 'dev-secret',
                { expiresIn: '24h' }
            );

            logger.info('Login successful', { userId: user.id });

            return res.status(200).json({
                success: true,
                message: 'Login successful',
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    email: user.email,          // ✅ ADDED
                    full_name: user.full_name,
                    role: user.role
                }
            });

        } catch (error) {
            logger.error('Login error: ' + error.message);
            console.error(error);
            return res.status(500).json({
                success: false,
                message: 'Login failed'
            });
        }
    }
}

// ✅ FIXED EXPORT
module.exports = {
    register: AuthController.register,
    login: AuthController.login
};