// server/utils/websocketManager.js - WebSocket Manager

const logger = require('./logger');

/**
 * WebSocket Manager
 * Handles real-time communication with connected clients
 */
class WebSocketManager {
    constructor() {
        this.io = null;
        this.connectedUsers = new Map();
        this.userSockets = new Map();
        this.rooms = new Map();
        this.messageQueue = [];
        this.maxQueueSize = 1000;
    }

    /**
     * Initialize WebSocket server
     * @param {object} io - Socket.io instance
     */
    initialize(io) {
        this.io = io;
        
        // Configure socket.io
        this.io.on('connection', (socket) => {
            logger.info('User connected', { socketId: socket.id });
            
            // Handle user join
            socket.on('join', (data) => this.handleUserJoin(socket, data));
            
            // Handle disconnect
            socket.on('disconnect', () => this.handleUserDisconnect(socket));
            
            // Handle room join
            socket.on('joinRoom', (data) => this.handleJoinRoom(socket, data));
            
            // Handle room leave
            socket.on('leaveRoom', (data) => this.handleLeaveRoom(socket, data));
        });

        console.log("WebSocket initialized");
    }

    /**
     * Handle user join
     * @param {object} socket - Socket connection
     * @param {object} data - User data
     */
    handleUserJoin(socket, data) {
        try {
            const { userId, username } = data;

            if (!userId || !username) {
                logger.warn('Invalid join data', { socketId: socket.id });
                return;
            }

            // Store user connection
            this.connectedUsers.set(userId, {
                socketId: socket.id,
                username,
                joinedAt: new Date(),
                status: 'online'
            });

            // Map socket to user
            this.userSockets.set(socket.id, userId);

            logger.info('User joined', {
                userId,
                username,
                socketId: socket.id
            });

            // Broadcast user online status
            this.broadcastUserStatus('online', userId, username);

            // Send current user count
            this.broadcastUserCount();
        } catch (error) {
            logger.error('Error handling user join:', error);
        }
    }

    /**
     * Handle user disconnect
     * @param {object} socket - Socket connection
     */
    handleUserDisconnect(socket) {
        try {
            const userId = this.userSockets.get(socket.id);

            if (userId) {
                const user = this.connectedUsers.get(userId);
                
                this.connectedUsers.delete(userId);
                this.userSockets.delete(socket.id);

                logger.info('User disconnected', {
                    userId,
                    username: user?.username,
                    socketId: socket.id
                });

                // Broadcast user offline status
                if (user) {
                    this.broadcastUserStatus('offline', userId, user.username);
                }

                // Update user count
                this.broadcastUserCount();
            }
        } catch (error) {
            logger.error('Error handling user disconnect:', error);
        }
    }

    /**
     * Handle room join
     * @param {object} socket - Socket connection
     * @param {object} data - Room data
     */
    handleJoinRoom(socket, data) {
        try {
            const { roomName } = data;

            if (!roomName) {
                logger.warn('Invalid room join data', { socketId: socket.id });
                return;
            }

            socket.join(roomName);

            if (!this.rooms.has(roomName)) {
                this.rooms.set(roomName, new Set());
            }

            this.rooms.get(roomName).add(socket.id);

            logger.info('User joined room', {
                socketId: socket.id,
                roomName,
                roomSize: this.rooms.get(roomName).size
            });
        } catch (error) {
            logger.error('Error handling room join:', error);
        }
    }

    /**
     * Handle room leave
     * @param {object} socket - Socket connection
     * @param {object} data - Room data
     */
    handleLeaveRoom(socket, data) {
        try {
            const { roomName } = data;

            if (!roomName) {
                logger.warn('Invalid room leave data', { socketId: socket.id });
                return;
            }

            socket.leave(roomName);

            const room = this.rooms.get(roomName);
            if (room) {
                room.delete(socket.id);
                if (room.size === 0) {
                    this.rooms.delete(roomName);
                }
            }

            logger.info('User left room', {
                socketId: socket.id,
                roomName
            });
        } catch (error) {
            logger.error('Error handling room leave:', error);
        }
    }

    /**
     * Broadcast flood alert to all connected users
     * @param {object} alertData - Alert data
     */
    broadcastAlert(alertData) {
        try {
            const message = {
                type: 'alert',
                timestamp: new Date(),
                data: alertData
            };

            this.io.emit('floodAlert', message);
            this.queueMessage(message);

            logger.info('Flood alert broadcasted', {
                locationId: alertData.location_id,
                riskLevel: alertData.risk_level
            });
        } catch (error) {
            logger.error('Error broadcasting alert:', error);
        }
    }

    /**
     * Broadcast water level update
     * @param {object} waterLevelData - Water level data
     */
    broadcastWaterLevelUpdate(waterLevelData) {
        try {
            const message = {
                type: 'waterLevelUpdate',
                timestamp: new Date(),
                data: waterLevelData
            };

            this.io.emit('waterLevelUpdate', message);
            this.queueMessage(message);

            logger.debug('Water level update broadcasted', {
                locationId: waterLevelData.location_id,
                level: waterLevelData.level
            });
        } catch (error) {
            logger.error('Error broadcasting water level update:', error);
        }
    }

    /**
     * Broadcast flood risk update
     * @param {object} riskData - Risk data
     */
    broadcastFloodRiskUpdate(riskData) {
        try {
            const message = {
                type: 'floodRiskUpdate',
                timestamp: new Date(),
                data: riskData
            };

            this.io.emit('floodRiskUpdate', message);
            this.queueMessage(message);

            logger.info('Flood risk update broadcasted', {
                locationId: riskData.location_id,
                riskLevel: riskData.risk_level
            });
        } catch (error) {
            logger.error('Error broadcasting flood risk update:', error);
        }
    }

    /**
     * Broadcast system status update
     * @param {object} statusData - Status data
     */
    broadcastSystemStatus(statusData) {
        try {
            const message = {
                type: 'systemStatus',
                timestamp: new Date(),
                data: statusData
            };

            this.io.emit('systemStatus', message);
            this.queueMessage(message);

            logger.info('System status update broadcasted', {
                status: statusData.status,
                timestamp: statusData.timestamp
            });
        } catch (error) {
            logger.error('Error broadcasting system status:', error);
        }
    }

    /**
     * Broadcast user count to all clients
     */
    broadcastUserCount() {
        try {
            const userCount = this.connectedUsers.size;
            const message = {
                type: 'userCount',
                timestamp: new Date(),
                count: userCount
            };

            this.io.emit('userCount', message);

            logger.debug('User count broadcasted', { count: userCount });
        } catch (error) {
            logger.error('Error broadcasting user count:', error);
        }
    }

    /**
     * Broadcast user status change
     * @param {string} status - Status (online/offline)
     * @param {number} userId - User ID
     * @param {string} username - Username
     */
    broadcastUserStatus(status, userId, username) {
        try {
            const message = {
                type: 'userStatus',
                timestamp: new Date(),
                userId,
                username,
                status
            };

            this.io.emit('userStatus', message);
            this.queueMessage(message);

            logger.info('User status broadcasted', {
                userId,
                username,
                status
            });
        } catch (error) {
            logger.error('Error broadcasting user status:', error);
        }
    }

    /**
     * Send notification to specific user
     * @param {number} userId - User ID
     * @param {object} notificationData - Notification data
     */
    notifyUser(userId, notificationData) {
        try {
            const user = this.connectedUsers.get(userId);

            if (!user) {
                logger.warn('User not connected', { userId });
                return false;
            }

            const message = {
                type: 'notification',
                timestamp: new Date(),
                data: notificationData
            };

            this.io.to(user.socketId).emit('notification', message);

            logger.info('User notified', {
                userId,
                notificationType: notificationData.type
            });

            return true;
        } catch (error) {
            logger.error('Error notifying user:', error);
            return false;
        }
    }

    /**
     * Broadcast to room
     * @param {string} roomName - Room name
     * @param {string} eventName - Event name
     * @param {object} data - Event data
     */
    broadcastToRoom(roomName, eventName, data) {
        try {
            const message = {
                type: eventName,
                timestamp: new Date(),
                data
            };

            this.io.to(roomName).emit(eventName, message);

            logger.debug('Room broadcast', {
                roomName,
                eventName
            });
        } catch (error) {
            logger.error('Error broadcasting to room:', error);
        }
    }

    /**
     * Get connected users
     * @returns {array} - Array of connected users
     */
    getConnectedUsers() {
        try {
            const users = [];

            this.connectedUsers.forEach((user, userId) => {
                users.push({
                    userId,
                    ...user
                });
            });

            return users;
        } catch (error) {
            logger.error('Error getting connected users:', error);
            return [];
        }
    }

    /**
     * Get user connection info
     * @param {number} userId - User ID
     * @returns {object} - User connection info
     */
    getUserInfo(userId) {
        try {
            const user = this.connectedUsers.get(userId);

            if (!user) {
                return null;
            }

            return {
                userId,
                ...user
            };
        } catch (error) {
            logger.error('Error getting user info:', error);
            return null;
        }
    }

    /**
     * Check if user is connected
     * @param {number} userId - User ID
     * @returns {boolean} - True if connected
     */
    isUserConnected(userId) {
        return this.connectedUsers.has(userId);
    }

    /**
     * Get online user count
     * @returns {number} - Number of connected users
     */
    getOnlineUserCount() {
        return this.connectedUsers.size;
    }

    /**
     * Get room info
     * @param {string} roomName - Room name
     * @returns {object} - Room info
     */
    getRoomInfo(roomName) {
        try {
            const room = this.rooms.get(roomName);

            if (!room) {
                return null;
            }

            return {
                roomName,
                userCount: room.size,
                users: Array.from(room)
            };
        } catch (error) {
            logger.error('Error getting room info:', error);
            return null;
        }
    }

    /**
     * Get all rooms
     * @returns {array} - Array of room names
     */
    getAllRooms() {
        try {
            return Array.from(this.rooms.keys());
        } catch (error) {
            logger.error('Error getting all rooms:', error);
            return [];
        }
    }

    /**
     * Queue message for persistence
     * @param {object} message - Message to queue
     */
    queueMessage(message) {
        try {
            if (this.messageQueue.length >= this.maxQueueSize) {
                // Remove oldest message
                this.messageQueue.shift();
            }

            this.messageQueue.push(message);

            logger.debug('Message queued', {
                type: message.type,
                queueSize: this.messageQueue.length
            });
        } catch (error) {
            logger.error('Error queueing message:', error);
        }
    }

    /**
     * Get queued messages
     * @param {number} limit - Maximum messages to return
     * @returns {array} - Queued messages
     */
    getQueuedMessages(limit = 100) {
        try {
            const startIndex = Math.max(0, this.messageQueue.length - limit);
            return this.messageQueue.slice(startIndex);
        } catch (error) {
            logger.error('Error getting queued messages:', error);
            return [];
        }
    }

    /**
     * Clear message queue
     */
    clearMessageQueue() {
        try {
            const clearedCount = this.messageQueue.length;
            this.messageQueue = [];

            logger.info('Message queue cleared', { clearedCount });
        } catch (error) {
            logger.error('Error clearing message queue:', error);
        }
    }

    /**
     * Get statistics
     * @returns {object} - WebSocket statistics
     */
    getStatistics() {
        try {
            return {
                connectedUsers: this.connectedUsers.size,
                rooms: this.rooms.size,
                queuedMessages: this.messageQueue.length,
                maxQueueSize: this.maxQueueSize,
                timestamp: new Date()
            };
        } catch (error) {
            logger.error('Error getting statistics:', error);
            return {
                connectedUsers: 0,
                rooms: 0,
                queuedMessages: 0,
                maxQueueSize: this.maxQueueSize
            };
        }
    }

    /**
     * Disconnect user
     * @param {number} userId - User ID
     */
    disconnectUser(userId) {
        try {
            const user = this.connectedUsers.get(userId);

            if (!user) {
                logger.warn('User not found', { userId });
                return false;
            }

            const socket = this.io.sockets.sockets.get(user.socketId);

            if (socket) {
                socket.disconnect();
                logger.info('User disconnected', { userId });
                return true;
            }

            return false;
        } catch (error) {
            logger.error('Error disconnecting user:', error);
            return false;
        }
    }

    /**
     * Send error to user
     * @param {number} userId - User ID
     * @param {object} errorData - Error data
     */
    sendErrorToUser(userId, errorData) {
        try {
            const user = this.connectedUsers.get(userId);

            if (!user) {
                logger.warn('User not connected for error', { userId });
                return false;
            }

            const message = {
                type: 'error',
                timestamp: new Date(),
                data: errorData
            };

            this.io.to(user.socketId).emit('error', message);

            logger.warn('Error sent to user', {
                userId,
                errorCode: errorData.code
            });

            return true;
        } catch (error) {
            logger.error('Error sending error to user:', error);
            return false;
        }
    }

    /**
     * Broadcast chart data update
     * @param {object} chartData - Chart data
     */
    broadcastChartData(chartData) {
        try {
            const message = {
                type: 'chartData',
                timestamp: new Date(),
                data: chartData
            };

            this.io.emit('chartData', message);
            this.queueMessage(message);

            logger.debug('Chart data broadcasted', {
                chartType: chartData.type
            });
        } catch (error) {
            logger.error('Error broadcasting chart data:', error);
        }
    }

    /**
     * Broadcast dashboard update
     * @param {object} dashboardData - Dashboard data
     */
    broadcastDashboardUpdate(dashboardData) {
        try {
            const message = {
                type: 'dashboardUpdate',
                timestamp: new Date(),
                data: dashboardData
            };

            this.io.emit('dashboardUpdate', message);
            this.queueMessage(message);

            logger.info('Dashboard update broadcasted');
        } catch (error) {
            logger.error('Error broadcasting dashboard update:', error);
        }
    }

    /**
     * Broadcast location update
     * @param {object} locationData - Location data
     */
    broadcastLocationUpdate(locationData) {
        try {
            const message = {
                type: 'locationUpdate',
                timestamp: new Date(),
                data: locationData
            };

            this.io.emit('locationUpdate', message);
            this.queueMessage(message);

            logger.debug('Location update broadcasted', {
                locationId: locationData.location_id
            });
        } catch (error) {
            logger.error('Error broadcasting location update:', error);
        }
    }
}

// Export singleton instance
module.exports = new WebSocketManager();