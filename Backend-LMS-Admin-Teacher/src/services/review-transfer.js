const crypto = require('node:crypto');
const { sql, pool: defaultPool } = require('../config/database');
const { sendReviewInvitation } = require('./review-mail');
const env = require('../config/env');

async function loadTransferParticipants(transaction, sourceNpk, targetReviewerNpk) {
  const source = await new sql.Request(transaction).input('npk', sql.VarChar(50), sourceNpk).query(`
    SELECT employee_npk, fullname FROM dbo.employee_accounts WITH (UPDLOCK, HOLDLOCK)
    WHERE employee_npk = @npk AND role = 'reviewer'
  `);
  if (!source.recordset[0]) {
    const error = new Error('Reviewer asal tidak ditemukan.');
    error.status = 404;
    error.code = 'REVIEWER_NOT_FOUND';
    throw error;
  }

  const target = await new sql.Request(transaction).input('npk', sql.VarChar(50), targetReviewerNpk).query(`
    SELECT employee_npk, fullname, email FROM dbo.employee_accounts WITH (UPDLOCK, HOLDLOCK)
    WHERE employee_npk = @npk AND role = 'reviewer' AND status = 'active'
  `);
  if (!target.recordset[0]) {
    const error = new Error('Reviewer tujuan tidak ditemukan atau tidak aktif.');
    error.status = 409;
    error.code = 'TARGET_REVIEWER_NOT_READY';
    throw error;
  }
  return { sourceRow: source.recordset[0], targetRow: target.recordset[0] };
}

async function sendTransferredReviewEmail({ targetRow, tasks, rawToken, expiresAt }) {
  const reviewUrl = `${env.REVIEW_PORTAL_URL.replace(/\/$/, '')}/review/${rawToken}`;
  try {
    await sendReviewInvitation({
      to: targetRow.email,
      reviewerName: targetRow.fullname,
      materialTitle: `${tasks.length} tugas review yang dialihkan`,
      courseTitle: tasks[0].course_title,
      reviewUrl,
      expiresAt
    });
    return true;
  } catch (mailErr) {
    console.error('Transferred reviewer invitation email failed:', mailErr.message);
    return false;
  }
}

// Atomically moves all pending_review submissions from sourceNpk to targetReviewerNpk, revokes old review links,
// issues a fresh 48h token for the target reviewer, and sends an invitation email after commit (best-effort).
// Pass an existing transaction (`tx`) to participate in a larger unit of work; otherwise runs SERIALIZABLE locally.
async function transferReviewerTasks({ sourceNpk, targetReviewerNpk, tx = null, pool = defaultPool }) {
  if (!sourceNpk || !targetReviewerNpk) {
    const error = new Error('Reviewer asal dan reviewer tujuan harus ditentukan.');
    error.status = 400;
    error.code = 'INVALID_INPUT';
    throw error;
  }
  if (sourceNpk === targetReviewerNpk) {
    const error = new Error('Reviewer tujuan harus berbeda dari reviewer asal.');
    error.status = 400;
    error.code = 'SAME_REVIEWER';
    throw error;
  }

  const ownsTransaction = !tx;
  const transaction = tx || new sql.Transaction(pool);
  if (ownsTransaction) {
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  }

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const revokedAt = new Date();

  try {
    const { sourceRow, targetRow } = await loadTransferParticipants(transaction, sourceNpk, targetReviewerNpk);
    const [tasksRes, courseTasksRes] = await Promise.all([
      new sql.Request(transaction).input('source', sql.VarChar(50), sourceNpk).query(`
        SELECT ms.submission_id, ms.title, c.title AS course_title
        FROM dbo.material_submissions ms WITH (UPDLOCK, HOLDLOCK)
        JOIN dbo.course_sessions s ON s.session_id = ms.session_id
        JOIN dbo.courses c ON c.course_id = s.course_id
        WHERE ms.reviewer_npk = @source AND ms.status = 'pending_review'
        ORDER BY ms.submission_id
      `),
      new sql.Request(transaction).input('source', sql.VarChar(50), sourceNpk).query(`
        SELECT course_id, title
        FROM dbo.courses WITH (UPDLOCK, HOLDLOCK)
        WHERE reviewer_npk = @source AND review_status IN ('pending_review', 'pending_admin')
        ORDER BY course_id
      `)
    ]);

    const tasks = tasksRes.recordset;
    const courseTasks = courseTasksRes.recordset;
    if (!tasks.length && !courseTasks.length) {
      if (ownsTransaction) await transaction.commit();
      return { transferred: 0, message: 'Tidak ada tugas review aktif yang perlu dialihkan.' };
    }

    if (courseTasks.length) {
      await new sql.Request(transaction)
        .input('source', sql.VarChar(50), sourceNpk)
        .input('target', sql.VarChar(50), targetRow.employee_npk)
        .input('revokedAt', sql.DateTime2, revokedAt)
        .query(`
          IF OBJECT_ID(N'dbo.course_review_links', N'U') IS NOT NULL
            UPDATE crl SET revoked_at = @revokedAt
            FROM dbo.course_review_links crl
            JOIN dbo.courses c ON c.course_id = crl.course_id
            WHERE c.reviewer_npk = @source AND c.review_status IN ('pending_review', 'pending_admin') AND crl.revoked_at IS NULL;

          UPDATE dbo.courses SET reviewer_npk = @target, updated_at = SYSUTCDATETIME()
          WHERE reviewer_npk = @source AND review_status IN ('pending_review', 'pending_admin');
        `);
    }

    const totalTransferred = tasks.length + courseTasks.length;
    if (!tasks.length) {
      if (ownsTransaction) await transaction.commit();
      return {
        transferred: totalTransferred,
        emailSent: false,
        target: targetRow,
        source: sourceRow,
        message: `${totalTransferred} tugas review berhasil dialihkan ke ${targetRow.fullname}.`
      };
    }

    await new sql.Request(transaction)
      .input('source', sql.VarChar(50), sourceNpk)
      .input('target', sql.VarChar(50), targetRow.employee_npk)
      .input('revokedAt', sql.DateTime2, revokedAt)
      .query(`
        UPDATE rl SET revoked_at = @revokedAt
        FROM dbo.material_review_links rl
        JOIN dbo.material_submissions ms ON ms.submission_id = rl.submission_id
        WHERE ms.reviewer_npk = @source AND ms.status = 'pending_review' AND rl.revoked_at IS NULL;

        UPDATE dbo.material_submissions SET reviewer_npk = @target, updated_at = SYSUTCDATETIME()
        WHERE reviewer_npk = @source AND status = 'pending_review';
      `);

    await new sql.Request(transaction)
      .input('submissionId', sql.BigInt, tasks[0].submission_id)
      .input('target', sql.VarChar(50), targetRow.employee_npk)
      .input('hash', sql.Char(64), tokenHash)
      .input('expires', sql.DateTime2, expiresAt)
      .query(`
        INSERT INTO dbo.material_review_links (submission_id, reviewer_npk, token_hash, expires_at)
        VALUES (@submissionId, @target, @hash, @expires)
      `);

    if (ownsTransaction) await transaction.commit();
    const emailSent = await sendTransferredReviewEmail({ targetRow, tasks, rawToken, expiresAt });

    return {
      transferred: tasks.length,
      emailSent,
      expiresAt,
      target: targetRow,
      source: sourceRow,
      message: `${tasks.length} tugas review berhasil dialihkan ke ${targetRow.fullname}.`
    };
  } catch (err) {
    if (ownsTransaction) await transaction.rollback().catch(() => {});
    throw err;
  }
}

module.exports = { transferReviewerTasks };

