const { Pool } = require("pg");
require("dotenv").config();

// Pool mengelola koneksi secara efisien — kita tidak perlu
// buka/tutup koneksi manual setiap query
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

module.exports = pool;
