class ClientManager {
  constructor() {
    // Map<username, ws> — O(1) lookup berdasarkan username
    this.clients = new Map();
  }

  register(username, ws) {
    this.clients.set(username, ws);
    console.log(`[ClientManager] ${username} connected. Online: ${this.clients.size}`);
  }

  unregister(username) {
    this.clients.delete(username);
    console.log(`[ClientManager] ${username} disconnected. Online: ${this.clients.size}`);
  }

  getClient(username) {
    return this.clients.get(username);
  }

  getAllClients() {
    return this.clients;
  }

  getOnlineUsers() {
    return Array.from(this.clients.keys());
  }

  isOnline(username) {
    return this.clients.has(username);
  }
}

// Singleton — satu instance dipakai seluruh aplikasi
module.exports = new ClientManager();