const sql = require('mssql');
const env = require('./env');

// Shared SQL Server connection pool for the Admin/Teacher database.
const pool = new sql.ConnectionPool({
  server: env.DB_SERVER,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  options: {
    encrypt: env.DB_ENCRYPT === 'true',
    trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true',
    enableArithAbort: true,
  },
  pool: { max: Math.max(20, Number(process.env.DB_POOL_MAX) || 50), min: 4, idleTimeoutMillis: 30000 },
  connectionTimeout: 10000,
  requestTimeout: 15000,
});

module.exports = { sql, pool };
