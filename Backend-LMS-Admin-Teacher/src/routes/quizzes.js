const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { authenticate, requirePermission } = require('../middleware/auth');
const { getQuizStore } = require('../services/quiz-store');
const { paginateCollection } = require('../middleware/pagination');
const { courseCoverUpload } = require('../middleware/forum-upload');
const { uploadLimiter } = require('../middleware/rate-limit');
const { parseImageBuffer } = require('../services/forum-image');
const { convertImageBufferToWebP } = require('../services/image-converter');

const router = express.Router();
const quizImageDir = path.resolve(__dirname, '../../uploads/quizzes');
const QUIZ_IMAGE_PREFIX = '/quizzes/images/';
const QUIZ_IMAGE_FILENAME_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;

function resolveQuizImagePath(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(QUIZ_IMAGE_PREFIX)) return null;
  const filename = publicPath.slice(QUIZ_IMAGE_PREFIX.length);
  if (!QUIZ_IMAGE_FILENAME_REGEX.test(filename)) return null;
  const resolved = path.resolve(quizImageDir, filename);
  return resolved.startsWith(`${quizImageDir}${path.sep}`) ? resolved : null;
}

// Public cross-origin serving for Post Test question images
router.get('/images/:filename', async (req, res, next) => {
  const filename = z.string().regex(QUIZ_IMAGE_FILENAME_REGEX).safeParse(req.params.filename);
  if (!filename.success) return res.sendStatus(404);
  try {
    const filePath = resolveQuizImagePath(`${QUIZ_IMAGE_PREFIX}${filename.data}`);
    if (!filePath) return res.sendStatus(404);
    await fs.access(filePath);
    res.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff'
    });
    res.type(path.extname(filePath));
    res.sendFile(filePath, error => { if (error && !res.headersSent) next(error); });
  } catch (error) {
    if (error.code === 'ENOENT') return res.sendStatus(404);
    next(error);
  }
});

router.use(authenticate);

const courseCodeSchema = z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9._-]+$/);
const questionSchema = z.object({
  questionType: z.enum(['pg', 'essay', 'file_upload']).default('pg'),
  text: z.string().trim().min(2).max(2000),
  imagePath: z.string().trim().max(500).nullable().optional().default(null),
  options: z.array(z.string().trim().max(500)).max(6).default([]),
  correctOption: z.number().int().min(0).max(5).default(0),
  answerKey: z.string().trim().max(4000).nullable().optional().default(null),
  points: z.coerce.number().min(0).max(100).optional().default(10)
}).strict().superRefine((question, ctx) => {
  if (question.questionType === 'pg') {
    const cleanOpts = (question.options || []).map(o => o.trim()).filter(Boolean);
    if (cleanOpts.length < 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Pilihan ganda minimal memiliki 2 opsi jawaban.' });
    }
    if (question.correctOption >= question.options.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Pilih jawaban benar dari opsi yang tersedia.' });
    }
  }
  if (question.imagePath && resolveQuizImagePath(question.imagePath) === null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Path gambar soal tidak valid.' });
  }
});
const quizSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).default(''),
  passingScore: z.coerce.number().min(0).max(100).default(75),
  maxTabViolations: z.coerce
    .number({ invalid_type_error: 'Batas peringatan pelanggaran harus berupa angka.' })
    .int('Batas peringatan pelanggaran harus berupa bilangan bulat.')
    .min(0, 'Batas peringatan pelanggaran minimal 0.')
    .max(20, 'Batas peringatan pelanggaran maksimal 20.')
    .default(3),
  status: z.enum(['draft', 'published']).default('draft'),
  sessionId: z.coerce.number().int().min(0).optional().default(0),
  questions: z.array(questionSchema).min(1).max(100)
}).strict().superRefine((quiz, ctx) => {
  const totalPoints = Number((quiz.questions || []).reduce((sum, q) => sum + Number(q.points ?? 0), 0).toFixed(2));
  if (Math.abs(totalPoints - 100) > 0.01) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Total skor seluruh soal harus tepat 100 (saat ini: ${totalPoints}). Sesuaikan bobot masing-masing soal atau gunakan tombol Bagi Rata 100.`
    });
  }
});

const { isAllowedOrigin } = require('../middleware/trusted-origin');

function trustedWriteOrigin(req, res, next) {
  if (!isAllowedOrigin(req, [env.FRONTEND_ORIGIN])) return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan pengelolaan quiz ditolak.' } });
  next();
}

async function accessibleCourse(courseCode, user) {
  const result = await pool.request()
    .input('code', sql.VarChar(30), courseCode)
    .input('npk', sql.VarChar(50), user.sub)
    .input('isAdmin', sql.Bit, user.role !== 'teacher')
    .query(`SELECT course_id,course_code,title,description,category,enrollment_scope,review_status
      FROM dbo.courses
      WHERE course_code=@code AND status='active'
        AND (@isAdmin=1 OR created_by=@npk OR assigned_trainer_npk=@npk)`);
  return result.recordset[0] || null;
}

router.post('/images', requirePermission('quizzes.manage', 'courses.create', 'courses.manage_sessions'), uploadLimiter, courseCoverUpload.single('image'), async (req, res, next) => {
  let savedPath = null;
  try {
    if (!req.file) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih file gambar soal terlebih dahulu.' } });
    const parsed = parseImageBuffer(req.file.mimetype, req.file.buffer);
    if (!parsed) return res.status(415).json({ error: { code: 'INVALID_IMAGE', message: 'Format gambar harus JPG, PNG, GIF, atau WebP.' } });
    const webp = await convertImageBufferToWebP(req.file.buffer, { quality: 85, maxEdge: 1600 });
    const filename = `${crypto.randomUUID()}${webp.extension}`;
    const publicPath = `${QUIZ_IMAGE_PREFIX}${filename}`;
    savedPath = path.join(quizImageDir, filename);
    await fs.mkdir(quizImageDir, { recursive: true });
    await fs.writeFile(savedPath, webp.buffer, { flag: 'wx', mode: 0o640 });
    res.status(201).json({ image_path: publicPath, imagePath: publicPath });
  } catch (error) {
    if (savedPath) await fs.unlink(savedPath).catch(() => {});
    next(error);
  }
});

router.get('/', requirePermission('quizzes.view'), async (req, res, next) => {
  try {
    const result = await pool.request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .query(`SELECT course_code,title FROM dbo.courses
        WHERE status='active' AND (@isAdmin=1 OR created_by=@npk OR assigned_trainer_npk=@npk)
        ORDER BY created_at DESC, course_id DESC`);
    const courses = result.recordset;
    if (!courses.length) return res.json({ courses: [] });
    const codes = courses.map(course => course.course_code);
    const placeholders = codes.map(() => '?').join(',');
    const [quizzes] = await getQuizStore().execute(`SELECT c.course_code,q.quiz_id,q.title AS quiz_title,
        q.description,q.passing_score,q.max_tab_violations,q.status,q.updated_at,
        COUNT(DISTINCT question.question_id) AS question_count,
        COUNT(DISTINCT attempt.attempt_id) AS attempt_count
      FROM courses c LEFT JOIN course_quizzes q ON q.course_id=c.course_id AND (q.quiz_type='post_test' OR q.session_id=0)
      LEFT JOIN course_quiz_questions question ON question.quiz_id=q.quiz_id
      LEFT JOIN course_quiz_attempts attempt ON attempt.quiz_id=q.quiz_id
      WHERE c.course_code IN (${placeholders})
      GROUP BY c.course_code,q.quiz_id,q.title,q.description,q.passing_score,q.max_tab_violations,q.status,q.updated_at`, codes);
    const quizByCode = new Map(quizzes.map(quiz => [quiz.course_code, {
      quiz_id: quiz.quiz_id || null,
      title: quiz.quiz_title || '',
      description: quiz.description || '',
      passing_score: quiz.passing_score === null ? 75 : Number(quiz.passing_score),
      max_tab_violations: quiz.max_tab_violations === null || quiz.max_tab_violations === undefined ? 3 : Number(quiz.max_tab_violations),
      status: quiz.status || 'missing',
      updated_at: quiz.updated_at || null,
      question_count: Number(quiz.question_count || 0),
      attempt_count: Number(quiz.attempt_count || 0)
    }]));
    const mapped = courses.map(course => ({ ...course, quiz: quizByCode.get(course.course_code) || null }));
    const page = paginateCollection(req, mapped);
    res.json({ courses: page.data, pagination: page.pagination });
  } catch (error) { next(error); }
});

router.get('/:courseCode', requirePermission('quizzes.view'), async (req, res, next) => {
  const parsedCode = courseCodeSchema.safeParse(req.params.courseCode);
  if (!parsedCode.success) return res.status(400).json({ error: { code: 'INVALID_COURSE', message: 'Kode course tidak valid.' } });
  const rawSessionId = Number(req.query.sessionId || 0);
  const sessionId = Number.isInteger(rawSessionId) && rawSessionId > 0 ? rawSessionId : 0;
  const quizType = sessionId > 0 ? 'module_quiz' : 'post_test';
  try {
    const course = await accessibleCourse(parsedCode.data, req.user);
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    const [quizRows] = await getQuizStore().execute(`SELECT q.quiz_id,q.session_id,q.quiz_type,q.title,q.description,q.passing_score,q.max_tab_violations,q.status,q.updated_at
      FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id
      WHERE c.course_code=? AND q.quiz_type=? AND q.session_id=? LIMIT 1`, [course.course_code, quizType, sessionId]);
    if (!quizRows.length) return res.json({ course, quiz: null });
    const quiz = quizRows[0];
    const [questions] = await getQuizStore().execute(`SELECT question_id,question_type,question_text AS text,image_path,options,correct_option,answer_key,points,sort_order
      FROM course_quiz_questions WHERE quiz_id=? ORDER BY sort_order,question_id`, [quiz.quiz_id]);
    res.json({ course, quiz: { ...quiz, max_tab_violations: Number(quiz.max_tab_violations ?? 3), questions: questions.map(question => ({
      ...question,
      question_type: question.question_type || 'pg',
      image_path: question.image_path || null,
      options: typeof question.options === 'string' ? JSON.parse(question.options) : (question.options || []),
      correct_option: Number(question.correct_option ?? 0),
      answer_key: question.answer_key || null,
      points: Number(question.points ?? 10)
    })) } });
  } catch (error) { next(error); }
});

async function saveQuiz(req, res, next) {
  const parsedCode = courseCodeSchema.safeParse(req.params.courseCode);
  const parsedQuiz = quizSchema.safeParse(req.body);
  if (!parsedCode.success || !parsedQuiz.success) {
    const firstIssue = !parsedQuiz.success ? parsedQuiz.error.issues?.[0]?.message : null;
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: firstIssue || 'Periksa judul, status, dan detail setiap soal yang ditambahkan.' } });
  }
  const rawSessionId = Number(req.query.sessionId || parsedQuiz.data.sessionId || 0);
  const sessionId = Number.isInteger(rawSessionId) && rawSessionId > 0 ? rawSessionId : 0;
  const quizType = sessionId > 0 ? 'module_quiz' : 'post_test';
  try {
    const course = await accessibleCourse(parsedCode.data, req.user);
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    if ((course.review_status || 'draft') === 'published') {
      return res.status(409).json({
        error: {
          code: 'COURSE_PUBLISHED_LOCKED',
          message: 'Course sedang dipublikasikan dan aktif di portal Student. Tarik course dari publikasi terlebih dahulu sebelum mengubah Post Test / Quiz.'
        }
      });
    }
    if (['pending_review', 'pending_admin'].includes(course.review_status || 'draft')) {
      return res.status(409).json({
        error: {
          code: 'COURSE_IN_REVIEW_LOCKED',
          message: 'Course sedang menunggu pemeriksaan Reviewer. Penyuntingan Post Test / Quiz dikunci sementara sampai Reviewer selesai memberikan keputusan.'
        }
      });
    }
    const store = getQuizStore();
    let [courseRows] = await store.execute('SELECT course_id FROM courses WHERE course_code=? LIMIT 1', [course.course_code]);
    if (!courseRows.length) {
      const isPublished = (course.review_status || 'draft') === 'published';
      await store.execute(
        `INSERT INTO courses(course_code,title,description,category,enrollment_scope,status)
         VALUES(?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),category=VALUES(category),enrollment_scope=VALUES(enrollment_scope)`,
        [course.course_code, course.title, course.description || '', ['Wajib', 'Pilihan'].includes(course.category) ? course.category : 'Wajib', course.enrollment_scope === 'specific' ? 'specific' : 'all', isPublished ? 'active' : 'inactive']
      );
      [courseRows] = await store.execute('SELECT course_id FROM courses WHERE course_code=? LIMIT 1', [course.course_code]);
    }

    const connection = await store.getConnection();
    try {
      await connection.beginTransaction();
      const [existingRows] = await connection.execute(
        'SELECT quiz_id FROM course_quizzes WHERE course_id=? AND quiz_type=? AND session_id=? FOR UPDATE',
        [courseRows[0].course_id, quizType, sessionId]
      );
      if (req.method === 'POST' && existingRows.length) {
        await connection.rollback();
        return res.status(409).json({ error: { code: 'QUIZ_EXISTS', message: 'Quiz ini sudah ada. Gunakan aksi edit.' } });
      }
      if (req.method === 'PUT' && !existingRows.length) {
        await connection.rollback();
        return res.status(404).json({ error: { code: 'QUIZ_NOT_FOUND', message: 'Quiz belum dibuat.' } });
      }
      let quizId;
      if (existingRows.length) {
        quizId = existingRows[0].quiz_id;
        await connection.execute(`UPDATE course_quizzes SET title=?,description=?,passing_score=?,max_tab_violations=?,status=?,updated_by=? WHERE quiz_id=?`,
          [parsedQuiz.data.title, parsedQuiz.data.description || null, parsedQuiz.data.passingScore, parsedQuiz.data.maxTabViolations, parsedQuiz.data.status, req.user.sub, quizId]);
        await connection.execute('DELETE FROM course_quiz_questions WHERE quiz_id=?', [quizId]);
      } else {
        const [created] = await connection.execute(`INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,max_tab_violations,status,created_by,updated_by)
          VALUES(?,?,?,?,?,?,?,?,?,?)`, [courseRows[0].course_id, sessionId, quizType, parsedQuiz.data.title, parsedQuiz.data.description || null,
          parsedQuiz.data.passingScore, parsedQuiz.data.maxTabViolations, parsedQuiz.data.status, req.user.sub, req.user.sub]);
        quizId = created.insertId;
      }
      await connection.execute(
        'UPDATE course_quizzes SET max_tab_violations=?,updated_by=? WHERE course_id=?',
        [parsedQuiz.data.maxTabViolations, req.user.sub, courseRows[0].course_id]
      );
      for (const [index, question] of parsedQuiz.data.questions.entries()) {
        const qType = question.questionType || 'pg';
        const qOptions = qType === 'pg' ? question.options : [];
        const qCorrect = qType === 'pg' ? question.correctOption : 0;
        const qPoints = Number(question.points ?? 10);
        await connection.execute(
          `INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,image_path,options,correct_option,answer_key,points,sort_order)
           VALUES(?,?,?,?,?,?,?,?,?)`,
          [quizId, qType, question.text, question.imagePath || null, JSON.stringify(qOptions), qCorrect, question.answerKey || null, qPoints, index + 1]
        );
      }
      await connection.commit();
      let reviewReset = false;
      if (req.user.role === 'teacher' && course?.course_id) {
        const resetRes = await pool.request()
          .input('id', sql.BigInt, course.course_id)
          .input('by', sql.VarChar(50), req.user.sub)
          .query(`UPDATE dbo.courses
            SET review_status='draft', reviewed_at=NULL, reviewer_comment=NULL, updated_by=@by, updated_at=SYSUTCDATETIME()
            WHERE course_id=@id AND review_status IN ('approved', 'pending_review', 'pending_admin');
            SELECT @@ROWCOUNT AS affected;`);
        reviewReset = Number(resetRes.recordset?.[0]?.affected || 0) > 0;
      }
      res.status(existingRows.length ? 200 : 201).json({ saved: true, quizId, quizType, sessionId, status: parsedQuiz.data.status, reviewReset });
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally { connection.release(); }
  } catch (error) { next(error); }
}

router.post('/:courseCode', requirePermission('quizzes.manage'), trustedWriteOrigin, saveQuiz);
router.put('/:courseCode', requirePermission('quizzes.manage'), trustedWriteOrigin, saveQuiz);

router.delete('/:courseCode', requirePermission('quizzes.manage'), trustedWriteOrigin, async (req, res, next) => {
  const parsedCode = courseCodeSchema.safeParse(req.params.courseCode);
  if (!parsedCode.success) return res.status(400).json({ error: { code: 'INVALID_COURSE', message: 'Kode course tidak valid.' } });
  try {
    const course = await accessibleCourse(parsedCode.data, req.user);
    if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    if ((course.review_status || 'draft') === 'published') {
      return res.status(409).json({
        error: {
          code: 'COURSE_PUBLISHED_LOCKED',
          message: 'Course sedang dipublikasikan dan aktif di portal Student. Tarik course dari publikasi terlebih dahulu sebelum menghapus Quiz.'
        }
      });
    }
    if (['pending_review', 'pending_admin'].includes(course.review_status || 'draft')) {
      return res.status(409).json({
        error: {
          code: 'COURSE_IN_REVIEW_LOCKED',
          message: 'Course sedang menunggu pemeriksaan Reviewer. Penghapusan Quiz dikunci sementara sampai Reviewer selesai memberikan keputusan.'
        }
      });
    }
    const store = getQuizStore();
    const [rows] = await store.execute(`SELECT q.quiz_id,COUNT(a.attempt_id) AS attempt_count
      FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id
      LEFT JOIN course_quiz_attempts a ON a.quiz_id=q.quiz_id
      WHERE c.course_code=? GROUP BY q.quiz_id`, [course.course_code]);
    if (!rows.length) return res.status(404).json({ error: { code: 'QUIZ_NOT_FOUND', message: 'Quiz tidak ditemukan.' } });
    if (Number(rows[0].attempt_count) > 0) {
      await store.execute('UPDATE course_quizzes SET status=\'inactive\',updated_by=? WHERE quiz_id=?', [req.user.sub, rows[0].quiz_id]);
      return res.json({ deleted: false, archived: true, message: 'Quiz dinonaktifkan. Nilai dan riwayat student tetap tersimpan.' });
    }
    await store.execute('DELETE FROM course_quizzes WHERE quiz_id=?', [rows[0].quiz_id]);
    let reviewReset = false;
    if (req.user.role === 'teacher' && course?.course_id) {
      const resetRes = await pool.request()
        .input('id', sql.BigInt, course.course_id)
        .input('by', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses
          SET review_status='draft', reviewed_at=NULL, reviewer_comment=NULL, updated_by=@by, updated_at=SYSUTCDATETIME()
          WHERE course_id=@id AND review_status IN ('approved', 'pending_review', 'pending_admin');
          SELECT @@ROWCOUNT AS affected;`);
      reviewReset = Number(resetRes.recordset?.[0]?.affected || 0) > 0;
    }
    res.json({ deleted: true, archived: false, reviewReset });
  } catch (error) { next(error); }
});

module.exports = router;
