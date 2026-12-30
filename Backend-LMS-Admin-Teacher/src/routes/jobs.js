const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { createJob, stopJob, resumeJob, deleteJob, clearCompletedJobs } = require('../services/jobs/admin-jobs');
const { listStudentAccounts } = require('../services/student-auth');

const router = express.Router();
router.use(authenticate);

function accessClause(req) {
  return req.user.role === 'admin' ? '' : ' AND created_by=@owner';
}
function addOwner(request, req) {
  if (req.user.role !== 'admin') request.input('owner', sql.VarChar(50), req.user.sub);
  return request;
}
// Parses the incremental event cursor from ?after or Last-Event-ID (returns null on invalid input).
function parseEventCursor(req, headerOnly = false) {
  const raw = headerOnly ? req.get('Last-Event-ID') : (req.query.after ?? req.get('Last-Event-ID'));
  if (raw === undefined || raw === null || raw === '') return 0;
  if (Array.isArray(raw) || typeof raw !== 'string' || !/^\d{1,18}$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

router.get('/', requirePermission('activity.view'), async (req, res, next) => {
  try {
    const request = addOwner(pool.request(), req);
    const result =
      await request.query(`SELECT TOP (30) job_id,job_type,status,created_by,created_by_role,total_items,processed_items,
      success_count,failure_count,current_item,created_at,updated_at,finished_at,
      CASE WHEN finished_at IS NOT NULL THEN DATEDIFF(second,finished_at,SYSUTCDATETIME())*1000 ELSE NULL END AS idle_ms
      FROM dbo.lms_admin_jobs WITH (NOLOCK)
      WHERE 1=1${accessClause(req)} ORDER BY job_id DESC`);
    res.json({ jobs: result.recordset });
  } catch (error) {
    next(error);
  }
});

const trimOptionalInput = (v) => {
  if (v === null || v === undefined) return undefined;
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : v;
};

const trimPasswordInput = (v) => {
  if (v === null || v === undefined) return '';
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : v;
};

const birthDateValueSchema = z
  .preprocess(
    trimOptionalInput,
    z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal lahir harus YYYY-MM-DD.')])
  )
  .optional()
  .nullable();

const optionalText = (max) => z.string().trim().max(max).optional().nullable();

const inputSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            action: z.enum(['upsert', 'delete', 'deactivate', 'email']),
            npk: z.string().trim().min(1).max(50),
            label: z.string().trim().min(1).max(300).optional(),
            fullname: z.string().trim().min(2).max(150).optional(),
            email: z.string().trim().pipe(z.email().max(254)).optional(),
            role: z.enum(['student', 'admin', 'teacher', 'reviewer']).optional(),
            status: z.enum(['active', 'inactive']).optional(),
            password: z.preprocess(trimPasswordInput, z.string().max(200)).optional().default(''),
            department: optionalText(100),
            position: optionalText(100),
            phoneNumber: optionalText(30),
            birthDate: birthDateValueSchema,
            birthPlace: optionalText(120),
            plant: optionalText(80),
            targetReviewerNpk: z.string().trim().min(1).max(50).optional(),
            sendEmail: z.boolean().optional().default(false),
          })
          .strict()
      )
      .min(1)
      .max(5000),
  })
  .strict();

const recordDeleteSchema = z
  .object({
    items: z
      .array(
        z.discriminatedUnion('kind', [
          z
            .object({
              kind: z.literal('grade'),
              npk: z.string().trim().min(1).max(50),
              courseCode: z.string().trim().min(1).max(30),
              label: z.string().trim().min(1).max(300),
            })
            .strict(),
          z
            .object({
              kind: z.literal('quiz'),
              courseCode: z.string().trim().min(1).max(30),
              label: z.string().trim().min(1).max(300),
            })
            .strict(),
          z
            .object({
              kind: z.literal('course'),
              courseId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
              courseCode: z.string().trim().min(1).max(30).optional(),
              label: z.string().trim().min(1).max(300),
            })
            .strict(),
          z
            .object({
              kind: z.enum(['material_submission', 'published_material']),
              id: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
              label: z.string().trim().min(1).max(300),
            })
            .strict(),
        ])
      )
      .min(1)
      .max(5000),
  })
  .strict();

const enrollmentJobSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            requestId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
            action: z.enum(['approved', 'rejected']),
            note: z.string().trim().max(1000).optional().default(''),
            label: z.string().trim().min(1).max(300).optional(),
          })
          .strict()
      )
      .min(1)
      .max(5000),
  })
  .strict();

const notificationJobSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(180),
            message: z.string().trim().min(1).max(2000),
            category: z.string().trim().max(30).optional().default('general'),
            priority: z.enum(['urgent', 'important', 'normal']).optional().default('normal'),
            role: z.enum(['student', 'teacher', 'admin']).optional().default('student'),
            npk: z.string().trim().max(50).optional().nullable(),
            email: z.string().trim().pipe(z.email().max(254)).optional().nullable(),
            fullname: z.string().trim().max(150).optional().nullable(),
            sendEmail: z.boolean().optional().default(false),
            showPopup: z.boolean().optional().default(false),
            label: z.string().trim().min(1).max(300).optional(),
          })
          .strict()
      )
      .min(1)
      .max(5000),
  })
  .strict();

router.post('/enrollments', requirePermission('enrollments.decide'), async (req, res, next) => {
  const parsed = enrollmentJobSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: { code: 'INVALID_JOB', message: 'Data antrean persetujuan enrollment tidak valid.' } });
  try {
    const items = parsed.data.items.map((item) => ({
      ...item,
      label: item.label || `Permintaan #${item.requestId} (${item.action === 'approved' ? 'Setujui' : 'Tolak'})`,
    }));
    const jobId = await createJob({
      ownerNpk: req.user.sub,
      ownerRole: req.user.role,
      type: 'enrollments_decision',
      items,
    });
    res.status(202).json({ jobId, jobType: 'enrollments_decision', status: 'queued', total: items.length });
  } catch (error) {
    next(error);
  }
});

router.post('/notifications', requirePermission('notifications.send'), async (req, res, next) => {
  const parsed = notificationJobSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: { code: 'INVALID_JOB', message: 'Data antrean notifikasi broadcast tidak valid.' } });
  try {
    const items = parsed.data.items.map((item) => ({
      ...item,
      label: item.label || `${item.fullname || item.npk || item.role}: ${item.title.slice(0, 40)}`,
    }));
    const jobId = await createJob({
      ownerNpk: req.user.sub,
      ownerRole: req.user.role,
      type: 'notifications_broadcast',
      items,
    });
    res.status(202).json({ jobId, jobType: 'notifications_broadcast', status: 'queued', total: items.length });
  } catch (error) {
    next(error);
  }
});

router.post('/records/delete', requirePermission('users.manage', 'materials.delete'), async (req, res, next) => {
  const parsed = recordDeleteSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB', message: 'Data penghapusan massal tidak valid.' } });
  try {
    const jobId = await createJob({
      ownerNpk: req.user.sub,
      ownerRole: req.user.role,
      type: 'records_delete',
      items: parsed.data.items,
    });
    res.status(202).json({ jobId, jobType: 'records_delete', status: 'queued', total: parsed.data.items.length });
  } catch (error) {
    next(error);
  }
});

function validateUpsertUserItem(item) {
  if (!item.fullname || !item.email || !item.role || !item.status) {
    return { code: 'INVALID_USER_ITEM', message: 'Nama, email, role, dan status wajib untuk perubahan akun.' };
  }
  if (!item.sendEmail) return null;
  if (item.status !== 'active') {
    return { code: 'EMAIL_REQUIRES_ACTIVE_ACCOUNT', message: 'Email data akun hanya dapat dikirim untuk akun aktif.' };
  }
  if (!item.password || item.password.length < 12) {
    return {
      code: 'EMAIL_PASSWORD_REQUIRED',
      message: 'Isi kata sandi baru minimal 12 karakter agar email memuat kata sandi yang dapat langsung digunakan.',
    };
  }
  return null;
}

function validateEmailUserItem(item) {
  if (!item.fullname || !item.email || !item.role || item.status !== 'active') {
    return { code: 'EMAIL_DATA_REQUIRED', message: 'Email akun memerlukan data penerima dan akun aktif.' };
  }
  if (!item.password || item.password.length < 12) {
    return {
      code: 'EMAIL_PASSWORD_REQUIRED',
      message: 'Isi kata sandi baru minimal 12 karakter agar email memuat kata sandi yang dapat langsung digunakan.',
    };
  }
  return null;
}

function validateBulkUserItem(item, seenNpks) {
  const normNpk = item.npk.toLowerCase();
  if (seenNpks.has(normNpk)) {
    return {
      code: 'DUPLICATE_NPK_IN_BATCH',
      message: `NPK ${item.npk} muncul lebih dari satu kali dalam satu antrean.`,
    };
  }
  seenNpks.add(normNpk);
  if (item.password && item.password.length < 12) {
    return { code: 'INVALID_USER_ITEM', message: `Kata sandi untuk ${item.npk} minimal 12 karakter.` };
  }
  if (item.action === 'upsert') return validateUpsertUserItem(item);
  if (['delete', 'deactivate'].includes(item.action) && !item.role) {
    return { code: 'INVALID_USER_ITEM', message: 'Role akun wajib disertakan saat menghapus atau menonaktifkan.' };
  }
  if (item.action === 'email') return validateEmailUserItem(item);
  return null;
}

function isTeacherAllowedUserJobItem(item, studentNpkSet) {
  return (
    studentNpkSet.has(item.npk.toLowerCase()) &&
    ['upsert', 'delete', 'deactivate'].includes(item.action) &&
    (!item.role || item.role === 'student') &&
    !item.sendEmail
  );
}

async function validateUsersQueuePayload(req, items) {
  if (req.user.role === 'teacher') {
    const students = new Set((await listStudentAccounts()).map((user) => String(user.employee_npk).toLowerCase()));
    if (items.some((item) => !isTeacherAllowedUserJobItem(item, students))) {
      return {
        status: 403,
        error: {
          code: 'TEACHER_USER_SCOPE',
          message: 'Teacher hanya dapat mengubah atau menghapus akun Student yang sudah ada.',
        },
      };
    }
  }
  const seenNpks = new Set();
  for (const item of items) {
    const validationErr = validateBulkUserItem(item, seenNpks);
    if (validationErr) return { status: 400, error: validationErr };
  }
  return null;
}

// Enqueues bulk user mutations; teachers are restricted to modifying/deactivating/deleting existing students without email.
router.post('/users', requirePermission('users.manage'), async (req, res, next) => {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB', message: 'Data job pengguna tidak valid.' } });
  try {
    const items = parsed.data.items;
    const validation = await validateUsersQueuePayload(req, items);
    if (validation) return res.status(validation.status).json({ error: validation.error });
    const jobId = await createJob({ ownerNpk: req.user.sub, ownerRole: req.user.role, type: 'users', items });
    res.status(202).json({ jobId, jobType: 'users', status: 'queued', total: items.length });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/events', async (req, res, next) => {
  const jobId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!jobId.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB_ID', message: 'ID job tidak valid.' } });
  try {
    const owner = addOwner(pool.request().input('id', sql.BigInt, jobId.data), req);
    const job =
      await owner.query(`SELECT job_id,status,total_items,processed_items,success_count,failure_count,current_item,updated_at,job_type,created_at,finished_at,
      CASE WHEN finished_at IS NOT NULL THEN DATEDIFF(second,finished_at,SYSUTCDATETIME())*1000 ELSE NULL END AS idle_ms
      FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE job_id=@id${accessClause(req)}`);
    if (!job.recordset.length)
      return res.status(404).json({ error: { code: 'JOB_NOT_FOUND', message: 'Job tidak ditemukan.' } });
    const after = parseEventCursor(req);
    if (after === null)
      return res.status(400).json({ error: { code: 'INVALID_EVENT_CURSOR', message: 'Cursor event tidak valid.' } });
    const events = await pool.request().input('id', sql.BigInt, jobId.data).input('after', sql.BigInt, after)
      .query(`SELECT event_id,item_no,item_label,item_status,message,created_at FROM dbo.lms_admin_job_events WITH (NOLOCK)
        WHERE job_id=@id AND event_id>@after ORDER BY event_id`);
    res.json({ job: job.recordset[0], events: events.recordset });
  } catch (error) {
    next(error);
  }
});

// Streams live job progress and item events over SSE (1s poll) until the job reaches a terminal state.
router.get('/:id/stream', async (req, res, next) => {
  const jobId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!jobId.success) return res.status(400).end();
  try {
    const request = addOwner(pool.request().input('id', sql.BigInt, jobId.data), req);
    const found = await request.query(
      `SELECT job_id FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE job_id=@id${accessClause(req)}`
    );
    if (!found.recordset.length) return res.status(404).end();
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write('retry: 1500\n\n');
    let after = parseEventCursor(req, true);
    if (after === null) return res.status(400).end();
    let polling = false;
    let closed = false;
    let timer = null;
    const cleanup = () => {
      closed = true;
      if (timer) clearInterval(timer);
    };
    const poll = async () => {
      if (polling || closed || res.writableEnded) return;
      polling = true;
      try {
        const status = await pool.request().input('id', sql.BigInt, jobId.data)
          .query(`SELECT status,total_items,processed_items,success_count,failure_count,current_item,updated_at,job_type,created_at,finished_at,
            CASE WHEN finished_at IS NOT NULL THEN DATEDIFF(second,finished_at,SYSUTCDATETIME())*1000 ELSE NULL END AS idle_ms
            FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE job_id=@id`);
        const events = await pool
          .request()
          .input('id', sql.BigInt, jobId.data)
          .input('after', sql.BigInt, after)
          .query(
            `SELECT event_id,item_no,item_label,item_status,message,created_at FROM dbo.lms_admin_job_events WITH (NOLOCK) WHERE job_id=@id AND event_id>@after ORDER BY event_id`
          );
        if (!status.recordset.length) {
          res.write('event: gone\ndata: {}\n\n');
          res.end();
          cleanup();
          return;
        }
        res.write(`event: progress\ndata: ${JSON.stringify(status.recordset[0])}\n\n`);
        for (const event of events.recordset) {
          after = Number(event.event_id);
          res.write(`id: ${after}\nevent: item\ndata: ${JSON.stringify(event)}\n\n`);
        }
        if (['stopped', 'completed', 'completed_with_errors', 'failed'].includes(status.recordset[0].status)) {
          res.write('event: settled\ndata: {}\n\n');
          setTimeout(() => {
            if (!res.writableEnded) res.end();
            cleanup();
          }, 100);
        }
      } catch {
        if (!closed && !res.writableEnded && !res.destroyed) res.write(': keep-alive\n\n');
      } finally {
        polling = false;
      }
    };
    res.on('close', cleanup);
    res.on('error', cleanup);
    req.on('aborted', cleanup);
    timer = setInterval(poll, 1000);
    void poll();
  } catch (error) {
    next(error);
  }
});

router.post('/:id/stop', async (req, res, next) => {
  const jobId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!jobId.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB_ID', message: 'ID job tidak valid.' } });
  try {
    const stopped = await stopJob(jobId.data, req.user.sub, req.user.role === 'admin');
    if (!stopped)
      return res
        .status(409)
        .json({ error: { code: 'JOB_NOT_STOPPABLE', message: 'Job tidak ditemukan atau sudah selesai.' } });
    res.json({ stopped: true });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/resume', async (req, res, next) => {
  const jobId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!jobId.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB_ID', message: 'ID job tidak valid.' } });
  try {
    const resumed = await resumeJob(jobId.data, req.user.sub, req.user.role === 'admin');
    if (!resumed)
      return res.status(409).json({
        error: { code: 'JOB_NOT_RESUMABLE', message: 'Job tidak ditemukan atau tidak memiliki item tersisa.' },
      });
    res.json({ resumed: true });
  } catch (error) {
    next(error);
  }
});

router.delete('/completed', async (req, res, next) => {
  try {
    const cleared = await clearCompletedJobs(req.user.sub, req.user.role === 'admin');
    res.json({ success: true, cleared, message: `${cleared} antrean riwayat selesai berhasil dibersihkan.` });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  const jobId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!jobId.success)
    return res.status(400).json({ error: { code: 'INVALID_JOB_ID', message: 'ID job tidak valid.' } });
  try {
    const deleted = await deleteJob(jobId.data, req.user.sub, req.user.role === 'admin');
    if (!deleted)
      return res
        .status(409)
        .json({ error: { code: 'JOB_NOT_DELETABLE', message: 'Job tidak ditemukan atau sedang berjalan.' } });
    res.json({ success: true, message: 'Antrean berhasil dihapus dari riwayat.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
