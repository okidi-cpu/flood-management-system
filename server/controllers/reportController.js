/**
 * server/controllers/reportController.js
 * Generate and download reports in PDF format
 */

const { pool } = require('../config/database');
const logger = require('../utils/logger');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

class ReportController {

    /**
     * Generate monthly report
     */
    static async generateMonthlyReport(req, res) {
        try {
            const { month, year } = req.query;
            
            if (!month || !year) {
                return res.status(400).json({
                    success: false,
                    message: 'Month and year are required parameters'
                });
            }

            // Get incidents for the specified month
            const [incidents] = await pool.query(`
                SELECT
                    i.id,
                    i.incident_id,
                    i.location,
                    i.priority,
                    i.status,
                    i.description,
                    i.zone,
                    i.type,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                WHERE MONTH(i.reported_at) = ? AND YEAR(i.reported_at) = ?
                ORDER BY i.reported_at DESC
            `, [month, year]);

            // Get alerts for the month
            const [alerts] = await pool.query(`
                SELECT 
                    a.id,
                    a.title,
                    a.message,
                    a.type,
                    a.zone,
                    a.status,
                    a.created_at,
                    u.username as created_by_name
                FROM alerts a
                LEFT JOIN users u ON u.id = a.created_by
                WHERE MONTH(a.created_at) = ? AND YEAR(a.created_at) = ?
                ORDER BY a.created_at DESC
            `, [month, year]);

            // Get water level readings
            const [waterLevels] = await pool.query(`
                SELECT 
                    wl.zone as location_name,
                    wl.current_level,
                    wl.threshold_level,
                    wl.status,
                    wl.trend,
                    wl.measured_at
                FROM water_levels wl
                WHERE MONTH(wl.measured_at) = ? AND YEAR(wl.measured_at) = ?
                ORDER BY wl.measured_at DESC
                LIMIT 100
            `, [month, year]);

            // Get statistics
            const [stats] = await pool.query(`
                SELECT
                    COUNT(*) as total_incidents,
                    COUNT(CASE WHEN priority = 'Critical' THEN 1 END) as critical_incidents,
                    COUNT(CASE WHEN priority = 'High' THEN 1 END) as high_incidents,
                    COUNT(CASE WHEN priority = 'Medium' THEN 1 END) as medium_incidents,
                    COUNT(CASE WHEN priority = 'Low' THEN 1 END) as low_incidents
                FROM incidents
                WHERE MONTH(created_at) = ? AND YEAR(created_at) = ?
            `, [month, year]);

            // Generate PDF
            const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 
                               'July', 'August', 'September', 'October', 'November', 'December'];
            
            const doc = new PDFDocument();
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="Monthly_Report_${monthNames[month]}_${year}.pdf"`);
            
            doc.pipe(res);

            // Header
            doc.fontSize(28).fillColor('#0066cc').text('FLOOD MANAGEMENT SYSTEM', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(22).fillColor('#333').text('Monthly Report', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(16).fillColor('#666').text(`${monthNames[month]} ${year}`, { align: 'center' });
            doc.moveDown(1);

            // Summary Section
            doc.fontSize(18).fillColor('#0066cc').text('Executive Summary');
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#333');
            doc.text(`This report provides a comprehensive overview of flood management activities for ${monthNames[month]} ${year}.`);
            doc.moveDown(0.5);
            doc.text(`Total Incidents Reported: ${stats[0].total_incidents}`);
            doc.text(`Critical Priority Incidents: ${stats[0].critical_incidents}`);
            doc.text(`High Priority Incidents: ${stats[0].high_incidents}`);
            doc.text(`Medium Priority Incidents: ${stats[0].medium_incidents}`);
            doc.text(`Low Priority Incidents: ${stats[0].low_incidents}`);
            doc.text(`Total Alerts Issued: ${alerts.length}`);
            doc.moveDown(1);

            // Incidents Section
            doc.addPage();
            doc.fontSize(18).fillColor('#0066cc').text('Incident Reports');
            doc.moveDown(0.5);
            
            if (incidents.length === 0) {
                doc.fontSize(12).fillColor('#666').text('No incidents reported during this period.');
            } else {
                incidents.forEach((incident, index) => {
                    if (doc.y > 650) doc.addPage();

                    doc.fontSize(14).fillColor('#333').text(`Incident #${index + 1}`, { underline: true });
                    doc.moveDown(0.3);
                    doc.fontSize(11);
                    doc.text(`ID: ${incident.incident_id}`);
                    doc.text(`Location: ${incident.location}`);
                    doc.text(`Type: ${incident.type}`);
                    doc.text(`Priority: ${incident.priority}`);
                    doc.text(`Status: ${incident.status}`);
                    doc.text(`Zone: ${incident.zone}`);
                    doc.text(`Date: ${new Date(incident.reported_at).toLocaleString()}`);
                    if (incident.description) {
                        doc.text(`Description: ${incident.description}`, { width: 500 });
                    }
                    doc.moveDown(0.5);
                });
            }

            // Alerts Section
            doc.addPage();
            doc.fontSize(18).fillColor('#0066cc').text('Alerts Issued');
            doc.moveDown(0.5);
            
            if (alerts.length === 0) {
                doc.fontSize(12).fillColor('#666').text('No alerts issued during this period.');
            } else {
                alerts.forEach((alert, index) => {
                    if (doc.y > 650) doc.addPage();
                    
                    doc.fontSize(14).fillColor('#333').text(`Alert #${index + 1}`, { underline: true });
                    doc.moveDown(0.3);
                    doc.fontSize(11);
                    doc.text(`Title: ${alert.title}`);
                    doc.text(`Type: ${alert.type}`);
                    doc.text(`Zone: ${alert.zone || 'N/A'}`);
                    doc.text(`Status: ${alert.status}`);
                    doc.text(`Date: ${new Date(alert.created_at).toLocaleString()}`);
                    doc.text(`Message: ${alert.message}`, { width: 500 });
                    doc.moveDown(0.5);
                });
            }

            // Water Levels Section
            doc.addPage();
            doc.fontSize(18).fillColor('#0066cc').text('Water Level Monitoring');
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#333').text(`Latest readings from ${monthNames[month]} ${year}:`);
            doc.moveDown(0.5);

            if (waterLevels.length === 0) {
                doc.fontSize(12).fillColor('#666').text('No water level data available.');
            } else {
                // Show latest reading per zone
                const latestByZone = {};
                waterLevels.forEach(wl => {
                    if (!latestByZone[wl.location_name]) {
                        latestByZone[wl.location_name] = wl;
                    }
                });

                Object.values(latestByZone).forEach(wl => {
                    doc.fontSize(13).fillColor('#333').text(`📍 ${wl.location_name}`, { underline: true });
                    doc.fontSize(11);
                    doc.text(`Current Level: ${wl.current_level}m`);
                    doc.text(`Threshold: ${wl.threshold_level}m`);
                    doc.text(`Status: ${wl.status}`);
                    doc.text(`Trend: ${wl.trend}`);
                    doc.moveDown(0.5);
                });
            }

            // Footer
            doc.addPage();
            doc.fontSize(14).fillColor('#666').text('--- End of Report ---', { align: 'center' });
            doc.moveDown(1);
            doc.fontSize(10).fillColor('#999').text(`Report generated on: ${new Date().toLocaleString()}`, { align: 'center' });
            doc.text('Flood Management System - Automated Reporting', { align: 'center' });

            doc.end();

            logger.logInfo(`Monthly report generated for ${monthNames[month]} ${year}`);

        } catch (error) {
            logger.error('Error generating monthly report: ' + error.message);
            console.error('FULL ERROR:', error);
            res.status(500).json({
                success: false,
                message: 'Error generating monthly report',
                error: error.message
            });
        }
    }

    /**
     * Generate critical incidents report
     */
    static async generateCriticalReport(req, res) {
        try {
            const [incidents] = await pool.query(`
                SELECT
                    i.id,
                    i.incident_id,
                    i.location,
                    i.priority,
                    i.status,
                    i.description,
                    i.zone,
                    i.type,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                WHERE i.priority = 'Critical'
                ORDER BY i.reported_at DESC
            `);

            const doc = new PDFDocument();
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="Critical_Incidents_Report.pdf"');
            
            doc.pipe(res);

            doc.fontSize(26).fillColor('#cc0000').text('CRITICAL INCIDENTS REPORT', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#666').text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
            doc.moveDown(1);

            doc.fontSize(16).fillColor('#333').text(`Total Critical Incidents: ${incidents.length}`);
            doc.moveDown(1);

            if (incidents.length === 0) {
                doc.fontSize(14).fillColor('#666').text('No critical incidents found.', { align: 'center' });
            } else {
                incidents.forEach((incident, index) => {
                    if (doc.y > 650) doc.addPage();

                    doc.fontSize(14).fillColor('#cc0000').text(`Critical Incident #${index + 1}`, { underline: true });
                    doc.moveDown(0.3);
                    doc.fontSize(11).fillColor('#333');
                    doc.text(`ID: ${incident.incident_id}`);
                    doc.text(`Location: ${incident.location}`);
                    doc.text(`Type: ${incident.type}`);
                    doc.text(`Priority: ${incident.priority}`);
                    doc.text(`Status: ${incident.status}`);
                    doc.text(`Zone: ${incident.zone}`);
                    doc.text(`Date: ${new Date(incident.reported_at).toLocaleString()}`);
                    if (incident.description) {
                        doc.text(`Description: ${incident.description}`, { width: 500 });
                    }
                    doc.moveDown(0.5);
                });
            }

            doc.fontSize(10).fillColor('#999').text('--- End of Critical Incidents Report ---', { align: 'center' });
            doc.end();

            logger.logInfo('Critical incidents report generated');

        } catch (error) {
            logger.error('Error generating critical report: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error generating critical report',
                error: error.message
            });
        }
    }

    /**
     * Generate high priority incidents report
     */
    static async generateHighReport(req, res) {
        try {
            const [incidents] = await pool.query(`
                SELECT
                    i.id,
                    i.incident_id,
                    i.location,
                    i.priority,
                    i.status,
                    i.description,
                    i.zone,
                    i.type,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                WHERE i.priority = 'High'
                ORDER BY i.reported_at DESC
            `);

            const doc = new PDFDocument();
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="High_Priority_Report.pdf"');
            
            doc.pipe(res);

            doc.fontSize(26).fillColor('#ff6600').text('HIGH PRIORITY INCIDENTS REPORT', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#666').text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
            doc.moveDown(1);

            doc.fontSize(16).fillColor('#333').text(`Total High Priority Incidents: ${incidents.length}`);
            doc.moveDown(1);

            if (incidents.length === 0) {
                doc.fontSize(14).fillColor('#666').text('No high priority incidents found.', { align: 'center' });
            } else {
                incidents.forEach((incident, index) => {
                    if (doc.y > 650) doc.addPage();

                    doc.fontSize(14).fillColor('#ff6600').text(`High Priority Incident #${index + 1}`, { underline: true });
                    doc.moveDown(0.3);
                    doc.fontSize(11).fillColor('#333');
                    doc.text(`ID: ${incident.incident_id}`);
                    doc.text(`Location: ${incident.location}`);
                    doc.text(`Type: ${incident.type}`);
                    doc.text(`Priority: ${incident.priority}`);
                    doc.text(`Status: ${incident.status}`);
                    doc.text(`Zone: ${incident.zone}`);
                    doc.text(`Date: ${new Date(incident.reported_at).toLocaleString()}`);
                    if (incident.description) {
                        doc.text(`Description: ${incident.description}`, { width: 500 });
                    }
                    doc.moveDown(0.5);
                });
            }

            doc.fontSize(10).fillColor('#999').text('--- End of High Priority Report ---', { align: 'center' });
            doc.end();

            logger.logInfo('High priority report generated');

        } catch (error) {
            logger.error('Error generating high report: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error generating high priority report',
                error: error.message
            });
        }
    }

    /**
     * Generate low priority incidents report
     */
    static async generateLowReport(req, res) {
        try {
            const [incidents] = await pool.query(`
                SELECT
                    i.id,
                    i.incident_id,
                    i.location,
                    i.priority,
                    i.status,
                    i.description,
                    i.zone,
                    i.type,
                    i.reported_at,
                    u.username as reported_by_name
                FROM incidents i
                LEFT JOIN users u ON u.id = i.reported_by
                WHERE i.priority = 'Low'
                ORDER BY i.reported_at DESC
            `);

            const doc = new PDFDocument();
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="Low_Priority_Report.pdf"');
            
            doc.pipe(res);

            doc.fontSize(26).fillColor('#009900').text('LOW PRIORITY INCIDENTS REPORT', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#666').text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
            doc.moveDown(1);

            doc.fontSize(16).fillColor('#333').text(`Total Low Priority Incidents: ${incidents.length}`);
            doc.moveDown(1);

            if (incidents.length === 0) {
                doc.fontSize(14).fillColor('#666').text('No low priority incidents found.', { align: 'center' });
            } else {
                incidents.forEach((incident, index) => {
                    if (doc.y > 650) doc.addPage();

                    doc.fontSize(14).fillColor('#009900').text(`Low Priority Incident #${index + 1}`, { underline: true });
                    doc.moveDown(0.3);
                    doc.fontSize(11).fillColor('#333');
                    doc.text(`ID: ${incident.incident_id}`);
                    doc.text(`Location: ${incident.location}`);
                    doc.text(`Type: ${incident.type}`);
                    doc.text(`Priority: ${incident.priority}`);
                    doc.text(`Status: ${incident.status}`);
                    doc.text(`Zone: ${incident.zone}`);
                    doc.text(`Date: ${new Date(incident.reported_at).toLocaleString()}`);
                    if (incident.description) {
                        doc.text(`Description: ${incident.description}`, { width: 500 });
                    }
                    doc.moveDown(0.5);
                });
            }

            doc.fontSize(10).fillColor('#999').text('--- End of Low Priority Report ---', { align: 'center' });
            doc.end();

            logger.logInfo('Low priority report generated');

        } catch (error) {
            logger.error('Error generating low report: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error generating low priority report',
                error: error.message
            });
        }
    }

    /**
     * Get report statistics
     */
    static async getReportStats(req, res) {
        try {
            const [stats] = await pool.query(`
                SELECT
                    COUNT(*) as total_incidents,
                    COUNT(CASE WHEN priority = 'Critical' THEN 1 END) as critical_count,
                    COUNT(CASE WHEN priority = 'High' THEN 1 END) as high_count,
                    COUNT(CASE WHEN priority = 'Medium' THEN 1 END) as medium_count,
                    COUNT(CASE WHEN priority = 'Low' THEN 1 END) as low_count,
                    COUNT(CASE WHEN MONTH(created_at) = MONTH(CURRENT_DATE())
                              AND YEAR(created_at) = YEAR(CURRENT_DATE())
                         THEN 1 END) as current_month_incidents,
                    COUNT(CASE WHEN MONTH(created_at) = MONTH(CURRENT_DATE() - INTERVAL 1 MONTH)
                              AND YEAR(created_at) = YEAR(CURRENT_DATE() - INTERVAL 1 MONTH)
                         THEN 1 END) as last_month_incidents
                FROM incidents
            `);

            res.json({
                success: true,
                data: stats[0],
                message: 'Report statistics retrieved successfully'
            });

        } catch (error) {
            logger.error('Error getting report stats: ' + error.message);
            res.status(500).json({
                success: false,
                message: 'Error getting report statistics',
                error: error.message
            });
        }
    }
}

module.exports = ReportController;
