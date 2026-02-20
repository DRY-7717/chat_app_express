const pool = require('../config/database');

class MessageRepository {
  // Simpan semua jenis pesan ke database untuk history
  async save({ username, message, type, target }) {
    const query = `
      INSERT INTO chat_messages (username, message, type, target, sent_at)
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING *
    `;
    const { rows } = await pool.query(query, [username, message, type, target]);
    return rows[0];
  }

  // Ambil history broadcast (semua orang bisa lihat)
  async getBroadcastHistory(limit = 50) {
    const { rows } = await pool.query(
      `SELECT * FROM chat_messages 
       WHERE type = 'broadcast' 
       ORDER BY sent_at DESC LIMIT $1`,
      [limit]
    );
    return rows.reverse(); // kembalikan dari yang terlama
  }

  // Ambil history private antara dua user (dua arah)
  async getPrivateHistory(userA, userB, limit = 50) {
    const { rows } = await pool.query(
      `SELECT * FROM chat_messages
       WHERE type = 'private'
         AND (
           (username = $1 AND target = $2) OR
           (username = $2 AND target = $1)
         )
       ORDER BY sent_at DESC LIMIT $3`,
      [userA, userB, limit]
    );
    return rows.reverse();
  }

  // Ambil history group
  async getGroupHistory(groupName, limit = 50) {
    const { rows } = await pool.query(
      `SELECT * FROM chat_messages
       WHERE type = 'group' AND target = $1
       ORDER BY sent_at DESC LIMIT $2`,
      [groupName, limit]
    );
    return rows.reverse();
  }
}

module.exports = new MessageRepository();