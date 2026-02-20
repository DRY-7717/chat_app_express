# Chat Backend — Express.js + WebSocket

Backend untuk aplikasi chatting real-time menggunakan Express.js dan WebSocket (tanpa login). Mendukung broadcast message, private message (japri), dan group message.

---

## Arsitektur

Proyek ini menggunakan **Repository Pattern** dengan pemisahan yang jelas antar lapisan:

```
Handler  →  menerima event WebSocket, parsing JSON, validasi input
Service  →  logika bisnis (siapa dapat pesan, aturan group, dsb)
Repository  →  akses database (hanya urusan SQL)
```

### Struktur Folder

```
chat-backend/
├── .env
├── package.json
└── src/
    ├── index.js
    ├── config/
    │   └── database.js
    ├── repositories/
    │   └── messageRepository.js
    ├── services/
    │   └── chatService.js
    ├── handlers/
    │   └── chatHandler.js
    ├── utils/
    │   └── clientManager.js
    └── routes/
        └── chatRoutes.js
```

---

## Prasyarat

- Node.js v16+
- PostgreSQL

---

## Instalasi

### 1. Install dependencies

```bash
npm install express ws pg dotenv
npm install --save-dev nodemon
```

### 2. Siapkan database

Gunakan PostgreSQL yang sudah terinstall di sistem.

### 3. Buat file `.env`

```
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<db_name>
PORT=3000
```

> Pastikan file `.env` berada di root folder (sejajar dengan `package.json`), bukan di dalam `src/`.
> 

### 4. Buat tabel database

Jalankan SQL berikut:

```sql
CREATE TABLE chat_messages (
  id       SERIAL PRIMARY KEY,
  username VARCHAR(100) NOT NULL,
  message  TEXT NOT NULL,
  type     VARCHAR(20) NOT NULL DEFAULT 'broadcast',
  target   VARCHAR(100),
  sent_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE group_members (
  group_name VARCHAR(100),
  username   VARCHAR(100),
  PRIMARY KEY (group_name, username)
);
```

### 5. Jalankan server

```bash
# Production
node src/index.js

# Development (auto-restart saat kode berubah)
npx nodemon src/index.js
```

Server berhasil jalan jika muncul output:

```
Server running on port 3000
WebSocket: ws://localhost:3000?username=YOUR_NAME
```

---

## Koneksi WebSocket

Semua komunikasi real-time dilakukan melalui **satu koneksi WebSocket persisten**. Username dikirim lewat query parameter saat pertama kali connect.

```
ws://localhost:3000?username=budi
```

Setelah connect, server akan mengirim response:

```json
{
  "type": "success",
  "message": "Welcome, budi!",
  "online_users": ["budi"]
}
```

---

## WebSocket Actions

Semua pesan dikirim dalam format JSON dengan field `action` sebagai penanda jenis aksi.

### Broadcast — Kirim pesan ke semua user online

```json
{ "action": "broadcast", "message": "Halo semua!" }
```

Response yang diterima semua client online:

```json
{
  "type": "broadcast",
  "from": "budi",
  "message": "Halo semua!",
  "sent_at": "2024-01-01T10:00:00.000Z"
}
```

---

### Private Message — Kirim japri ke user tertentu

```json
{ "action": "private", "to": "ani", "message": "Hei Ani, japri nih" }
```

Pesan diterima oleh `ani` (jika online). Pengirim mendapat echo konfirmasi. Jika penerima offline, pesan tetap tersimpan di database.

```json
{
  "type": "private",
  "from": "budi",
  "message": "Hei Ani, japri nih",
  "sent_at": "2024-01-01T10:00:00.000Z"
}
```

---

### Group — Join group

Tidak perlu membuat group terlebih dahulu. Group terbentuk otomatis saat pertama kali ada user yang join.

```json
{ "action": "join_group", "group": "frontend-team" }
```

```json
{ "type": "success", "message": "Joined group \"frontend-team\"" }
```

---

### Group — Kirim pesan ke group

Harus join group terlebih dahulu sebelum bisa mengirim pesan. Pesan hanya diterima oleh anggota group yang sedang online.

```json
{ "action": "group_message", "group": "frontend-team", "message": "Ada yang mau code review?" }
```

```json
{
  "type": "group",
  "group": "frontend-team",
  "from": "budi",
  "message": "Ada yang mau code review?",
  "sent_at": "2024-01-01T10:00:00.000Z"
}
```

---

### Group — Keluar dari group

```json
{ "action": "leave_group", "group": "frontend-team" }
```

---

### History — Lihat riwayat pesan

Ambil 50 pesan broadcast terakhir:

```json
{ "action": "get_broadcast_history" }
```

Ambil riwayat japri dengan user tertentu (dua arah):

```json
{ "action": "get_private_history", "with": "ani" }
```

Ambil riwayat pesan di group:

```json
{ "action": "get_group_history", "group": "frontend-team" }
```

---

### Daftar Lengkap Actions

| Action | Keterangan | Field Wajib |
| --- | --- | --- |
| `broadcast` | Kirim pesan ke semua user online | `message` |
| `private` | Kirim japri ke user tertentu | `to`, `message` |
| `join_group` | Bergabung ke group | `group` |
| `leave_group` | Keluar dari group | `group` |
| `group_message` | Kirim pesan ke group | `group`, `message` |
| `get_broadcast_history` | Riwayat broadcast | — |
| `get_private_history` | Riwayat japri | `with` |
| `get_group_history` | Riwayat pesan group | `group` |

---

---

## Testing di Postman

Buka Postman → **New** → **WebSocket**, masukkan URL:

```
ws://localhost:3000?username=budi
```

Klik **Connect**, lalu kirim pesan JSON di kolom Message dan klik **Send**.

Untuk simulasi dua user, buka dua tab WebSocket di Postman dengan username berbeda. Pesan yang dikirim dari satu tab akan muncul secara real-time di tab lain.

---

## Testing di Browser Console

```jsx
// Connect sebagai "budi"
const ws = new WebSocket('ws://localhost:3000?username=budi');
ws.onmessage = (e) => console.log('Received:', JSON.parse(e.data));

// Broadcast ke semua
ws.send(JSON.stringify({ action: 'broadcast', message: 'Halo semua!' }));

// Private message ke "ani"
ws.send(JSON.stringify({ action: 'private', to: 'ani', message: 'Hei Ani, japri nih' }));

// Join group dulu, lalu kirim pesan group
ws.send(JSON.stringify({ action: 'join_group', group: 'frontend-team' }));
ws.send(JSON.stringify({ action: 'group_message', group: 'frontend-team', message: 'Ada yang mau code review?' }));

// Lihat history
ws.send(JSON.stringify({ action: 'get_broadcast_history' }));
ws.send(JSON.stringify({ action: 'get_private_history', with: 'ani' }));
```

---

## Error Handling

Setiap error dikembalikan dalam format:

```json
{ "type": "error", "message": "Pesan error di sini" }
```

Contoh error umum yang mungkin muncul:

- `Query param "username" is required` — lupa tambahkan `?username=` di URL WebSocket
- `Field "action" is required` — JSON yang dikirim tidak punya field `action`
- `User budi is not a member of group frontend-team` — mencoba kirim pesan group sebelum join
- `Cannot send private message to yourself` — target private message adalah diri sendiri