require('dotenv').config(); // load .env
const database = require('../server/config/database'); // <- correct path
const bcrypt = require('bcrypt');

async function hashExistingPasswords() {
    try {
        const connection = await database.pool.getConnection();
        const [users] = await connection.query('SELECT id, password FROM users');

        for (let user of users) {
            // Skip if already hashed (bcrypt hashes start with $2)
            if (!user.password.startsWith('$2')) {
                const hashed = await bcrypt.hash(user.password, 10);
                await connection.query('UPDATE users SET password = ? WHERE id = ?', [hashed, user.id]);
                console.log(`✅ Password updated for user ID ${user.id}`);
            }
        }

        connection.release();
        console.log('🎉 All existing passwords hashed successfully!');
    } catch (error) {
        console.error('❌ Error updating passwords:', error);
    }
}

hashExistingPasswords();