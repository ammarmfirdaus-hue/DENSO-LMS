// Handles SCORM package upload, launch, CMI runtime persistence, and xAPI queries.
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const env = require('../config/env');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rate-limit');
const { extractScormZipPackage, resolveScormAssetPath } = require('../services/scorm-service');
const { buildAllowedFrameAncestors } = require('./material-workflow/helpers');

const router = express.Router();

const scormZipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MATERIAL_MAX_UPLOAD_BYTES, files: 1 },
});

router.get('/packages', authenticate, async (req, res, next) => {
  try {
    const courseId = Number.parseInt(String(req.query.courseId || '0'), 10);
    const request = pool.request();
    let where = '';
    if (Number.isInteger(courseId) && courseId > 0) {
      request.input('courseId', sql.Int, courseId);
      where = 'WHERE course_id = @courseId';
    }
    const result = await request.query(`
      SELECT package_id, course_id, title, scorm_version, launch_url, created_by, created_at
      FROM dbo.scorm_packages ${where}
      ORDER BY created_at DESC
    `);
    res.json({ packages: result.recordset || [] });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/packages',
  authenticate,
  requirePermission('materials.submit', 'courses.create'),
  uploadLimiter,
  scormZipUpload.single('package'),
  async (req, res, next) => {
    try {
      const courseId = Number.parseInt(String(req.body?.courseId || '0'), 10);
      if (!Number.isInteger(courseId) || courseId < 1) {
        return res.status(400).json({ error: { code: 'INVALID_COURSE', message: 'courseId wajib valid.' } });
      }
      if (!req.file?.buffer) {
        return res.status(400).json({ error: { code: 'ZIP_REQUIRED', message: 'Unggah file .zip paket SCORM.' } });
      }
      const extracted = await extractScormZipPackage(req.file.buffer, String(req.body?.title || '').trim());
      const inserted = await pool
        .request()
        .input('courseId', sql.Int, courseId)
        .input('title', sql.NVarChar(200), extracted.title.slice(0, 200))
        .input('ver', sql.VarChar(20), extracted.scormVersion)
        .input('launch', sql.NVarChar(500), extracted.launchHref)
        .input('xml', sql.NVarChar(sql.MAX), extracted.manifestXml || null)
        .input('dir', sql.NVarChar(500), extracted.storageDir)
        .input('by', sql.VarChar(50), String(req.user?.sub || '')).query(`
        INSERT INTO dbo.scorm_packages(course_id, title, scorm_version, launch_url, manifest_xml, storage_dir, created_by)
        OUTPUT INSERTED.package_id, INSERTED.course_id, INSERTED.title, INSERTED.scorm_version, INSERTED.launch_url, INSERTED.created_at
        VALUES(@courseId, @title, @ver, @launch, @xml, @dir, @by)
      `);
      const pkg = inserted.recordset[0];
      return res.status(201).json({
        package: {
          ...pkg,
          contentUrl: `/api/v1/scorm/content/${pkg.package_id}/${extracted.launchHref}`,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/content/:packageId/*assetPath', authenticate, async (req, res, next) => {
  try {
    const packageId = Number.parseInt(String(req.params.packageId || '0'), 10);
    if (!Number.isInteger(packageId) || packageId < 1) return res.sendStatus(404);
    const pkgRes = await pool
      .request()
      .input('id', sql.BigInt, packageId)
      .query('SELECT TOP 1 storage_dir, launch_url FROM dbo.scorm_packages WHERE package_id=@id');
    const pkg = pkgRes.recordset[0];
    if (!pkg) return res.sendStatus(404);
    const rel = Array.isArray(req.params.assetPath)
      ? req.params.assetPath.join('/')
      : String(req.params.assetPath || pkg.launch_url || 'index.html');
    const resolved = resolveScormAssetPath(pkg.storage_dir, rel);
    if (!resolved || !fs.existsSync(resolved)) return res.sendStatus(404);
    res.removeHeader('X-Frame-Options');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; ${buildAllowedFrameAncestors()}`
    );
    return res.sendFile(resolved);
  } catch (err) {
    next(err);
  }
});

router.get('/runtime/:packageId', authenticate, async (req, res, next) => {
  try {
    const packageId = Number.parseInt(String(req.params.packageId || '0'), 10);
    if (!Number.isInteger(packageId) || packageId < 1)
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID paket SCORM tidak valid.' } });
    const rowRes = await pool
      .request()
      .input('pkg', sql.BigInt, packageId)
      .input('npk', sql.VarChar(50), String(req.user.sub))
      .query(
        'SELECT TOP 1 attempt_id, lesson_status, score_raw, score_max, total_time, cmi_data, updated_at FROM dbo.scorm_attempts WHERE package_id=@pkg AND student_npk=@npk'
      );
    const row = rowRes.recordset[0];
    let cmi = {};
    try {
      cmi = row?.cmi_data ? JSON.parse(row.cmi_data) : {};
    } catch {
      cmi = {};
    }
    res.json({
      attempt: row
        ? { ...row, cmi }
        : { lesson_status: 'not attempted', score_raw: null, score_max: null, total_time: '00:00:00', cmi: {} },
    });
  } catch (err) {
    next(err);
  }
});

const scormCommitSchema = z.object({
  lessonStatus: z.string().max(30).optional().default('incomplete'),
  scoreRaw: z.coerce.number().min(0).max(1000).nullable().optional().default(null),
  scoreMax: z.coerce.number().min(1).max(1000).nullable().optional().default(100),
  totalTime: z.string().max(40).optional().default('00:00:00'),
  cmi: z.record(z.string(), z.unknown()).optional().default({}),
});

router.post('/runtime/:packageId', authenticate, async (req, res, next) => {
  try {
    const packageId = Number.parseInt(String(req.params.packageId || '0'), 10);
    const parsed = scormCommitSchema.safeParse(req.body || {});
    if (!Number.isInteger(packageId) || packageId < 1 || !parsed.success) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Payload runtime SCORM tidak valid.' } });
    }
    const { lessonStatus, scoreRaw, scoreMax, totalTime, cmi } = parsed.data;
    const cmiJson = JSON.stringify(cmi).slice(0, 65000);
    await pool
      .request()
      .input('pkg', sql.BigInt, packageId)
      .input('npk', sql.VarChar(50), String(req.user.sub))
      .input('status', sql.VarChar(30), lessonStatus)
      .input('raw', sql.Float, scoreRaw)
      .input('max', sql.Float, scoreMax)
      .input('time', sql.VarChar(40), totalTime)
      .input('cmi', sql.NVarChar(sql.MAX), cmiJson).query(`
        MERGE dbo.scorm_attempts AS target
        USING (SELECT @pkg AS package_id, @npk AS student_npk) AS src
        ON target.package_id = src.package_id AND target.student_npk = src.student_npk
        WHEN MATCHED THEN
          UPDATE SET lesson_status=@status, score_raw=@raw, score_max=@max, total_time=@time, cmi_data=@cmi, updated_at=SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (package_id, student_npk, lesson_status, score_raw, score_max, total_time, cmi_data)
          VALUES (@pkg, @npk, @status, @raw, @max, @time, @cmi);
      `);
    res.json({ ok: true, lessonStatus, scoreRaw });
  } catch (err) {
    next(err);
  }
});

const xapiSchema = z.object({
  verbId: z.string().min(3).max(300),
  objectId: z.string().min(1).max(500),
  courseId: z.coerce.number().int().positive().nullable().optional().default(null),
  result: z.record(z.string(), z.unknown()).nullable().optional().default(null),
  context: z.record(z.string(), z.unknown()).nullable().optional().default(null),
});

router.post('/xapi/statements', authenticate, async (req, res, next) => {
  const parsed = xapiSchema.safeParse(req.body || {});
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_XAPI', message: 'Statement xAPI tidak valid.' } });
  try {
    const id = crypto.randomUUID();
    await pool
      .request()
      .input('id', sql.VarChar(36), id)
      .input('npk', sql.VarChar(50), String(req.user.sub))
      .input('verb', sql.NVarChar(300), parsed.data.verbId)
      .input('obj', sql.NVarChar(500), parsed.data.objectId)
      .input('cid', sql.Int, parsed.data.courseId)
      .input('res', sql.NVarChar(sql.MAX), parsed.data.result ? JSON.stringify(parsed.data.result) : null)
      .input('ctx', sql.NVarChar(sql.MAX), parsed.data.context ? JSON.stringify(parsed.data.context) : null)
      .query(`INSERT INTO dbo.xapi_statements(statement_id, actor_npk, verb_id, object_id, course_id, result_json, context_json)
              VALUES(@id, @npk, @verb, @obj, @cid, @res, @ctx)`);
    res.status(201).json({ statementId: id });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/xapi/statements',
  authenticate,
  requirePermission('dashboard.view', 'grades.view'),
  async (req, res, next) => {
    try {
      const courseId = Number.parseInt(String(req.query.courseId || '0'), 10);
      const request = pool.request();
      const where = Number.isInteger(courseId) && courseId > 0 ? 'WHERE course_id=@cid' : '';
      if (where) request.input('cid', sql.Int, courseId);
      const rows = await request.query(
        `SELECT TOP 100 statement_id, actor_npk, verb_id, object_id, course_id, result_json, recorded_at FROM dbo.xapi_statements ${where} ORDER BY recorded_at DESC`
      );
      res.json({ statements: rows.recordset || [] });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
