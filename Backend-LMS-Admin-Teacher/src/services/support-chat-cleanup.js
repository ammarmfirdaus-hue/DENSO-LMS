const { sql, pool } = require('../config/database');
const { publishSupportChatEvent } = require('./events/support-chat-events');

const INACTIVE_HOURS = 6;
const CLEANUP_INTERVAL_MS = 60_000;
let cleanupRunning = false;

// Removes each conversation after its latest message has been inactive for six hours.
async function cleanupInactiveSupportChats() {
  if (cleanupRunning) return [];
  cleanupRunning = true;
  try {
    const result = await pool.request().input('inactiveHours', sql.Int, INACTIVE_HOURS).query(`
        ;WITH stale_conversations AS (
          SELECT student_id
          FROM dbo.support_chat_messages
          GROUP BY student_id
          HAVING MAX(created_at) <= DATEADD(HOUR, -@inactiveHours, SYSUTCDATETIME())
        )
        DELETE message
        OUTPUT DELETED.student_id AS student_id
        FROM dbo.support_chat_messages AS message
        INNER JOIN stale_conversations AS stale ON stale.student_id = message.student_id;
      `);
    const studentIds = [
      ...new Set((result.recordset || []).map((row) => Number(row.student_id)).filter((id) => id > 0)),
    ];
    for (const studentId of studentIds) publishSupportChatEvent({ type: 'cleared', student_id: studentId });
    return studentIds;
  } finally {
    cleanupRunning = false;
  }
}

// Runs once on startup and then every minute; unref allows graceful process shutdown.
function startSupportChatCleanup() {
  const run = () =>
    cleanupInactiveSupportChats().catch((error) => {
      console.error('[support-chat-cleanup] Cleanup failed:', error.message);
    });
  void run();
  const timer = setInterval(run, CLEANUP_INTERVAL_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = { startSupportChatCleanup, cleanupInactiveSupportChats };
