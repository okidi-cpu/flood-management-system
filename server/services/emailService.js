// server/services/emailService.js - Email Service

const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

/**
 * Email Service
 * Handles all email operations including notifications, alerts, and reports
 */
class EmailService {
    constructor() {
        this.transporter = null;
        this.initializeTransporter();
    }

    /**
     * Initialize email transporter
     */
    initializeTransporter() {
        try {
            // Check if email is configured
            if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
                logger.warn('Email service not configured - using mock mode');
                this.transporter = null;
                return;
            }

            this.transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: process.env.SMTP_PORT || 587,
                secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASSWORD
                },
                from: process.env.SMTP_FROM || process.env.SMTP_USER,
                rejectUnauthorized: false
            });

            logger.info('Email service initialized', {
                host: process.env.SMTP_HOST,
                port: process.env.SMTP_PORT
            });
        } catch (error) {
            logger.error('Email service initialization error:', error);
            this.transporter = null;
        }
    }

    /**
     * Test email service connection
     * @returns {object} - Test result
     */
    async testConnection() {
        try {
            if (!this.transporter) {
                return {
                    success: false,
                    message: 'Email service not configured',
                    error: 'SMTP credentials not provided'
                };
            }

            await this.transporter.verify();

            logger.info('Email service connection verified');

            return {
                success: true,
                message: 'Email service connection successful',
                provider: process.env.SMTP_HOST
            };
        } catch (error) {
            logger.error('Email service connection test failed:', error);
            return {
                success: false,
                message: 'Email service connection failed',
                error: error.message
            };
        }
    }

    /**
     * Send generic email
     * @param {string} to - Recipient email
     * @param {string} subject - Email subject
     * @param {string} html - Email HTML content
     * @param {string} text - Email text content (optional)
     * @returns {object} - Send result
     */
    async sendEmail(to, subject, html, text = null) {
        try {
            if (!to || !subject || !html) {
                throw new Error('to, subject, and html are required');
            }

            if (!this.transporter) {
                logger.warn('Email not sent - service not configured', { to, subject });
                return {
                    success: false,
                    message: 'Email service not configured',
                    messageId: 'mock-' + Date.now()
                };
            }

            const mailOptions = {
                to,
                subject,
                html,
                text: text || html.replace(/<[^>]*>/g, '') // Strip HTML tags for plain text
            };

            const info = await this.transporter.sendMail(mailOptions);

            logger.info('Email sent successfully', {
                to,
                subject,
                messageId: info.messageId
            });

            return {
                success: true,
                message: 'Email sent successfully',
                messageId: info.messageId,
                response: info.response
            };
        } catch (error) {
            logger.error('Send email error:', error);
            return {
                success: false,
                message: 'Failed to send email',
                error: error.message
            };
        }
    }

    /**
     * Send welcome email to new user
     * @param {object} user - User object
     * @returns {object} - Send result
     */
    async sendWelcomeEmail(user) {
        try {
            const { email, username, full_name } = user;

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #007bff; color: white; padding: 20px; border-radius: 5px; }
                        .content { margin: 20px 0; line-height: 1.6; }
                        .footer { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>Welcome to Flood Management System!</h1>
                        </div>
                        <div class="content">
                            <p>Hello ${full_name || username},</p>
                            <p>Your account has been successfully created. Welcome to the Flood Management System!</p>
                            <p><strong>Account Details:</strong></p>
                            <ul>
                                <li>Username: ${username}</li>
                                <li>Email: ${email}</li>
                            </ul>
                            <p>You can now log in to the system and start monitoring flood situations in real-time.</p>
                            <p><strong>Next Steps:</strong></p>
                            <ol>
                                <li>Log in to your account</li>
                                <li>Complete your profile</li>
                                <li>Set up your notification preferences</li>
                                <li>Start monitoring water levels</li>
                            </ol>
                            <p>If you have any questions or need assistance, please contact our support team.</p>
                        </div>
                        <div class="footer">
                            <p>Flood Management System Team</p>
                            <p>© ${new Date().getFullYear()} All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            return await this.sendEmail(
                email,
                'Welcome to Flood Management System',
                html
            );
        } catch (error) {
            logger.error('Send welcome email error:', error);
            return {
                success: false,
                message: 'Failed to send welcome email',
                error: error.message
            };
        }
    }

    /**
     * Send password reset email
     * @param {object} user - User object
     * @param {string} resetToken - Password reset token
     * @returns {object} - Send result
     */
    async sendPasswordResetEmail(user, resetToken) {
        try {
            const { email, username, full_name } = user;
            const resetLink = `${process.env.APP_URL || 'http://localhost:8000'}/reset-password?token=${resetToken}`;

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #007bff; color: white; padding: 20px; border-radius: 5px; }
                        .content { margin: 20px 0; line-height: 1.6; }
                        .button { display: inline-block; background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                        .warning { background-color: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 5px; margin: 20px 0; }
                        .footer { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>Password Reset Request</h1>
                        </div>
                        <div class="content">
                            <p>Hello ${full_name || username},</p>
                            <p>We received a request to reset your password. Click the button below to create a new password.</p>
                            <a href="${resetLink}" class="button">Reset Password</a>
                            <p>Or copy this link: <a href="${resetLink}">${resetLink}</a></p>
                            <div class="warning">
                                <strong>Security Notice:</strong> This link will expire in 1 hour. If you did not request a password reset, please ignore this email or contact support immediately.
                            </div>
                            <p><strong>Important:</strong></p>
                            <ul>
                                <li>This link is unique and valid for 1 hour only</li>
                                <li>Do not share this link with anyone</li>
                                <li>If you didn't request this, your password is safe</li>
                            </ul>
                        </div>
                        <div class="footer">
                            <p>Flood Management System Team</p>
                            <p>© ${new Date().getFullYear()} All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            return await this.sendEmail(
                email,
                'Password Reset Request - Flood Management System',
                html
            );
        } catch (error) {
            logger.error('Send password reset email error:', error);
            return {
                success: false,
                message: 'Failed to send password reset email',
                error: error.message
            };
        }
    }

    /**
     * Send alert notification
     * @param {object} alertData - Alert data
     * @returns {object} - Send result
     */
    async sendAlertNotification(alertData) {
        try {
            const {
                recipient_email,
                recipient_name,
                alert_type,
                location_name,
                water_level,
                threshold_level,
                risk_level,
                timestamp
            } = alertData;

            const alertColor = {
                'Low': '#28a745',
                'Medium': '#ffc107',
                'High': '#fd7e14',
                'Critical': '#dc3545'
            }[risk_level] || '#007bff';

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .alert-header { background-color: ${alertColor}; color: white; padding: 20px; border-radius: 5px; }
                        .alert-body { margin: 20px 0; padding: 15px; background-color: #f8f9fa; border-left: 4px solid ${alertColor}; }
                        .details { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin: 20px 0; }
                        .detail-item { padding: 10px; background-color: white; border: 1px solid #ddd; border-radius: 5px; }
                        .detail-label { font-weight: bold; color: #666; }
                        .detail-value { color: #333; font-size: 16px; margin-top: 5px; }
                        .action-button { background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0; }
                        .footer { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="alert-header">
                            <h1>${alert_type} Alert - ${risk_level} Risk</h1>
                        </div>
                        <div class="alert-body">
                            <p>Hello ${recipient_name},</p>
                            <p>A flood alert has been triggered at <strong>${location_name}</strong>.</p>
                            
                            <div class="details">
                                <div class="detail-item">
                                    <div class="detail-label">Location:</div>
                                    <div class="detail-value">${location_name}</div>
                                </div>
                                <div class="detail-item">
                                    <div class="detail-label">Alert Type:</div>
                                    <div class="detail-value">${alert_type}</div>
                                </div>
                                <div class="detail-item">
                                    <div class="detail-label">Water Level:</div>
                                    <div class="detail-value">${water_level} m</div>
                                </div>
                                <div class="detail-item">
                                    <div class="detail-label">Threshold:</div>
                                    <div class="detail-value">${threshold_level} m</div>
                                </div>
                                <div class="detail-item">
                                    <div class="detail-label">Risk Level:</div>
                                    <div class="detail-value">${risk_level}</div>
                                </div>
                                <div class="detail-item">
                                    <div class="detail-label">Timestamp:</div>
                                    <div class="detail-value">${timestamp}</div>
                                </div>
                            </div>
                            
                            <p>Please log in to the system immediately to take necessary action.</p>
                            <a href="${process.env.APP_URL || 'http://localhost:8000'}/dashboard" class="action-button">View Dashboard</a>
                        </div>
                        <div class="footer">
                            <p><strong>Important:</strong> This is an automated alert. If you have questions, contact your system administrator.</p>
                            <p>Flood Management System Team</p>
                            <p>© ${new Date().getFullYear()} All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            return await this.sendEmail(
                recipient_email,
                `ALERT: ${alert_type} - ${location_name} [${risk_level}]`,
                html
            );
        } catch (error) {
            logger.error('Send alert notification error:', error);
            return {
                success: false,
                message: 'Failed to send alert notification',
                error: error.message
            };
        }
    }

    /**
     * Send system report email
     * @param {object} reportData - Report data
     * @returns {object} - Send result
     */
    async sendReportEmail(reportData) {
        try {
            const {
                recipient_email,
                recipient_name,
                report_type,
                report_period,
                total_alerts,
                critical_alerts,
                locations_monitored,
                average_water_level,
                data_url
            } = reportData;

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #007bff; color: white; padding: 20px; border-radius: 5px; }
                        .content { margin: 20px 0; line-height: 1.6; }
                        .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin: 20px 0; }
                        .stat-card { background-color: #f8f9fa; padding: 15px; border-radius: 5px; border-left: 4px solid #007bff; }
                        .stat-value { font-size: 24px; font-weight: bold; color: #007bff; }
                        .stat-label { color: #666; margin-top: 5px; }
                        .download-button { background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; margin: 20px 0; }
                        .footer { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>${report_type} Report</h1>
                            <p>Period: ${report_period}</p>
                        </div>
                        <div class="content">
                            <p>Hello ${recipient_name},</p>
                            <p>Your system report for <strong>${report_period}</strong> is ready.</p>
                            
                            <div class="stats">
                                <div class="stat-card">
                                    <div class="stat-value">${total_alerts}</div>
                                    <div class="stat-label">Total Alerts</div>
                                </div>
                                <div class="stat-card">
                                    <div class="stat-value">${critical_alerts}</div>
                                    <div class="stat-label">Critical Alerts</div>
                                </div>
                                <div class="stat-card">
                                    <div class="stat-value">${locations_monitored}</div>
                                    <div class="stat-label">Locations Monitored</div>
                                </div>
                                <div class="stat-card">
                                    <div class="stat-value">${average_water_level.toFixed(2)} m</div>
                                    <div class="stat-label">Avg Water Level</div>
                                </div>
                            </div>
                            
                            <p>Detailed report data is available below:</p>
                            ${data_url ? `<a href="${data_url}" class="download-button">Download Report</a>` : ''}
                            
                            <p>For detailed insights and analysis, please log in to your dashboard.</p>
                        </div>
                        <div class="footer">
                            <p>Flood Management System Team</p>
                            <p>© ${new Date().getFullYear()} All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            return await this.sendEmail(
                recipient_email,
                `System Report: ${report_type} - ${report_period}`,
                html
            );
        } catch (error) {
            logger.error('Send report email error:', error);
            return {
                success: false,
                message: 'Failed to send report email',
                error: error.message
            };
        }
    }

    /**
     * Send bulk email
     * @param {array} recipients - Array of recipient emails
     * @param {string} subject - Email subject
     * @param {string} html - Email HTML content
     * @returns {object} - Send result
     */
    async sendBulkEmail(recipients, subject, html) {
        try {
            if (!Array.isArray(recipients) || recipients.length === 0) {
                throw new Error('recipients must be a non-empty array');
            }

            const results = {
                success: 0,
                failed: 0,
                errors: []
            };

            for (const recipient of recipients) {
                try {
                    const result = await this.sendEmail(recipient, subject, html);
                    if (result.success) {
                        results.success++;
                    } else {
                        results.failed++;
                        results.errors.push({
                            recipient,
                            error: result.error
                        });
                    }
                } catch (error) {
                    results.failed++;
                    results.errors.push({
                        recipient,
                        error: error.message
                    });
                }
            }

            logger.info('Bulk email sent', {
                total: recipients.length,
                success: results.success,
                failed: results.failed
            });

            return {
                success: results.failed === 0,
                message: `Sent to ${results.success} recipients, ${results.failed} failed`,
                ...results
            };
        } catch (error) {
            logger.error('Send bulk email error:', error);
            return {
                success: false,
                message: 'Failed to send bulk email',
                error: error.message
            };
        }
    }

    /**
     * Send email to admin
     * @param {string} subject - Email subject
     * @param {string} html - Email HTML content
     * @returns {object} - Send result
     */
    async sendAdminEmail(subject, html) {
        try {
            const adminEmail = process.env.ADMIN_EMAIL || process.env.SMTP_USER;

            if (!adminEmail) {
                throw new Error('Admin email not configured');
            }

            return await this.sendEmail(adminEmail, subject, html);
        } catch (error) {
            logger.error('Send admin email error:', error);
            return {
                success: false,
                message: 'Failed to send admin email',
                error: error.message
            };
        }
    }

    /**
     * Send verification email
     * @param {object} user - User object
     * @param {string} verificationCode - Verification code
     * @returns {object} - Send result
     */
    async sendVerificationEmail(user, verificationCode) {
        try {
            const { email, username, full_name } = user;
            const verificationLink = `${process.env.APP_URL || 'http://localhost:8000'}/verify?code=${verificationCode}`;

            const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #007bff; color: white; padding: 20px; border-radius: 5px; }
                        .content { margin: 20px 0; line-height: 1.6; }
                        .code { background-color: #f8f9fa; padding: 15px; border-radius: 5px; font-family: monospace; font-size: 18px; text-align: center; margin: 20px 0; }
                        .button { display: inline-block; background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                        .footer { background-color: #f8f9fa; padding: 15px; border-radius: 5px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>Email Verification</h1>
                        </div>
                        <div class="content">
                            <p>Hello ${full_name || username},</p>
                            <p>Please verify your email address to complete your registration.</p>
                            <a href="${verificationLink}" class="button">Verify Email</a>
                            <p>Or use this verification code:</p>
                            <div class="code">${verificationCode}</div>
                            <p>This link will expire in 24 hours.</p>
                        </div>
                        <div class="footer">
                            <p>Flood Management System Team</p>
                            <p>© ${new Date().getFullYear()} All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            return await this.sendEmail(
                email,
                'Email Verification - Flood Management System',
                html
            );
        } catch (error) {
            logger.error('Send verification email error:', error);
            return {
                success: false,
                message: 'Failed to send verification email',
                error: error.message
            };
        }
    }
}

// Export singleton instance
module.exports = new EmailService();