const chatService = require("../services/chatService");
const clientManager = require("../utils/clientManager");

// Format error yang konsisten untuk dikirim balik ke client
function sendError(ws, message) {
  ws.send(JSON.stringify({ type: "error", message }));
}

// Format success response
function sendSuccess(ws, data) {
  ws.send(JSON.stringify({ type: "success", ...data }));
}

// Dipanggil sekali saat user pertama kali connect
function handleConnection(ws, username) {
  clientManager.register(username, ws);

  // Beritahu semua orang bahwa user ini online
  const allClients = clientManager.getAllClients();
  allClients.forEach((clientWs) => {
    if (clientWs !== ws && clientWs.readyState === 1) {
      clientWs.send(
        JSON.stringify({
          type: "system",
          message: `${username} joined the chat`,
          online_users: clientManager.getOnlineUsers(),
        }),
      );
    }
  });

  // Kirim daftar user online ke user yang baru join
  sendSuccess(ws, {
    message: `Welcome, ${username}!`,
    online_users: clientManager.getOnlineUsers(),
  });
}

// Dipanggil setiap kali ada message masuk dari client
async function handleMessage(ws, username, rawData) {
  let data;

  // Parse JSON dengan aman
  try {
    data = JSON.parse(rawData);
  } catch {
    return sendError(ws, "Invalid JSON format");
  }

  // Setiap message harus punya field "action"
  const { action } = data;
  if (!action) return sendError(ws, 'Field "action" is required');

  try {
    switch (action) {
      // ── BROADCAST ──────────────────────────────────────────
      case "broadcast": {
        if (!data.message) return sendError(ws, 'Field "message" is required');
        await chatService.broadcast(username, data.message);
        break;
      }

      // ── PRIVATE MESSAGE ────────────────────────────────────
      case "private": {
        if (!data.to)
          return sendError(ws, 'Field "to" (target username) is required');
        if (!data.message) return sendError(ws, 'Field "message" is required');
        if (data.to === username)
          return sendError(ws, "Cannot send private message to yourself");

        const result = await chatService.sendPrivate(
          username,
          data.to,
          data.message,
        );
        if (!result.delivered) {
          // Pesan tersimpan di DB tapi penerima offline
          sendSuccess(ws, {
            message: `Message saved. ${data.to} is currently offline.`,
          });
        }
        break;
      }

      // ── GROUP MESSAGE ──────────────────────────────────────
      case "group_message": {
        if (!data.group) return sendError(ws, 'Field "group" is required');
        if (!data.message) return sendError(ws, 'Field "message" is required');
        await chatService.sendGroup(username, data.group, data.message);
        break;
      }

      // ── JOIN GROUP ─────────────────────────────────────────
      case "join_group": {
        if (!data.group) return sendError(ws, 'Field "group" is required');
        await chatService.joinGroup(username, data.group);
        sendSuccess(ws, { message: `Joined group "${data.group}"` });
        break;
      }

      // ── LEAVE GROUP ────────────────────────────────────────
      case "leave_group": {
        if (!data.group) return sendError(ws, 'Field "group" is required');
        await chatService.leaveGroup(username, data.group);
        sendSuccess(ws, { message: `Left group "${data.group}"` });
        break;
      }

      // ── HISTORY ────────────────────────────────────────────
      case "get_broadcast_history": {
        const history = await chatService.getBroadcastHistory();
        sendSuccess(ws, { history });
        break;
      }

      case "get_private_history": {
        if (!data.with)
          return sendError(ws, 'Field "with" (other username) is required');
        const history = await chatService.getPrivateHistory(
          username,
          data.with,
        );
        sendSuccess(ws, { history });
        break;
      }

      case "get_group_history": {
        if (!data.group) return sendError(ws, 'Field "group" is required');
        const history = await chatService.getGroupHistory(data.group);
        sendSuccess(ws, { history });
        break;
      }

      default:
        sendError(ws, `Unknown action: "${action}"`);
    }
  } catch (err) {
    console.error(`[Handler Error] ${err.message}`);
    sendError(ws, err.message);
  }
}

// Dipanggil saat koneksi putus
function handleDisconnect(username) {
  clientManager.unregister(username);

  // Beritahu semua client yang masih online
  const allClients = clientManager.getAllClients();
  allClients.forEach((clientWs) => {
    if (clientWs.readyState === 1) {
      clientWs.send(
        JSON.stringify({
          type: "system",
          message: `${username} left the chat`,
          online_users: clientManager.getOnlineUsers(),
        }),
      );
    }
  });
}

module.exports = { handleConnection, handleMessage, handleDisconnect };
