const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');
require('dotenv').config();

const { handleConnection, handleMessage, handleDisconnect } = require('./handlers/chatHandler');

const app = express();
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Kita pakai http.createServer supaya Express dan WebSocket
// bisa berbagi port yang sama
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  // Username diambil dari query string: ws://localhost:3000?username=budi
  const url = new URL(req.url, `http://${req.headers.host}`);
  const username = url.searchParams.get('username');

  if (!username) {
    ws.send(JSON.stringify({ type: 'error', message: 'Query param "username" is required' }));
    return ws.close();
  }

  // Tangani koneksi baru
  handleConnection(ws, username);

  // Tangani setiap pesan masuk
  ws.on('message', (data) => handleMessage(ws, username, data.toString()));

  // Tangani disconnect
  ws.on('close', () => handleDisconnect(username));

  // Tangani error koneksi
  ws.on('error', (err) => console.error(`[WS Error] ${username}: ${err.message}`));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket: ws://localhost:${PORT}?username=YOUR_NAME`);
});