const fs = require('node:fs/promises');
const path = require('node:path');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { uploadDirectory } = require('../../middleware/material-upload');
const { decodePublicId } = require('../../utils/public-route-id');
const { getQuizStore } = require('../../services/quiz-store');
const { getStudentManagementPool } = require('../../services/student-auth');

const courseUploadDir = path.resolve(__dirname, '../../../uploads/courses');
const THUMBNAIL_PATH_PREFIX = '/courses/thumbnails/';
const THUMBNAIL_FILENAME_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;
const materialTypes = ['text', 'video', 'pdf', 'image', 'link', 'audio', 'document'];
const officeExtensions = new Set(['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.ods', '.odp']);
const typeExtensions = {
  pdf: new Set(['.pdf']),
  image: new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']),
  video: new Set(['.mp4', '.webm', '.mov', '.ogv']),
  audio: new Set(['.mp3', '.wav', '.ogg', '.m4a']),
  document: officeExtensions,
};

const inlineQuizSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(2000).optional().default(''),
    passingScore: z.coerce.number().min(0).max(100).default(75),
    maxTabViolations: z.coerce
      .number({ invalid_type_error: 'Batas peringatan pelanggaran harus berupa angka.' })
      .int('Batas peringatan pelanggaran harus berupa bilangan bulat.')
      .min(0, 'Batas peringatan pelanggaran minimal 0.')
      .max(20, 'Batas peringatan pelanggaran maksimal 20.')
      .default(3),
    status: z.enum(['draft', 'published']).default('published'),
    questions: z
      .array(
        z.object({
          text: z.string().trim().min(2).max(2000),
          imagePath: z.string().trim().max(500).nullable().optional().default(null),
          options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
          correctOption: z.number().int().min(0).max(5),
        })
      )
      .min(1)
      .max(100),
  })
  .optional()
  .nullable();

const courseInput = z.object({
  courseCode: z.string().trim().min(2).max(30),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).default(''),
  category: z
    .enum(['Wajib', 'Pilihan', 'Opsional'])
    .default('Wajib')
    .transform((val) => (val === 'Opsional' ? 'Pilihan' : val)),
  targetDivision: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .default(null)
    .transform((val) => (val && val.length > 0 ? val : null)),
  trainerNpk: z.string().trim().max(50).optional().default(''),
  enrollmentScope: z.enum(['all', 'specific']).default('all'),
  targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([]),
  validityDays: z.coerce.number().int().min(1).max(3650).nullable().optional().default(null),
  prerequisiteCourseIds: z.array(z.coerce.number().int().positive()).max(50).nullable().optional().default(null),
  recertifyCourseId: z.coerce.number().int().positive().nullable().optional().default(null),
  publishMode: z.enum(['draft', 'submit_review', 'publish_now']).optional().default('draft'),
  reviewerEmail: z.string().trim().max(254).optional().default(''),
  reviewComment: z.string().trim().max(1000).optional().default(''),
  quiz: inlineQuizSchema,
});

function isYouTubeUrl(value) {
  try {
    const url = new URL(value);
    return (
      [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'youtu.be',
        'www.youtube-nocookie.com',
        'youtube-nocookie.com',
      ].includes(url.hostname.toLowerCase()) && url.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

function cleanUploadedFile(file) {
  if (file?.path) fs.unlink(file.path).catch(() => {});
}

// Resolves a stored material filename strictly inside uploadDirectory.
function materialFileOnDisk(filePath) {
  if (!filePath || path.basename(filePath) !== filePath) return null;
  const resolved = path.resolve(uploadDirectory, filePath);
  return resolved.startsWith(`${uploadDirectory}${path.sep}`) ? resolved : null;
}

function isReviewSession(req) {
  return req.user?.role === 'reviewer' && req.user?.scope === 'reviewer_portal';
}

// Saves normalized course prerequisites into dbo.course_prerequisites (1NF junction table).
async function saveCoursePrerequisites(courseId, prerequisiteCourseIds) {
  const uniqueIds = Array.from(
    new Set(
      (Array.isArray(prerequisiteCourseIds) ? prerequisiteCourseIds : [])
        .map(Number)
        .filter((n) => Number.isSafeInteger(n) && n > 0 && n !== Number(courseId))
    )
  );
  await pool
    .request()
    .input('cid', sql.BigInt, courseId)
    .query('DELETE FROM dbo.course_prerequisites WHERE course_id=@cid');
  if (!uniqueIds.length) return [];
  const req = pool.request().input('cid', sql.BigInt, courseId);
  const placeholders = uniqueIds.map((pid, idx) => {
    req.input(`pid${idx}`, sql.BigInt, pid);
    return `@pid${idx}`;
  });
  await req.query(`
    INSERT INTO dbo.course_prerequisites (course_id, prerequisite_course_id)
    SELECT @cid, c.course_id
    FROM dbo.courses c
    WHERE c.course_id IN (${placeholders.join(',')}) AND c.course_id <> @cid
  `);
  return uniqueIds;
}

// Resolves a department_id FK from a department name (null when unmatched or empty).
async function resolveDepartmentIdByName(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const res = await pool
    .request()
    .input('name', sql.NVarChar(120), trimmed)
    .query('SELECT department_id FROM dbo.departments WHERE name=@name');
  return res.recordset[0]?.department_id ?? null;
}

// Parses either a raw positive integer course ID or an encrypted public_id token.
function parseCourseRouteId(value) {
  const raw = String(value || '');
  if (/^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0)
    return { success: true, data: Number(raw) };
  const decoded = decodePublicId('course', raw);
  return decoded ? { success: true, data: decoded } : { success: false };
}

// Ensures a stored cover thumbnail path stays inside uploads/courses.
function resolveStoredThumbnailPath(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(THUMBNAIL_PATH_PREFIX)) return null;
  const filename = publicPath.slice(THUMBNAIL_PATH_PREFIX.length);
  if (!THUMBNAIL_FILENAME_REGEX.test(filename)) return null;
  const resolved = path.resolve(courseUploadDir, filename);
  return resolved.startsWith(`${courseUploadDir}${path.sep}`) ? resolved : null;
}

async function saveCourseTargetStudents(courseId, studentNpks, addedBy) {
  await pool
    .request()
    .input('cid', sql.BigInt, courseId)
    .query('DELETE FROM dbo.course_target_students WHERE course_id=@cid');
  const clean = Array.from(new Set((studentNpks || []).map((v) => String(v || '').trim()).filter(Boolean)));
  await Promise.all(
    clean.map((sNpk) =>
      pool
        .request()
        .input('cid', sql.BigInt, courseId)
        .input('snpk', sql.VarChar(50), sNpk)
        .input('by', sql.VarChar(50), addedBy)
        .query('INSERT INTO dbo.course_target_students(course_id, student_npk, added_by) VALUES(@cid, @snpk, @by)')
    )
  );
  return clean;
}

// Checks whether the requesting user has access to a given course.
async function courseAccess(courseId, user) {
  const isWideScope = user.role !== 'teacher';
  const request = pool
    .request()
    .input('id', sql.BigInt, courseId)
    .input('npk', sql.VarChar(50), user.sub)
    .input('isAdmin', sql.Bit, isWideScope);
  const result = await request.query(
    'SELECT 1 AS allowed FROM dbo.courses WHERE course_id=@id AND (@isAdmin=1 OR created_by=@npk OR assigned_trainer_npk=@npk)'
  );
  return result.recordset.length > 0;
}

// Returns 'published' or 'pending_review' when course editing must be locked; null when editable.
async function getCourseEditLock(courseId) {
  const result = await pool
    .request()
    .input('id', sql.BigInt, courseId)
    .query('SELECT review_status FROM dbo.courses WHERE course_id=@id');
  if (!result.recordset.length) return null;
  const st = result.recordset[0].review_status || 'draft';
  if (st === 'published') return 'published';
  if (st === 'pending_review' || st === 'pending_admin') return 'pending_review';
  return null;
}

async function isCoursePublished(courseId) {
  return Boolean(await getCourseEditLock(courseId));
}

// Reverts an approved/pending course back to 'draft' when a teacher modifies its content, requiring re-review.
async function resetCourseReviewForTeacherEdit(courseId, user, reason = 'Perubahan konten oleh Teacher') {
  if (user?.role !== 'teacher') return false;
  const res = await pool
    .request()
    .input('id', sql.BigInt, courseId)
    .input('by', sql.VarChar(50), user.sub)
    .input(
      'desc',
      sql.NVarChar(500),
      `${reason} — status review course #${courseId} dikembalikan ke Draft (wajib review ulang)`.slice(0, 500)
    ).query(`UPDATE dbo.courses
      SET review_status='draft', reviewed_at=NULL, reviewer_comment=NULL, updated_by=@by, updated_at=SYSUTCDATETIME()
      WHERE course_id=@id AND review_status IN ('approved', 'pending_review', 'pending_admin');
      SELECT @@ROWCOUNT AS affected;`);
  const affected = Number(res.recordset?.[0]?.affected || 0);
  if (affected > 0) {
    await pool
      .request()
      .input('by', sql.VarChar(50), user.sub)
      .input(
        'desc',
        sql.NVarChar(500),
        `${reason} — status review course #${courseId} dikembalikan ke Draft (wajib review ulang)`.slice(0, 500)
      )
      .query(
        `INSERT INTO dbo.activity_logs(employee_npk, activity_type, description) VALUES(@by, 'course_review_reset', @desc)`
      )
      .catch(() => {});
    return true;
  }
  return false;
}

function sendCoursePublishedLock(res, lockType = 'published') {
  if (lockType === 'pending_review' || lockType === 'pending_admin') {
    return res.status(409).json({
      error: {
        code: 'COURSE_IN_REVIEW_LOCKED',
        message:
          'Course sedang menunggu pemeriksaan Reviewer. Penyuntingan dikunci sementara sampai Reviewer selesai memberikan keputusan.',
      },
    });
  }
  return res.status(409).json({
    error: {
      code: 'COURSE_PUBLISHED_LOCKED',
      message:
        'Course sedang dipublikasikan dan aktif di portal Student. Tarik course dari publikasi terlebih dahulu sebelum melakukan perubahan.',
    },
  });
}

async function getActiveLearnersForCourse(courseCode) {
  const studentPool = getStudentManagementPool();
  if (!studentPool || !courseCode) return { count: 0, npks: [] };
  try {
    const [rows] = await studentPool.execute(
      `SELECT DISTINCT s.npk
       FROM course_enrollments e
       JOIN courses c ON c.course_id = e.course_id
       JOIN student_accounts s ON s.student_id = e.student_id
       WHERE c.course_code = ? AND e.enrollment_status = 'active' AND s.status = 'active'`,
      [courseCode]
    );
    const npks = rows.map((r) => String(r.npk || '').trim()).filter(Boolean);
    return { count: npks.length, npks };
  } catch {
    return { count: 0, npks: [] };
  }
}

async function inspectCourseQuizReadiness(courseCode, pretestSessionIds) {
  let hasPretestQuestions = false;
  let hasPostTestQuestions = false;
  const invalidScoreQuizzes = [];
  try {
    const store = getQuizStore();
    const [quizRows] = await store.execute(
      `
      SELECT q.quiz_id, q.title, q.quiz_type, q.session_id, q.status,
        (SELECT COUNT(*) FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id) AS question_count,
        (SELECT COALESCE(SUM(qq.points), 0) FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id) AS total_points
      FROM course_quizzes q
      JOIN courses c ON c.course_id = q.course_id
      WHERE c.course_code = ? AND q.status <> 'inactive'
    `,
      [courseCode]
    );

    for (const qz of quizRows) {
      if (Number(qz.question_count || 0) < 1) continue;
      const totalPts = Number(Number(qz.total_points || 0).toFixed(2));
      if (Math.abs(totalPts - 100) > 0.01) {
        invalidScoreQuizzes.push(`"${qz.title || 'Evaluasi'}" (total skor ${totalPts}, harus tepat 100)`);
      }
      if (qz.quiz_type === 'post_test' || Number(qz.session_id || 0) === 0) {
        hasPostTestQuestions = true;
      } else if (pretestSessionIds.includes(Number(qz.session_id))) {
        hasPretestQuestions = true;
      }
    }
  } catch (quizErr) {
    console.warn('Quiz readiness lookup skipped:', quizErr?.message || quizErr);
  }
  return { hasPretestQuestions, hasPostTestQuestions, invalidScoreQuizzes };
}

// Verifies a course has an active teacher, active pretest with questions, module material, post test,
// and that every non-inactive evaluation totals exactly 100 points.
async function validateCourseContentCompleteness(courseId, courseCode) {
  const courseMetaRes = await pool.request().input('id', sql.BigInt, courseId).query(`
    SELECT c.assigned_trainer_npk, trainer.status AS trainer_status, trainer.role AS trainer_role
    FROM dbo.courses c
    LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk = c.assigned_trainer_npk
    WHERE c.course_id = @id
  `);
  const metaRow = courseMetaRes.recordset?.[0] || {};
  const hasTeacher = Boolean(String(metaRow.assigned_trainer_npk || '').trim()) && metaRow.trainer_status === 'active';

  const sessRes = await pool.request().input('id', sql.BigInt, courseId).query(`
    SELECT s.session_id, LOWER(COALESCE(s.session_category, 'modul')) AS session_category, s.status,
      (SELECT COUNT(*) FROM dbo.course_materials m WHERE m.session_id = s.session_id) AS material_count
    FROM dbo.course_sessions s
    WHERE s.course_id = @id AND s.status = 'active'
  `);
  const activeSessions = sessRes.recordset || [];
  const pretestSessionIds = activeSessions
    .filter((s) => s.session_category === 'pretest')
    .map((s) => Number(s.session_id));
  const hasModuleMaterial = activeSessions.some(
    (s) => s.session_category === 'modul' && Number(s.material_count || 0) > 0
  );

  const { hasPretestQuestions, hasPostTestQuestions, invalidScoreQuizzes } = await inspectCourseQuizReadiness(
    courseCode,
    pretestSessionIds
  );

  const missing = [];
  if (!hasTeacher) missing.push('Teacher Penanggung Jawab (pilih Teacher aktif pengampu course)');
  if (!hasPretestQuestions) missing.push('Pretest (minimal 1 sesi Pretest berstatus Aktif beserta minimal 1 soal)');
  if (!hasModuleMaterial)
    missing.push('Modul / Materi (minimal 1 sesi Modul berstatus Aktif beserta minimal 1 konten materi)');
  if (!hasPostTestQuestions) missing.push('Post Test (minimal 1 soal Post Test)');
  if (invalidScoreQuizzes.length > 0)
    missing.push(`Total skor soal wajib tepat 100 pada: ${invalidScoreQuizzes.join(', ')}`);

  return {
    ok: missing.length === 0,
    hasTeacher,
    hasPretest: hasPretestQuestions,
    hasModuleMaterial,
    hasPostTest: hasPostTestQuestions,
    missing,
    message: missing.length
      ? `Lengkapi seluruh syarat wajib sebelum mengirim ke Reviewer atau mempublikasikan course: ${missing.join('; ')}.`
      : '',
  };
}

// Parses session material metadata and validates/converts uploaded files to WebP when applicable.
async function parseAndProcessMaterialUpload(
  req,
  { hasExpectedFileSignature, convertDiskImageToWebP, includeSortOrder = false }
) {
  const input = z
    .object({
      title: z.string().trim().min(2).max(200),
      type: z.enum(materialTypes),
      content: z.string().max(20000).optional().default(''),
      ...(includeSortOrder ? { sortOrder: z.coerce.number().int().min(0).max(10000).optional() } : {}),
      minReadMinutes: z.coerce.number().int().min(0).max(180).default(1),
    })
    .safeParse(req.body);
  if (!input.success) {
    cleanUploadedFile(req.file);
    return { status: 400, error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } };
  }
  const { type } = input.data;
  const extension = req.file ? path.extname(req.file.filename).toLowerCase() : '';
  if (req.file) {
    if (!(await hasExpectedFileSignature(req.file.path, extension))) {
      cleanUploadedFile(req.file);
      return {
        status: 415,
        error: { code: 'INVALID_FILE_CONTENT', message: 'Isi file tidak cocok dengan format yang dipilih.' },
      };
    }
    if (type === 'image' || typeExtensions.image.has(extension)) {
      const webpConversion = await convertDiskImageToWebP(req.file.path);
      if (webpConversion) {
        req.file.path = webpConversion.filePath;
        req.file.filename = webpConversion.filename;
      }
    }
  }
  return { data: input.data, extension };
}

module.exports = {
  courseUploadDir,
  THUMBNAIL_PATH_PREFIX,
  THUMBNAIL_FILENAME_REGEX,
  materialTypes,
  officeExtensions,
  typeExtensions,
  inlineQuizSchema,
  courseInput,
  isYouTubeUrl,
  cleanUploadedFile,
  materialFileOnDisk,
  isReviewSession,
  parseCourseRouteId,
  resolveStoredThumbnailPath,
  saveCourseTargetStudents,
  saveCoursePrerequisites,
  resolveDepartmentIdByName,
  courseAccess,
  getCourseEditLock,
  isCoursePublished,
  resetCourseReviewForTeacherEdit,
  sendCoursePublishedLock,
  getActiveLearnersForCourse,
  validateCourseContentCompleteness,
  parseAndProcessMaterialUpload,
};
