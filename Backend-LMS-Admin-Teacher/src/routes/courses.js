const express = require('express');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { authenticate, allowRoles, requirePermission, requestHasPermission } = require('../middleware/auth');
const { paginateCollection } = require('../middleware/pagination');
const { courseCoverUpload } = require('../middleware/forum-upload');
const { materialUpload, uploadDirectory, hasExpectedFileSignature } = require('../middleware/material-upload');
const { uploadLimiter } = require('../middleware/rate-limit');
const { parseImageBuffer } = require('../services/forum-image');
const { convertImageBufferToWebP, convertDiskImageToWebP } = require('../services/image-converter');
const { syncStudentNow, deleteStudentMaterial, deleteStudentCourse } = require('../services/student-sync');
const { encodePublicId, decodePublicId } = require('../services/public-route-id');
const { getQuizStore } = require('../services/quiz-store');
const { getStudentManagementPool } = require('../services/student-auth');
const { enrollCourseAudience } = require('../services/course-enrollments');
const { sendReviewInvitation } = require('../services/review-mail');

const router = express.Router();
const courseUploadDir = path.resolve(__dirname, '../../uploads/courses');
const THUMBNAIL_PATH_PREFIX = '/courses/thumbnails/';
const THUMBNAIL_FILENAME_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;
const materialTypes = ['text', 'video', 'pdf', 'image', 'link', 'audio', 'document'];
const officeExtensions = new Set(['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.ods', '.odp']);
const typeExtensions = {
  pdf: new Set(['.pdf']),
  image: new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']),
  video: new Set(['.mp4', '.webm', '.mov', '.ogv']),
  audio: new Set(['.mp3', '.wav', '.ogg', '.m4a']),
  document: officeExtensions
};

function isYouTubeUrl(value) {
  try {
    const url = new URL(value);
    return ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(url.hostname.toLowerCase())
      && url.protocol === 'https:';
  } catch { return false; }
}

function cleanUploadedFile(file) {
  if (file?.path) fs.unlink(file.path).catch(() => {});
}

function materialFileOnDisk(filePath) {
  if (!filePath || path.basename(filePath) !== filePath) return null;
  const resolved = path.resolve(uploadDirectory, filePath);
  return resolved.startsWith(`${uploadDirectory}${path.sep}`) ? resolved : null;
}

function isReviewSession(req) {
  return req.user?.role === 'reviewer' && req.user?.scope === 'reviewer_portal';
}

function parseCourseRouteId(value) {
  const raw = String(value || '');
  if (/^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0) return { success: true, data: Number(raw) };
  const decoded = decodePublicId('course', raw);
  return decoded ? { success: true, data: decoded } : { success: false };
}

/**
 * Memastikan path file sampul yang disimpan berada di dalam direktori uploads/courses.
 */
function resolveStoredThumbnailPath(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(THUMBNAIL_PATH_PREFIX)) return null;
  const filename = publicPath.slice(THUMBNAIL_PATH_PREFIX.length);
  if (!THUMBNAIL_FILENAME_REGEX.test(filename)) return null;
  const resolved = path.resolve(courseUploadDir, filename);
  return resolved.startsWith(`${courseUploadDir}${path.sep}`) ? resolved : null;
}

/**
 * Menyajikan file gambar sampul course aktif untuk portal Admin/Teacher maupun Native Student.
 * Dipasang sebelum middleware role admin/teacher agar tag <img> lintas portal dapat memuat sampul dengan aman.
 */
router.get('/thumbnails/:filename', async (req, res, next) => {
  const filename = z.string().regex(THUMBNAIL_FILENAME_REGEX).safeParse(req.params.filename);
  if (!filename.success) return res.sendStatus(404);
  try {
    const publicPath = `${THUMBNAIL_PATH_PREFIX}${filename.data}`;
    const found = await pool.request()
      .input('path', sql.NVarChar(500), publicPath)
      .query(`SELECT TOP 1 course_id FROM dbo.courses WHERE thumbnail_path=@path AND status='active'`);
    if (!found.recordset[0]) return res.sendStatus(404);
    const filePath = resolveStoredThumbnailPath(publicPath);
    if (!filePath) return res.sendStatus(404);
    await fs.access(filePath);
    res.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    });
    res.type(path.extname(filePath));
    res.sendFile(filePath, error => { if (error && !res.headersSent) next(error); });
  } catch (error) {
    if (error.code === 'ENOENT') return res.sendStatus(404);
    next(error);
  }
});

router.post('/review-links/redeem', async (req, res, next) => {
  const token = z.string().trim().min(20).max(200).safeParse(req.body?.token);
  if (!token.success) return res.status(400).json({ error: { code: 'INVALID_TOKEN', message: 'Token review course tidak valid.' } });
  const tokenHash = crypto.createHash('sha256').update(token.data).digest('hex');
  try {
    const result = await pool.request().input('hash', sql.Char(64), tokenHash).query(`
      UPDATE dbo.course_review_links SET used_at=SYSUTCDATETIME()
      OUTPUT INSERTED.link_id, INSERTED.course_id, INSERTED.reviewer_npk
      WHERE token_hash=@hash AND used_at IS NULL AND expires_at > SYSUTCDATETIME()`);
    const link = result.recordset[0];
    if (!link) return res.status(401).json({ error: { code: 'TOKEN_EXPIRED', message: 'Link review course sudah digunakan atau kedaluwarsa.' } });

    const reviewerResult = await pool.request().input('npk', sql.VarChar(50), link.reviewer_npk)
      .query(`SELECT employee_npk,fullname,email FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='reviewer' AND status='active'`);
    const reviewer = reviewerResult.recordset[0];
    if (!reviewer) return res.status(403).json({ error: { code: 'REVIEWER_INACTIVE', message: 'Akun reviewer tidak aktif.' } });

    const overview = await loadCourseOverview(link.course_id, { includeSubmissions: false, user: { role: 'reviewer', sub: reviewer.employee_npk } });
    if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

    const reviewToken = jwt.sign(
      { sub: reviewer.employee_npk, name: reviewer.fullname, role: 'reviewer', scope: 'reviewer_portal', courseId: Number(link.course_id) },
      env.JWT_SECRET,
      { expiresIn: '2h', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE }
    );
    res.json({ reviewToken, reviewer, ...overview });
  } catch (error) { next(error); }
});

router.use(authenticate);

async function loadCourseOverview(courseId, { includeSubmissions = true, user = null } = {}) {
  const courseResult = await pool.request().input('id', sql.BigInt, courseId)
    .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.enrollment_scope,
      c.review_status,c.reviewer_npk,c.reviewer_comment,c.admin_comment,c.reviewed_at,c.published_at,
      c.thumbnail_path,c.status,c.created_at,c.updated_at,
      c.assigned_trainer_npk,trainer.fullname AS assigned_trainer_name,
      creator.fullname AS created_by_name,rev.fullname AS reviewer_name
      FROM dbo.courses c
      LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
      LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk=c.reviewer_npk
      JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
      WHERE c.course_id=@id`);
  const course = courseResult.recordset[0];
  if (!course) return null;
  course.public_id = encodePublicId('course', course.course_id);
  course.review_status = course.review_status || 'published';
  course.enrollment_scope = course.enrollment_scope || 'all';

  const sessionsResult = await pool.request().input('id', sql.BigInt, courseId)
    .query(`SELECT session_id,title,session_category,sort_order,status,created_at FROM dbo.course_sessions WHERE course_id=@id
      ORDER BY CASE session_category WHEN 'pretest' THEN 1 WHEN 'modul' THEN 2 WHEN 'posttest' THEN 3 ELSE 2 END, sort_order, session_id`);
  const materialResult = await pool.request().input('id', sql.BigInt, courseId)
    .query(`SELECT m.material_id,m.session_id,m.title,m.material_type,m.content,m.file_path,
      ISNULL(m.min_read_minutes, 1) AS min_read_minutes,
      COALESCE(m.original_file_name, ms.original_file_name) AS original_file_name,m.sort_order,m.created_at
      FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
      LEFT JOIN dbo.material_submissions ms ON ms.published_material_id=m.material_id AND ms.status='published'
      WHERE s.course_id=@id ORDER BY s.sort_order,s.session_id,m.sort_order,m.material_id`);

  const sessions = sessionsResult.recordset.map(session => ({
    ...session,
    materials: materialResult.recordset.filter(material => material.session_id === session.session_id).map(material => ({
      material_id: material.material_id,
      title: material.title,
      material_type: material.material_type,
      min_read_minutes: Number(material.min_read_minutes ?? 1),
      content: material.content,
      sort_order: material.sort_order,
      created_at: material.created_at,
      original_file_name: material.original_file_name || null,
      fileUrl: material.file_path ? `/material-workflow/published/${material.material_id}/file` : null
    }))
  }));

  const targetRes = await pool.request().input('id', sql.BigInt, courseId)
    .query('SELECT student_npk, created_at FROM dbo.course_target_students WHERE course_id=@id ORDER BY id');
  let targetStudents = targetRes.recordset.map(r => ({ npk: r.student_npk, fullname: r.student_npk }));
  const studentPool = getStudentManagementPool();
  if (studentPool && targetStudents.length) {
    try {
      const npks = targetStudents.map(t => t.npk);
      const [stuRows] = await studentPool.query(
        `SELECT npk,fullname,department FROM student_accounts WHERE npk IN (${npks.map(() => '?').join(',')})`,
        npks
      );
      const map = new Map(stuRows.map(s => [s.npk, s]));
      targetStudents = targetStudents.map(t => ({
        npk: t.npk,
        fullname: map.get(t.npk)?.fullname || t.npk,
        department: map.get(t.npk)?.department || ''
      }));
    } catch {}
  }

  let quiz = null;
  const moduleQuizzes = {};
  try {
    const store = getQuizStore();
    const [quizRows] = await store.execute(
      `SELECT q.quiz_id,q.session_id,q.quiz_type,q.title,q.description,q.passing_score,q.status,q.updated_at
       FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id WHERE c.course_code=?`,
      [course.course_code]
    );
    for (const qz of quizRows) {
      const [questions] = await store.execute(
        `SELECT question_id,question_type,question_text AS text,image_path,options,correct_option,answer_key,sort_order
         FROM course_quiz_questions WHERE quiz_id=? ORDER BY sort_order,question_id`,
        [qz.quiz_id]
      );
      const formatted = {
        ...qz,
        passing_score: Number(qz.passing_score ?? 75),
        questions: questions.map(q => ({
          ...q,
          question_type: q.question_type || 'pg',
          image_path: q.image_path || null,
          options: typeof q.options === 'string' ? JSON.parse(q.options) : (q.options || []),
          correct_option: Number(q.correct_option ?? 0),
          answer_key: q.answer_key || null
        }))
      };
      if (qz.quiz_type === 'module_quiz' && Number(qz.session_id) > 0) {
        moduleQuizzes[String(qz.session_id)] = formatted;
      } else if (!quiz) {
        quiz = formatted;
      }
    }
  } catch {}

  let submissions = [];
  if (includeSubmissions && user) {
    const submissionsResult = await pool.request().input('id', sql.BigInt, courseId)
      .input('npk', sql.VarChar(50), user.sub).input('isAdmin', sql.Bit, user.role === 'admin')
      .query(`SELECT ms.submission_id,ms.session_id,ms.title,ms.material_type,ms.content,ms.original_file_name,
        ms.status,ms.submitted_by,submitter.fullname AS submitter_name,ms.reviewer_npk,reviewer.fullname AS reviewer_name,
        ms.reviewer_comment,ms.admin_comment,ms.created_at,ms.published_material_id
        FROM dbo.material_submissions ms JOIN dbo.course_sessions s ON s.session_id=ms.session_id
        JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
        LEFT JOIN dbo.employee_accounts reviewer ON reviewer.employee_npk=ms.reviewer_npk
        WHERE s.course_id=@id AND (@isAdmin=1 OR ms.submitted_by=@npk) ORDER BY ms.created_at DESC`);
    submissions = submissionsResult.recordset;
  }

  return { course, sessions, targetStudents, quiz, moduleQuizzes, submissions };
}

async function saveCourseTargetStudents(courseId, studentNpks, addedBy) {
  await pool.request().input('cid', sql.BigInt, courseId).query('DELETE FROM dbo.course_target_students WHERE course_id=@cid');
  const clean = Array.from(new Set((studentNpks || []).map(v => String(v || '').trim()).filter(Boolean)));
  for (const sNpk of clean) {
    await pool.request().input('cid', sql.BigInt, courseId).input('snpk', sql.VarChar(50), sNpk).input('by', sql.VarChar(50), addedBy)
      .query('INSERT INTO dbo.course_target_students(course_id, student_npk, added_by) VALUES(@cid, @snpk, @by)');
  }
  return clean;
}

async function upsertCourseQuizInline(courseRow, quizData, actorNpk) {
  if (!quizData || !Array.isArray(quizData.questions) || quizData.questions.length === 0) return null;
  const store = getQuizStore();
  const isPublished = (courseRow.review_status || 'draft') === 'published';
  await store.execute(
    `INSERT INTO courses(course_code,title,description,category,enrollment_scope,status)
     VALUES(?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),category=VALUES(category),enrollment_scope=VALUES(enrollment_scope)`,
    [courseRow.course_code, courseRow.title, courseRow.description || '', ['Wajib', 'Pilihan'].includes(courseRow.category) ? courseRow.category : 'Wajib', courseRow.enrollment_scope === 'specific' ? 'specific' : 'all', isPublished ? 'active' : 'inactive']
  );
  const [cRows] = await store.execute('SELECT course_id FROM courses WHERE course_code=? LIMIT 1', [courseRow.course_code]);
  if (!cRows.length) return null;

  const conn = await store.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute(
      "SELECT quiz_id FROM course_quizzes WHERE course_id=? AND quiz_type='post_test' AND session_id=0 FOR UPDATE",
      [cRows[0].course_id]
    );
    let quizId;
    if (existing.length) {
      quizId = existing[0].quiz_id;
      await conn.execute('UPDATE course_quizzes SET title=?,description=?,passing_score=?,status=?,updated_by=? WHERE quiz_id=?',
        [quizData.title, quizData.description || null, quizData.passingScore ?? 75, quizData.status || 'published', actorNpk, quizId]);
      await conn.execute('DELETE FROM course_quiz_questions WHERE quiz_id=?', [quizId]);
    } else {
      const [created] = await conn.execute(
        "INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,status,created_by,updated_by) VALUES(?,0,'post_test',?,?,?,?,?,?)",
        [cRows[0].course_id, quizData.title, quizData.description || null, quizData.passingScore ?? 75, quizData.status || 'published', actorNpk, actorNpk]
      );
      quizId = created.insertId;
    }
    for (const [idx, q] of quizData.questions.entries()) {
      const qType = q.questionType || 'pg';
      await conn.execute(
        'INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,image_path,options,correct_option,answer_key,sort_order) VALUES(?,?,?,?,?,?,?,?)',
        [quizId, qType, q.text, q.imagePath || null, JSON.stringify(qType === 'pg' ? (q.options || []) : []), qType === 'pg' ? (q.correctOption ?? 0) : 0, q.answerKey || null, idx + 1]
      );
    }
    await conn.commit();
    return quizId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

async function courseAccess(courseId, user) {
  const isWideScope = user.role !== 'teacher';
  const request = pool.request().input('id', sql.BigInt, courseId).input('npk', sql.VarChar(50), user.sub)
    .input('isAdmin', sql.Bit, isWideScope);
  const result = await request.query('SELECT 1 AS allowed FROM dbo.courses WHERE course_id=@id AND (@isAdmin=1 OR created_by=@npk OR assigned_trainer_npk=@npk)');
  return result.recordset.length > 0;
}

const inlineQuizSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  passingScore: z.coerce.number().min(0).max(100).default(75),
  status: z.enum(['draft', 'published']).default('published'),
  questions: z.array(z.object({
    text: z.string().trim().min(2).max(2000),
    imagePath: z.string().trim().max(500).nullable().optional().default(null),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
    correctOption: z.number().int().min(0).max(5)
  })).min(1).max(100)
}).optional().nullable();

const courseInput = z.object({
  courseCode: z.string().trim().min(2).max(30),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).default(''),
  category: z.enum(['Wajib', 'Pilihan', 'Opsional']).default('Wajib').transform(val => (val === 'Opsional' ? 'Pilihan' : val)),
  trainerNpk: z.string().trim().max(50).optional().default(''),
  enrollmentScope: z.enum(['all', 'specific']).default('all'),
  targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([]),
  quiz: inlineQuizSchema
});

router.get('/next-code', requirePermission('courses.create'), async (_req, res, next) => {
  try {
    const result = await pool.request().query(`SELECT course_code FROM dbo.courses`);
    const existing = new Set();
    let maxSeq = 0;
    for (const row of result.recordset) {
      const code = String(row.course_code || '').trim().toUpperCase();
      if (!code) continue;
      existing.add(code);
      const match = code.match(/-(\d+)$/);
      if (match) {
        const num = Number(match[1]);
        if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
      }
    }
    let nextSeq = Math.max(maxSeq, result.recordset.length) + 1;
    let candidate = `DX-CRS-${String(nextSeq).padStart(3, '0')}`;
    while (existing.has(candidate)) {
      nextSeq += 1;
      candidate = `DX-CRS-${String(nextSeq).padStart(3, '0')}`;
    }
    res.json({ code: candidate, sequence: nextSeq });
  } catch (error) { next(error); }
});

router.get('/reviewer/queue', requirePermission('materials.review'), async (req, res, next) => {
  try {
    const canWideReview = req.user.role === 'admin';
    const result = await pool.request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .input('wide', sql.Bit, canWideReview ? 1 : 0)
      .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.enrollment_scope,
        c.review_status,c.reviewer_npk,c.reviewer_comment,c.admin_comment,c.reviewed_at,c.updated_at,
        creator.fullname AS created_by_name,trainer.fullname AS assigned_trainer_name,
        (SELECT COUNT(*) FROM dbo.course_sessions s WHERE s.course_id=c.course_id) AS session_count,
        (SELECT COUNT(*) FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id WHERE s.course_id=c.course_id) AS material_count
        FROM dbo.courses c
        JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
        LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
        WHERE c.status='active' AND c.review_status IN ('pending_review','approved','revision_requested')
          AND (@wide=1 OR c.reviewer_npk=@npk)
        ORDER BY CASE c.review_status WHEN 'pending_review' THEN 0 ELSE 1 END, c.updated_at DESC`);
    const courses = result.recordset.map(c => ({ ...c, public_id: encodePublicId('course', c.course_id) }));
    res.json({ courses });
  } catch (error) { next(error); }
});

router.get('/', requirePermission('courses.view'), async (req, res, next) => {
  try {
    const result = await pool.request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.enrollment_scope,
        c.review_status,c.reviewer_npk,rev.fullname AS reviewer_name,c.reviewer_comment,c.admin_comment,
        c.reviewed_at,c.published_at,c.thumbnail_path,c.status,c.assigned_trainer_npk,
        (SELECT COUNT(*) FROM dbo.course_sessions s WHERE s.course_id=c.course_id) AS session_count,
        (SELECT COUNT(*) FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id WHERE s.course_id=c.course_id) AS material_count,
        (SELECT COUNT(*) FROM dbo.course_target_students ts WHERE ts.course_id=c.course_id) AS target_student_count
        FROM dbo.courses c
        LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk=c.reviewer_npk
        WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)
        ORDER BY c.title`);
    const page = paginateCollection(req, result.recordset.map(course => ({
      ...course,
      public_id: encodePublicId('course', course.course_id)
    })));
    res.json({ courses: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

router.post('/', requirePermission('courses.create'), async (req, res, next) => {
  const parsed = courseInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Periksa kode, judul, deskripsi, kategori, dan pengaturan enrollment course.' } });
  try {
    const { courseCode, title, description, category, trainerNpk, enrollmentScope, targetStudentNpks, quiz } = parsed.data;
    if (trainerNpk && !(await requestHasPermission(req, 'courses.assign_trainer'))) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Peran Anda tidak memiliki hak untuk menugaskan trainer.' } });
    }
    if (trainerNpk) {
      const trainer = await pool.request().input('npk', sql.VarChar(50), trainerNpk)
        .query(`SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
      if (!trainer.recordset.length) return res.status(400).json({ error: { code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } });
    }
    const result = await pool.request().input('code', sql.VarChar(30), courseCode).input('title', sql.NVarChar(200), title)
      .input('description', sql.NVarChar(4000), description).input('category', sql.VarChar(20), category)
      .input('scope', sql.VarChar(20), enrollmentScope)
      .input('creator', sql.VarChar(50), req.user.sub).input('trainer', sql.VarChar(50), trainerNpk || null)
      .query(`INSERT INTO dbo.courses(course_code,title,description,category,enrollment_scope,review_status,status,created_by,updated_by,assigned_trainer_npk)
              OUTPUT INSERTED.course_id, INSERTED.course_code, INSERTED.title, INSERTED.category, INSERTED.enrollment_scope, INSERTED.review_status, INSERTED.thumbnail_path
              VALUES(@code,@title,@description,@category,@scope,'draft','active',@creator,@creator,@trainer);
              INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
              VALUES(@creator,'course_created',CONCAT(N'Membuat course ',@code));`);
    const created = result.recordset[0];
    if (enrollmentScope === 'specific' && targetStudentNpks.length) {
      await saveCourseTargetStudents(created.course_id, targetStudentNpks, req.user.sub);
    }
    if (quiz) {
      await upsertCourseQuizInline({ ...created, description, category }, quiz, req.user.sub);
    }
    res.status(201).json({ course: { ...created, public_id: encodePublicId('course', created.course_id) } });
  } catch (error) { if (error.number === 2627 || error.number === 2601) error.status = 409; next(error); }
});

router.put('/:id', requirePermission('courses.create'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).default(''),
    category: z.enum(['Wajib', 'Pilihan', 'Opsional']).transform(val => (val === 'Opsional' ? 'Pilihan' : val)),
    enrollmentScope: z.enum(['all', 'specific']).default('all'),
    targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([])
  }).safeParse(req.body);
  if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data pembaruan course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const { title, description, category, enrollmentScope, targetStudentNpks } = input.data;
    const updated = await pool.request()
      .input('id', sql.BigInt, id.data)
      .input('title', sql.NVarChar(200), title)
      .input('description', sql.NVarChar(4000), description)
      .input('category', sql.VarChar(20), category)
      .input('scope', sql.VarChar(20), enrollmentScope)
      .input('updater', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET title=@title,description=@description,category=@category,enrollment_scope=@scope,
        updated_by=@updater,updated_at=SYSUTCDATETIME()
        OUTPUT INSERTED.course_id,INSERTED.course_code,INSERTED.review_status
        WHERE course_id=@id`);
    const course = updated.recordset[0];
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if (enrollmentScope === 'specific') {
      await saveCourseTargetStudents(id.data, targetStudentNpks, req.user.sub);
    }
    if ((course.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
      await enrollCourseAudience({ courseCode: course.course_code, scope: enrollmentScope, studentNpks: targetStudentNpks }).catch(() => {});
    }
    res.json({ updated: true, course });
  } catch (error) { next(error); }
});

router.put('/:id/enrollment-scope', requirePermission('courses.create', 'enrollments.decide', 'enrollments.recommend'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({
    enrollmentScope: z.enum(['all', 'specific']),
    targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([])
  }).safeParse(req.body);
  if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih target enrollment All atau Specific.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const updated = await pool.request().input('id', sql.BigInt, id.data).input('scope', sql.VarChar(20), input.data.enrollmentScope)
      .input('updater', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET enrollment_scope=@scope,updated_by=@updater,updated_at=SYSUTCDATETIME()
        OUTPUT INSERTED.course_code,INSERTED.review_status WHERE course_id=@id`);
    const row = updated.recordset[0];
    if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if (input.data.enrollmentScope === 'specific') {
      await saveCourseTargetStudents(id.data, input.data.targetStudentNpks, req.user.sub);
    }
    let enrolled = 0;
    if ((row.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
      const r = await enrollCourseAudience({ courseCode: row.course_code, scope: input.data.enrollmentScope, studentNpks: input.data.targetStudentNpks }).catch(() => ({ enrolled: 0 }));
      enrolled = r.enrolled;
    }
    res.json({ saved: true, enrollmentScope: input.data.enrollmentScope, enrolled });
  } catch (error) { next(error); }
});

/**
 * Mengunggah atau memperbarui foto sampul course (JPG, PNG, GIF, WebP maks. 5 MB)
 * dan menyinkronkannya langsung ke database portal Student.
 */
router.post('/:id/thumbnail', requirePermission('courses.manage_cover'), uploadLimiter, courseCoverUpload.single('thumbnail'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  let savedPath = null;
  try {
    if (!(await courseAccess(id.data, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    }
    if (!req.file) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih file gambar sampul course terlebih dahulu.' } });
    }
    const parsed = parseImageBuffer(req.file.mimetype, req.file.buffer);
    if (!parsed) {
      return res.status(415).json({ error: { code: 'INVALID_IMAGE', message: 'Isi file tidak sesuai dengan format gambar yang diizinkan (JPG, PNG, GIF, atau WebP).' } });
    }
    const existing = await pool.request()
      .input('id', sql.BigInt, id.data)
      .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
    const courseRow = existing.recordset[0];
    if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

    const webp = await convertImageBufferToWebP(req.file.buffer, { quality: 85, maxEdge: 1920 });
    const filename = `${crypto.randomUUID()}${webp.extension}`;
    const publicPath = `${THUMBNAIL_PATH_PREFIX}${filename}`;
    savedPath = path.join(courseUploadDir, filename);
    await fs.mkdir(courseUploadDir, { recursive: true });
    await fs.writeFile(savedPath, webp.buffer, { flag: 'wx', mode: 0o640 });

    await pool.request()
      .input('id', sql.BigInt, id.data)
      .input('path', sql.NVarChar(500), publicPath)
      .input('updater', sql.VarChar(50), req.user.sub)
      .input('code', sql.VarChar(30), courseRow.course_code)
      .query(`UPDATE dbo.courses SET thumbnail_path=@path, updated_by=@updater, updated_at=SYSUTCDATETIME() WHERE course_id=@id;
              INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
              VALUES(@updater,'course_thumbnail_updated',CONCAT(N'Memperbarui foto sampul course ',@code));`);

    const previousFile = resolveStoredThumbnailPath(courseRow.thumbnail_path);
    if (previousFile && previousFile !== savedPath) {
      await fs.unlink(previousFile).catch(() => {});
    }
    await syncStudentNow().catch(() => {});
    res.json({ thumbnail_path: publicPath, course: { course_id: id.data, thumbnail_path: publicPath } });
  } catch (error) {
    if (savedPath) await fs.unlink(savedPath).catch(() => {});
    next(error);
  }
});

/**
 * Menghapus foto sampul course sehingga kembali ke tampilan ikon bawaan.
 */
router.delete('/:id/thumbnail', requirePermission('courses.manage_cover'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    }
    const existing = await pool.request()
      .input('id', sql.BigInt, id.data)
      .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
    const courseRow = existing.recordset[0];
    if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

    await pool.request()
      .input('id', sql.BigInt, id.data)
      .input('updater', sql.VarChar(50), req.user.sub)
      .input('code', sql.VarChar(30), courseRow.course_code)
      .query(`UPDATE dbo.courses SET thumbnail_path=NULL, updated_by=@updater, updated_at=SYSUTCDATETIME() WHERE course_id=@id;
              INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
              VALUES(@updater,'course_thumbnail_removed',CONCAT(N'Menghapus foto sampul course ',@code));`);

    const previousFile = resolveStoredThumbnailPath(courseRow.thumbnail_path);
    if (previousFile) {
      await fs.unlink(previousFile).catch(() => {});
    }
    await syncStudentNow().catch(() => {});
    res.json({ thumbnail_path: null, course: { course_id: id.data, thumbnail_path: null } });
  } catch (error) { next(error); }
});

router.put('/:id/trainer', requirePermission('courses.assign_trainer'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({ trainerNpk: z.string().trim().max(50).optional().default('') }).safeParse(req.body);
  if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih trainer yang valid.' } });
  try {
    // Assignment is an object-level operation.  A Teacher may only change a
    // course that they own or are already assigned to; Admin and other
    // privileged roles retain the wide scope defined by courseAccess().
    if (!(await courseAccess(id.data, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
    }
    const trainerNpk = input.data.trainerNpk || null;
    if (trainerNpk) {
      const trainer = await pool.request().input('npk', sql.VarChar(50), trainerNpk)
        .query(`SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
      if (!trainer.recordset.length) return res.status(400).json({ error: { code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } });
    }
    const result = await pool.request().input('id', sql.BigInt, id.data).input('trainer', sql.VarChar(50), trainerNpk)
      .query(`UPDATE dbo.courses SET assigned_trainer_npk=@trainer,updated_at=SYSUTCDATETIME() WHERE course_id=@id; SELECT @@ROWCOUNT AS affected`);
    if (!result.recordset[0]?.affected) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    res.json({ updated: true });
  } catch (error) { next(error); }
});

router.get('/:id/sessions', requirePermission('courses.view'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const result = await pool.request().input('id', sql.BigInt, id.data)
      .query(`SELECT s.session_id, s.title, s.sort_order, s.status, COUNT(m.material_id) AS material_count
        FROM dbo.course_sessions s LEFT JOIN dbo.course_materials m ON m.session_id=s.session_id
        WHERE s.course_id=@id GROUP BY s.session_id,s.title,s.sort_order,s.status ORDER BY s.sort_order,s.session_id`);
    const page = paginateCollection(req, result.recordset);
    res.json({ sessions: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

router.get('/:id/detail', requirePermission('courses.view'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
    const overview = await loadCourseOverview(id.data, { includeSubmissions: true, user: req.user });
    if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    res.json(overview);
  } catch (error) { next(error); }
});

router.get('/:id/review-overview', requirePermission('materials.review', 'courses.view'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (isReviewSession(req) && Number(req.user.courseId) !== Number(id.data)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Token reviewer tidak berlaku untuk course ini.' } });
    }
    const overview = await loadCourseOverview(id.data, { includeSubmissions: false, user: req.user });
    if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if (req.user.role === 'reviewer' && overview.course.reviewer_npk !== req.user.sub && !isReviewSession(req)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Course ini tidak ditugaskan kepada Anda.' } });
    }
    res.json(overview);
  } catch (error) { next(error); }
});

router.post('/:id/submit-review', requirePermission('courses.create', 'materials.submit'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const check = await pool.request().input('id', sql.BigInt, id.data)
      .query(`SELECT c.course_id,c.course_code,c.title,c.review_status,
        (SELECT COUNT(*) FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id WHERE s.course_id=c.course_id) AS material_count
        FROM dbo.courses c WHERE c.course_id=@id AND c.status='active'`);
    const course = check.recordset[0];
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if (Number(course.material_count || 0) === 0) {
      return res.status(400).json({ error: { code: 'EMPTY_COURSE', message: 'Tambahkan minimal satu konten materi sebelum mengirim course untuk review.' } });
    }
    await pool.request().input('id', sql.BigInt, id.data).input('updater', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET review_status='pending_admin',reviewer_comment=NULL,updated_by=@updater,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
        INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@updater,'course_submitted_review',CONCAT(N'Mengirim course ',@id,N' ke antrean review Admin'));`);
    res.json({ submitted: true, review_status: 'pending_admin' });
  } catch (error) { next(error); }
});

router.post('/:id/send-to-reviewer', requirePermission('materials.send_to_reviewer', 'courses.create'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const body = z.object({
    reviewerEmail: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
    adminComment: z.string().trim().max(1000).optional().default('')
  }).safeParse(req.body);
  if (!id.success || !body.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih reviewer aktif yang valid.' } });

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  try {
    if (!(await courseAccess(id.data, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    }
    const revRes = await pool.request().input('email', sql.NVarChar(254), body.data.reviewerEmail)
      .query(`SELECT TOP 1 employee_npk,fullname,email FROM dbo.employee_accounts WHERE LOWER(LTRIM(RTRIM(email)))=@email AND role='reviewer' AND status='active'`);
    const reviewer = revRes.recordset[0];
    if (!reviewer) return res.status(404).json({ error: { code: 'REVIEWER_NOT_FOUND', message: 'Akun reviewer aktif dengan email tersebut tidak ditemukan.' } });

    const cRes = await pool.request().input('id', sql.BigInt, id.data)
      .query(`SELECT c.course_id,c.course_code,c.title,
        (SELECT COUNT(*) FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id WHERE s.course_id=c.course_id) AS material_count
        FROM dbo.courses c WHERE c.course_id=@id AND c.status='active'`);
    const course = cRes.recordset[0];
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if (Number(course.material_count || 0) === 0) {
      return res.status(400).json({ error: { code: 'EMPTY_COURSE', message: 'Isi minimal satu materi pada course sebelum meminta persetujuan reviewer.' } });
    }

    await pool.request().input('id', sql.BigInt, id.data).input('rev', sql.VarChar(50), reviewer.employee_npk)
      .input('comment', sql.NVarChar(1000), body.data.adminComment || null)
      .input('hash', sql.Char(64), tokenHash).input('expires', sql.DateTime2, expiresAt)
      .input('updater', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET reviewer_npk=@rev,review_status='pending_review',admin_comment=@comment,reviewer_comment=NULL,updated_by=@updater,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
        INSERT INTO dbo.course_review_links(course_id,reviewer_npk,token_hash,expires_at) VALUES(@id,@rev,@hash,@expires);
        INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@updater,'course_sent_to_reviewer',CONCAT(N'Mengirim course ',@id,N' ke reviewer ',@rev));`);

    const reviewUrl = `${env.REVIEW_PORTAL_URL.replace(/\/+$/, '')}/review/course?token=${encodeURIComponent(rawToken)}`;
    let emailSent = false;
    try {
      await sendReviewInvitation({
        to: reviewer.email,
        reviewerName: reviewer.fullname,
        materialTitle: `Course: ${course.title}`,
        courseTitle: course.title,
        reviewUrl,
        expiresAt
      });
      emailSent = true;
    } catch {}

    res.json({
      sent: true,
      review_status: 'pending_review',
      reviewer_npk: reviewer.employee_npk,
      reviewer_name: reviewer.fullname,
      reviewUrl,
      emailSent
    });
  } catch (error) { next(error); }
});

router.post('/:id/review-decision', requirePermission('materials.review'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({
    decision: z.enum(['approved', 'rejected']),
    comment: z.string().trim().max(1000).optional().default('')
  }).safeParse(req.body);
  if (!id.success || !input.success || (input.data.decision === 'rejected' && input.data.comment.length < 3)) {
    return res.status(400).json({ error: { code: 'INVALID_DECISION', message: 'Isi catatan revisi minimal 3 karakter saat menolak course.' } });
  }
  try {
    if (isReviewSession(req) && Number(req.user.courseId) !== Number(id.data)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Token reviewer tidak berlaku untuk course ini.' } });
    }
    const nextStatus = input.data.decision === 'approved' ? 'approved' : 'revision_requested';
    const canWideReview = req.user.role === 'admin' || !isReviewSession(req);
    const result = await pool.request()
      .input('id', sql.BigInt, id.data)
      .input('npk', sql.VarChar(50), req.user.sub)
      .input('wide', sql.Bit, canWideReview ? 1 : 0)
      .input('nextStatus', sql.VarChar(30), nextStatus)
      .input('comment', sql.NVarChar(1000), input.data.comment || null)
      .query(`UPDATE dbo.courses
        SET review_status=@nextStatus,reviewer_comment=@comment,reviewer_npk=COALESCE(reviewer_npk,@npk),reviewed_at=SYSUTCDATETIME(),updated_at=SYSUTCDATETIME()
        WHERE course_id=@id AND (reviewer_npk=@npk OR @wide=1) AND review_status='pending_review';
        SELECT @@ROWCOUNT AS affected;`);
    if (!result.recordset[0]?.affected) {
      return res.status(409).json({ error: { code: 'ALREADY_REVIEWED', message: 'Course sudah diputuskan atau tidak lagi menunggu review.' } });
    }
    res.json({ updated: true, review_status: nextStatus });
  } catch (error) { next(error); }
});

router.post('/:id/request-revision', requirePermission('materials.send_to_reviewer', 'materials.publish'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({ comment: z.string().trim().min(3).max(1000) }).safeParse(req.body);
  if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Isi catatan revisi minimal 3 karakter.' } });
  try {
    await pool.request().input('id', sql.BigInt, id.data).input('comment', sql.NVarChar(1000), input.data.comment).input('by', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET review_status='revision_requested',admin_comment=@comment,updated_by=@by,updated_at=SYSUTCDATETIME() WHERE course_id=@id`);
    res.json({ updated: true, review_status: 'revision_requested' });
  } catch (error) { next(error); }
});

router.post('/:id/publish', requirePermission('materials.publish', 'courses.create'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const cRes = await pool.request().input('id', sql.BigInt, id.data)
      .query(`SELECT course_id,course_code,enrollment_scope,review_status FROM dbo.courses WHERE course_id=@id AND status='active'`);
    const course = cRes.recordset[0];
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    if ((course.review_status || 'draft') !== 'approved') {
      return res.status(400).json({ error: { code: 'REVIEW_REQUIRED', message: 'Course harus disetujui oleh Reviewer terlebih dahulu sebelum dapat dipublikasikan.' } });
    }

    await pool.request().input('id', sql.BigInt, id.data).input('by', sql.VarChar(50), req.user.sub)
      .query(`UPDATE dbo.courses SET review_status='published',published_at=SYSUTCDATETIME(),published_by=@by,updated_by=@by,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
        INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@by,'course_published',CONCAT(N'Mempublikasikan course ',@id));`);

    const synced = await syncStudentNow().catch(() => false);
    const targetRes = await pool.request().input('id', sql.BigInt, id.data)
      .query('SELECT student_npk FROM dbo.course_target_students WHERE course_id=@id');
    const targetNpks = targetRes.recordset.map(r => r.student_npk);
    const enrolledResult = await enrollCourseAudience({
      courseCode: course.course_code,
      scope: course.enrollment_scope || 'all',
      studentNpks: targetNpks
    }).catch(() => ({ enrolled: 0 }));

    res.json({ published: true, review_status: 'published', synced, enrolled: enrolledResult.enrolled });
  } catch (error) { next(error); }
});

router.delete('/:id', allowRoles('admin'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
  try {
    const courseRes = await pool.request().input('id', sql.BigInt, id.data)
      .query('SELECT course_id, course_code, title, thumbnail_path FROM dbo.courses WHERE course_id=@id');
    const course = courseRes.recordset[0];
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

    const filesRes = await pool.request().input('id', sql.BigInt, id.data).query(`
      SELECT m.file_path FROM dbo.course_materials m
      JOIN dbo.course_sessions s ON s.session_id = m.session_id
      WHERE s.course_id = @id AND m.file_path IS NOT NULL
      UNION
      SELECT ms.file_path FROM dbo.material_submissions ms
      JOIN dbo.course_sessions s ON s.session_id = ms.session_id
      WHERE s.course_id = @id AND ms.file_path IS NOT NULL
    `);

    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      await new sql.Request(tx).input('id', sql.BigInt, id.data).query(`
        DELETE FROM dbo.material_review_links
        WHERE submission_id IN (
          SELECT ms.submission_id FROM dbo.material_submissions ms
          JOIN dbo.course_sessions cs ON cs.session_id = ms.session_id
          WHERE cs.course_id = @id
        );
        DELETE ms FROM dbo.material_submissions ms
        JOIN dbo.course_sessions cs ON cs.session_id = ms.session_id
        WHERE cs.course_id = @id;
        DELETE m FROM dbo.course_materials m
        JOIN dbo.course_sessions cs ON cs.session_id = m.session_id
        WHERE cs.course_id = @id;
        DELETE FROM dbo.course_sessions WHERE course_id = @id;
        DELETE FROM dbo.course_target_students WHERE course_id = @id;
        DELETE FROM dbo.course_review_links WHERE course_id = @id;
      `);
      await new sql.Request(tx).input('code', sql.VarChar(30), course.course_code).query(`
        DELETE FROM dbo.forum_session_settings WHERE course_code = @code;
        DELETE FROM dbo.forum_threads WHERE course_code = @code;
      `);
      await new sql.Request(tx).input('id', sql.BigInt, id.data).query('DELETE FROM dbo.courses WHERE course_id = @id');
      await tx.commit();
    } catch (error) {
      await tx.rollback().catch(() => {});
      throw error;
    }

    const thumbPath = resolveStoredThumbnailPath(course.thumbnail_path);
    if (thumbPath) fs.unlink(thumbPath).catch(() => {});
    for (const row of filesRes.recordset || []) {
      const name = path.basename(String(row.file_path || ''));
      if (name) fs.unlink(path.resolve(uploadDirectory, name)).catch(() => {});
    }

    const synced = await deleteStudentCourse(course.course_code).catch(() => false);
    await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .input('desc', sql.NVarChar(500), `Menghapus course "${course.title}" (${course.course_code}).`)
      .query(`INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@npk,'course_deleted',@desc)`)
      .catch(() => {});

    res.json({ deleted: true, synced });
  } catch (error) { next(error); }
});

router.post('/:id/sessions', requirePermission('courses.manage_sessions'), async (req, res, next) => {
  const id = parseCourseRouteId(req.params.id);
  const input = z.object({
    title: z.string().trim().min(2).max(200),
    sessionCategory: z.enum(['pretest', 'modul', 'posttest']).default('modul'),
    sortOrder: z.number().int().min(0).max(10000).default(0)
  }).safeParse(req.body);
  if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data sesi tidak valid.' } });
  try {
    if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
    const result = await pool.request().input('course', sql.BigInt, id.data).input('title', sql.NVarChar(200), input.data.title)
      .input('category', sql.NVarChar(30), input.data.sessionCategory)
      .input('order', sql.Int, input.data.sortOrder)
      .query(`INSERT INTO dbo.course_sessions(course_id,title,session_category,sort_order) OUTPUT INSERTED.session_id,INSERTED.title,INSERTED.session_category,INSERTED.sort_order VALUES(@course,@title,@category,@order)`);
    await syncStudentNow().catch(() => {});
    res.status(201).json({ session: result.recordset[0] });
  } catch (error) { if (error.number === 547) error.status = 404; next(error); }
});

router.put('/sessions/:sessionId', requirePermission('courses.manage_sessions'), async (req, res, next) => {
  const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
  const input = z.object({
    title: z.string().trim().min(2).max(200),
    sessionCategory: z.enum(['pretest', 'modul', 'posttest']).optional(),
    sortOrder: z.coerce.number().int().min(0).max(10000).optional()
  }).safeParse(req.body);
  if (!sessionId.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Judul sesi tidak valid.' } });
  try {
    const ownerRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query('SELECT course_id FROM dbo.course_sessions WHERE session_id=@sid');
    const row = ownerRes.recordset[0];
    if (!row || !(await courseAccess(row.course_id, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
    await pool.request().input('sid', sql.BigInt, sessionId.data).input('title', sql.NVarChar(200), input.data.title)
      .input('category', sql.NVarChar(30), input.data.sessionCategory ?? null)
      .input('order', sql.Int, input.data.sortOrder ?? null)
      .query(`UPDATE dbo.course_sessions SET title=@title, session_category=COALESCE(@category, session_category), sort_order=COALESCE(@order, sort_order) WHERE session_id=@sid`);
    await syncStudentNow().catch(() => {});
    res.json({ updated: true });
  } catch (error) { next(error); }
});

router.delete('/sessions/:sessionId', requirePermission('courses.manage_sessions'), async (req, res, next) => {
  const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
  if (!sessionId.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID sesi tidak valid.' } });
  try {
    const ownerRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query('SELECT course_id FROM dbo.course_sessions WHERE session_id=@sid');
    const row = ownerRes.recordset[0];
    if (!row || !(await courseAccess(row.course_id, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
    const matsRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query('SELECT material_id, file_path FROM dbo.course_materials WHERE session_id=@sid');
    await pool.request().input('sid', sql.BigInt, sessionId.data).query(`
      DELETE FROM dbo.course_materials WHERE session_id=@sid;
      DELETE FROM dbo.course_sessions WHERE session_id=@sid;`);
    for (const m of matsRes.recordset) {
      if (m.file_path) {
        const local = materialFileOnDisk(m.file_path);
        if (local && fsSync.existsSync(local)) fs.unlink(local).catch(() => {});
      }
      await deleteStudentMaterial(m.material_id).catch(() => {});
    }
    await syncStudentNow().catch(() => {});
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

router.post('/sessions/:sessionId/materials', requirePermission('courses.manage_sessions', 'materials.submit'), uploadLimiter, materialUpload.single('file'), async (req, res, next) => {
  const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
  const input = z.object({
    title: z.string().trim().min(2).max(200),
    type: z.enum(materialTypes),
    content: z.string().max(20000).optional().default(''),
    sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
    minReadMinutes: z.coerce.number().int().min(0).max(180).default(1)
  }).safeParse(req.body);
  if (!sessionId.success || !input.success) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } });
  }

  const { title, type, content, minReadMinutes } = input.data;
  const extension = req.file ? path.extname(req.file.filename).toLowerCase() : '';
  if (req.file) {
    try {
      if (!await hasExpectedFileSignature(req.file.path, extension)) {
        cleanUploadedFile(req.file);
        return res.status(415).json({ error: { code: 'INVALID_FILE_CONTENT', message: 'Isi file tidak cocok dengan format yang dipilih.' } });
      }
      if (type === 'image' || typeExtensions.image.has(extension)) {
        const webpConversion = await convertDiskImageToWebP(req.file.path);
        if (webpConversion) {
          req.file.path = webpConversion.filePath;
          req.file.filename = webpConversion.filename;
        }
      }
    } catch (error) {
      cleanUploadedFile(req.file);
      return next(error);
    }
  }

  const contentIsUrl = /^https:\/\//i.test(content);
  if (type === 'text' && content.trim().length < 5) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'INVALID_CONTENT', message: 'Isi teks materi minimal 5 karakter.' } });
  }
  if (type === 'link' && !contentIsUrl) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'INVALID_URL', message: 'Masukkan URL HTTPS yang valid.' } });
  }
  if (type === 'video' && !req.file && !isYouTubeUrl(content)) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'INVALID_VIDEO', message: 'Unggah video atau masukkan link YouTube HTTPS yang valid.' } });
  }
  if (typeExtensions[type] && type !== 'video' && !req.file) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'FILE_REQUIRED', message: `Unggah file yang sesuai untuk konten bertipe ${type}.` } });
  }

  try {
    const sessRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query(`SELECT s.course_id, c.review_status FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id WHERE s.session_id=@sid`);
    const sess = sessRes.recordset[0];
    if (!sess || !(await courseAccess(sess.course_id, req.user))) {
      cleanUploadedFile(req.file);
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi course tidak ditemukan.' } });
    }

    const orderRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query('SELECT ISNULL(MAX(sort_order), 0) + 1 AS next_order FROM dbo.course_materials WHERE session_id=@sid');
    const nextOrder = input.data.sortOrder ?? Number(orderRes.recordset[0]?.next_order || 1);

    const created = await pool.request()
      .input('sid', sql.BigInt, sessionId.data)
      .input('title', sql.NVarChar(200), title)
      .input('type', sql.VarChar(20), type)
      .input('content', sql.NVarChar(sql.MAX), content || null)
      .input('filePath', sql.NVarChar(500), req.file ? req.file.filename : null)
      .input('origName', sql.NVarChar(255), req.file ? req.file.originalname : null)
      .input('minRead', sql.Int, minReadMinutes)
      .input('order', sql.Int, nextOrder)
      .query(`INSERT INTO dbo.course_materials(session_id,title,material_type,content,file_path,original_file_name,min_read_minutes,sort_order)
        OUTPUT INSERTED.material_id,INSERTED.session_id,INSERTED.title,INSERTED.material_type,INSERTED.min_read_minutes,INSERTED.sort_order
        VALUES(@sid,@title,@type,@content,@filePath,@origName,@minRead,@order)`);

    if ((sess.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
    }
    res.status(201).json({ material: created.recordset[0] });
  } catch (error) {
    cleanUploadedFile(req.file);
    next(error);
  }
});

router.put('/sessions/:sessionId/materials/reorder', requirePermission('courses.manage_sessions', 'materials.submit'), async (req, res, next) => {
  const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
  const input = z.object({ materialIds: z.array(z.coerce.number().int().positive()).min(1).max(500) }).safeParse(req.body);
  if (!sessionId.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Daftar urutan materi tidak valid.' } });
  try {
    const sessRes = await pool.request().input('sid', sql.BigInt, sessionId.data)
      .query('SELECT s.course_id, c.review_status FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id WHERE s.session_id=@sid');
    const sess = sessRes.recordset[0];
    if (!sess || !(await courseAccess(sess.course_id, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
    }
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      for (const [idx, matId] of input.data.materialIds.entries()) {
        await new sql.Request(tx).input('mid', sql.BigInt, matId).input('sid', sql.BigInt, sessionId.data).input('ord', sql.Int, idx + 1)
          .query('UPDATE dbo.course_materials SET sort_order=@ord WHERE material_id=@mid AND session_id=@sid');
      }
      await tx.commit();
    } catch (err) {
      if (tx._aborted !== true) await tx.rollback().catch(() => {});
      throw err;
    }
    if ((sess.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
    }
    res.json({ reordered: true });
  } catch (error) { next(error); }
});

router.put('/materials/:materialId', requirePermission('courses.manage_sessions', 'materials.submit'), uploadLimiter, materialUpload.single('file'), async (req, res, next) => {
  const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
  const input = z.object({
    title: z.string().trim().min(2).max(200),
    type: z.enum(materialTypes),
    content: z.string().max(20000).optional().default(''),
    minReadMinutes: z.coerce.number().int().min(0).max(180).default(1)
  }).safeParse(req.body);
  if (!materialId.success || !input.success) {
    cleanUploadedFile(req.file);
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } });
  }
  const { title, type, content, minReadMinutes } = input.data;
  const extension = req.file ? path.extname(req.file.filename).toLowerCase() : '';
  if (req.file) {
    try {
      if (!await hasExpectedFileSignature(req.file.path, extension)) {
        cleanUploadedFile(req.file);
        return res.status(415).json({ error: { code: 'INVALID_FILE_CONTENT', message: 'Isi file tidak cocok dengan format yang dipilih.' } });
      }
      if (type === 'image' || typeExtensions.image.has(extension)) {
        const webpConversion = await convertDiskImageToWebP(req.file.path);
        if (webpConversion) {
          req.file.path = webpConversion.filePath;
          req.file.filename = webpConversion.filename;
        }
      }
    } catch (error) {
      cleanUploadedFile(req.file);
      return next(error);
    }
  }
  try {
    const existingRes = await pool.request().input('mid', sql.BigInt, materialId.data)
      .query(`SELECT m.material_id,m.file_path,m.original_file_name,s.course_id,c.review_status
        FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
        JOIN dbo.courses c ON c.course_id=s.course_id WHERE m.material_id=@mid`);
    const existing = existingRes.recordset[0];
    if (!existing || !(await courseAccess(existing.course_id, req.user))) {
      cleanUploadedFile(req.file);
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
    }
    const nextFilePath = req.file ? req.file.filename : (['text', 'link'].includes(type) ? null : existing.file_path);
    const nextOrigName = req.file ? req.file.originalname : (['text', 'link'].includes(type) ? null : existing.original_file_name);

    await pool.request().input('mid', sql.BigInt, materialId.data).input('title', sql.NVarChar(200), title)
      .input('type', sql.VarChar(20), type).input('content', sql.NVarChar(sql.MAX), content || null)
      .input('filePath', sql.NVarChar(500), nextFilePath).input('origName', sql.NVarChar(255), nextOrigName)
      .input('minRead', sql.Int, minReadMinutes)
      .query(`UPDATE dbo.course_materials SET title=@title,material_type=@type,content=@content,file_path=@filePath,original_file_name=@origName,min_read_minutes=@minRead WHERE material_id=@mid`);

    if (req.file && existing.file_path && existing.file_path !== nextFilePath) {
      const oldPath = materialFileOnDisk(existing.file_path);
      if (oldPath && fsSync.existsSync(oldPath)) fs.unlink(oldPath).catch(() => {});
    }
    if ((existing.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
    }
    res.json({ updated: true });
  } catch (error) {
    cleanUploadedFile(req.file);
    next(error);
  }
});

router.delete('/materials/:materialId', requirePermission('courses.manage_sessions', 'materials.submit'), async (req, res, next) => {
  const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
  if (!materialId.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
  try {
    const existingRes = await pool.request().input('mid', sql.BigInt, materialId.data)
      .query(`SELECT m.material_id,m.file_path,s.course_id,c.review_status
        FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
        JOIN dbo.courses c ON c.course_id=s.course_id WHERE m.material_id=@mid`);
    const existing = existingRes.recordset[0];
    if (!existing || !(await courseAccess(existing.course_id, req.user))) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
    }
    await pool.request().input('mid', sql.BigInt, materialId.data).query(`
      UPDATE dbo.material_submissions SET published_material_id=NULL WHERE published_material_id=@mid;
      DELETE FROM dbo.course_materials WHERE material_id=@mid;`);
    if (existing.file_path) {
      const oldPath = materialFileOnDisk(existing.file_path);
      if (oldPath && fsSync.existsSync(oldPath)) fs.unlink(oldPath).catch(() => {});
    }
    await deleteStudentMaterial(materialId.data).catch(() => {});
    if ((existing.review_status || 'published') === 'published') {
      await syncStudentNow().catch(() => {});
    }
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

module.exports = router;
module.exports.resolveStoredThumbnailPath = resolveStoredThumbnailPath;
