const messageRepository = require('../repositories/messageRepository');
const clientManager = require('../utils/clientManager');
const pool = require('../config/database');

class ChatService {
  // ---------- BROADCAST ----------
  // Kirim pesan ke semua user yang sedang online
  async broadcast(senderUsername, message) {
    // Simpan dulu ke DB
    const saved = await messageRepository.save({
      username: senderUsername,
      message,
      type: 'broadcast',
      target: null,
    });

    // Bangun payload yang akan dikirim ke semua client
    const payload = {
      type: 'broadcast',
      from: senderUsername,
      message,
      sent_at: saved.sent_at,
    };

    // Kirim ke semua client online (termasuk pengirim sendiri
    // supaya dia lihat pesannya masuk ke "room")
    const allClients = clientManager.getAllClients();
    allClients.forEach((ws, username) => {
      this._sendToWs(ws, payload);
    });

    return saved;
  }

  // ---------- PRIVATE MESSAGE ----------
  async sendPrivate(senderUsername, targetUsername, message) {
    const saved = await messageRepository.save({
      username: senderUsername,
      message,
      type: 'private',
      target: targetUsername,
    });

    const payload = {
      type: 'private',
      from: senderUsername,
      message,
      sent_at: saved.sent_at,
    };

    // Kirim ke penerima (kalau online)
    const targetWs = clientManager.getClient(targetUsername);
    if (targetWs) {
      this._sendToWs(targetWs, payload);
    }

    // Kirim juga ke pengirim sebagai konfirmasi (echo)
    const senderWs = clientManager.getClient(senderUsername);
    if (senderWs) {
      this._sendToWs(senderWs, { ...payload, echo: true });
    }

    return {
      saved,
      delivered: !!targetWs, // apakah penerima sedang online?
    };
  }

  // ---------- GROUP MESSAGE ----------
  async sendGroup(senderUsername, groupName, message) {
    // Cek apakah sender adalah anggota group
    const isMember = await this._isGroupMember(groupName, senderUsername);
    if (!isMember) {
      throw new Error(`User ${senderUsername} is not a member of group ${groupName}`);
    }

    const saved = await messageRepository.save({
      username: senderUsername,
      message,
      type: 'group',
      target: groupName,
    });

    const payload = {
      type: 'group',
      group: groupName,
      from: senderUsername,
      message,
      sent_at: saved.sent_at,
    };

    // Ambil semua member group, kirim ke yang online
    const members = await this._getGroupMembers(groupName);
    members.forEach((memberUsername) => {
      const ws = clientManager.getClient(memberUsername);
      if (ws) this._sendToWs(ws, payload);
    });

    return saved;
  }

  // ---------- GROUP MANAGEMENT ----------
  async joinGroup(username, groupName) {
    await pool.query(
      `INSERT INTO group_members (group_name, username) 
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [groupName, username]
    );
    return { groupName, username };
  }

  async leaveGroup(username, groupName) {
    await pool.query(
      `DELETE FROM group_members WHERE group_name = $1 AND username = $2`,
      [groupName, username]
    );
  }

  // ---------- HISTORY ----------
  async getBroadcastHistory() {
    return messageRepository.getBroadcastHistory();
  }

  async getPrivateHistory(userA, userB) {
    return messageRepository.getPrivateHistory(userA, userB);
  }

  async getGroupHistory(groupName) {
    return messageRepository.getGroupHistory(groupName);
  }

  // ---------- HELPERS (private methods) ----------
  async _getGroupMembers(groupName) {
    const { rows } = await pool.query(
      `SELECT username FROM group_members WHERE group_name = $1`,
      [groupName]
    );
    return rows.map((r) => r.username);
  }

  async _isGroupMember(groupName, username) {
    const { rows } = await pool.query(
      `SELECT 1 FROM group_members WHERE group_name = $1 AND username = $2`,
      [groupName, username]
    );
    return rows.length > 0;
  }

  // Helper aman: hanya kirim kalau koneksi masih terbuka
  _sendToWs(ws, data) {
    // readyState === 1 berarti OPEN
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(data));
    }
  }
}

module.exports = new ChatService();