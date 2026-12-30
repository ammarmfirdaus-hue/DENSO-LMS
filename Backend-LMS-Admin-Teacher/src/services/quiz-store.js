const mysql = require('mysql2/promise');
const env = require('../config/env');
const { buildStudentDbConfig } = require('../config/student-db');

let pool;

// Lazily initializes the shared MySQL pool used for quizzes against the Student database.
function getQuizStore() {
  // Support passwordless local MySQL development; config/env.js requires a
  // strong Student database password for production deployments.
  pool ||= mysql.createPool(
    buildStudentDbConfig(env, {
      waitForConnections: true,
      connectionLimit: 25,
      queueLimit: 0,
    })
  );
  return pool;
}

async function closeQuizStore() {
  if (!pool) return;
  const activePool = pool;
  pool = undefined;
  await activePool.end();
}

module.exports = { getQuizStore, closeQuizStore };
