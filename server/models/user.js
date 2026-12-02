const database = require('../config/database');
const bcrypt = require('bcrypt');

class User {
    static async findByUsername(username) {
        try {
            const connection = await database.pool.getConnection();
            const [rows] = await connection.query('SELECT * FROM users WHERE username = ?', [username]);
            connection.release();
            return rows.length > 0 ? rows[0] : null;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const connection = await database.pool.getConnection();
            const [rows] = await connection.query('SELECT * FROM users WHERE id = ?', [id]);
            connection.release();
            return rows.length > 0 ? rows[0] : null;
        } catch (error) {
            throw error;
        }
    }

    static async create(userData) {
        try {
            const { username, email, password, full_name, role = 'Viewer' } = userData;
            const connection = await database.pool.getConnection();
            const hashedPassword = await bcrypt.hash(password, 10);
            const [result] = await connection.query(
                'INSERT INTO users (username, email, password, full_name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
                [username, email, hashedPassword, full_name, role, userData.status || 'active']
            );
            connection.release();
            return { id: result.insertId, username, email, full_name, role, status: userData.status || 'active' };
        } catch (error) {
            throw error;
        }
    }

    static async findByEmail(email) {
        try {
            const connection = await database.pool.getConnection();
            const [rows] = await connection.query('SELECT * FROM users WHERE email = ?', [email]);
            connection.release();
            return rows.length > 0 ? rows[0] : null;
        } catch (error) {
            throw error;
        }
    }

    static async update(id, updateData) {
        try {
            const connection = await database.pool.getConnection();
            const fields = Object.keys(updateData).map(key => `${key} = ?`).join(', ');
            const values = Object.values(updateData);
            
            const [result] = await connection.query(
                `UPDATE users SET ${fields} WHERE id = ?`,
                [...values, id]
            );
            connection.release();
            return result.affectedRows > 0;
        } catch (error) {
            throw error;
        }
    }

    // ✅ New method to verify password
    static async verifyPassword(plainPassword, hashedPassword) {
        return await bcrypt.compare(plainPassword, hashedPassword);
    }

    // Find users with filters and pagination
    static async find(filters = {}, limit = 20, offset = 0) {
        try {
            const connection = await database.pool.getConnection();
            
            let query = 'SELECT * FROM users WHERE 1=1';
            const params = [];
            
            if (filters.role) {
                query += ' AND role = ?';
                params.push(filters.role);
            }
            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }
            
            query += ' LIMIT ? OFFSET ?';
            params.push(limit, offset);
            
            const [rows] = await connection.query(query, params);
            connection.release();
            return rows;
        } catch (error) {
            throw error;
        }
    }

    // Count users with optional filters
    static async count(filters = {}) {
        try {
            const connection = await database.pool.getConnection();
            
            let query = 'SELECT COUNT(*) as total FROM users WHERE 1=1';
            const params = [];
            
            if (filters.role) {
                query += ' AND role = ?';
                params.push(filters.role);
            }
            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }
            
            const [rows] = await connection.query(query, params);
            connection.release();
            return rows[0].total;
        } catch (error) {
            throw error;
        }
    }

    // Search users by username, email, or full_name
    static async search(query, limit = 20) {
        try {
            const connection = await database.pool.getConnection();
            const searchQuery = `%${query}%`;
            
            const [rows] = await connection.query(
                `SELECT * FROM users 
                 WHERE username LIKE ? OR email LIKE ? OR full_name LIKE ?
                 LIMIT ?`,
                [searchQuery, searchQuery, searchQuery, limit]
            );
            connection.release();
            return rows;
        } catch (error) {
            throw error;
        }
    }

    // Delete user by ID (static method)
    static async deleteById(id) {
        try {
            const connection = await database.pool.getConnection();
            await connection.query('DELETE FROM users WHERE id = ?', [id]);
            connection.release();
            return true;
        } catch (error) {
            throw error;
        }
    }

    // Delete user instance
    async delete() {
        try {
            const connection = await database.pool.getConnection();
            await connection.query('DELETE FROM users WHERE id = ?', [this.id]);
            connection.release();
            return true;
        } catch (error) {
            throw error;
        }
    }
}

module.exports = User;