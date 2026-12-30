const fs = require('node:fs');

/**
 * Builds mysql2 pool/connection options from env config, enabling TLS only when STUDENT_DB_SSL === 'true'.
 *
 * @param {object} envConfig Validated environment configuration object.
 * @param {object} [extra] Optional pool/connection overrides (e.g., connectionLimit, queueLimit).
 * @returns {object} Options compatible with mysql.createPool / mysql.createConnection.
 */
function buildStudentDbConfig(envConfig, extra = {}) {
  const options = {
    host: envConfig.STUDENT_DB_HOST,
    port: envConfig.STUDENT_DB_PORT,
    database: envConfig.STUDENT_DB_NAME,
    user: envConfig.STUDENT_DB_USER,
    password: envConfig.STUDENT_DB_PASSWORD,
    charset: 'utf8mb4',
    decimalNumbers: true,
    timezone: 'Z',
    ...extra,
  };
  if (envConfig.STUDENT_DB_SSL === 'true') {
    const ssl = {
      rejectUnauthorized: envConfig.STUDENT_DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    };
    const caPath = String(envConfig.STUDENT_DB_SSL_CA || '').trim();
    if (caPath) {
      ssl.ca = fs.readFileSync(caPath, 'utf8');
    }
    options.ssl = ssl;
  }
  return options;
}

module.exports = { buildStudentDbConfig };
