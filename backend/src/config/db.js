const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'surfsync_studio',
  waitForConnections: true,
  connectionLimit: 15,
  maxIdle: 10,
  idleTimeout: 30000, // Close idle connections after 30s so remote server doesn't drop them
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000, // Send TCP keepalive probe every 10s to keep remote connection alive
  connectTimeout: 20000,
  namedPlaceholders: true,
});

// Gracefully handle dropped socket errors at pool connection level
pool.on('connection', (connection) => {
  connection.on('error', (err) => {
    if (['ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'EPIPE', 'ENETUNREACH', 'ETIMEDOUT'].includes(err.code)) {
      console.warn(`[MySQL Pool] Auto-recovered from temporary connection drop: ${err.code}`);
    } else {
      console.error('[MySQL Connection Error]', err.message);
    }
  });
});

module.exports = pool;
