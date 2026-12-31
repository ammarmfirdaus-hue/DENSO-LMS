const { sql, pool } = require('../../config/database');
const { requirePermission } = require('../../middleware/auth');
const { paginateCollection } = require('../../middleware/pagination');
const { encodePublicId } = require('../../utils/public-route-id');
const { getStudentManagementPool } = require('../../services/student-auth');
const { DEFAULT_LEARNER_STATS, loadCourseLearnerStatsMap } = require('../../services/learner-stats');
const { parseCourseRouteId, courseAccess } = require('./helpers');
const { loadCourseOverview } = require('./overview');

// Registers authenticated read/query routes for courses.
function registerQueryRoutes(router) {
  router.get('/next-code', requirePermission('courses.create'), async (_req, res, next) => {
    try {
      const result = await pool.request().query(`SELECT course_code FROM dbo.courses`);
      const existing = new Set();
      let maxSeq = 0;
      for (const row of result.recordset) {
        const code = String(row.course_code || '')
          .trim()
          .toUpperCase();
        if (!code) continue;
        existing.add(code);
        const match = /-(\d+)$/.exec(code);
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
    } catch (error) {
      next(error);
    }
  });

  router.get('/reviewer/queue', requirePermission('materials.review'), async (req, res, next) => {
    try {
      const canWideReview = req.user.role === 'admin';
      const result = await pool
        .request()
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('wide', sql.Bit, canWideReview ? 1 : 0)
        .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.target_division,c.enrollment_scope,
          c.review_status,c.reviewer_npk,c.reviewer_comment,c.admin_comment,c.reviewed_at,c.published_at,c.updated_at,
          COALESCE(creator.fullname, c.created_by_name, c.created_by) AS created_by_name,COALESCE(trainer.fullname, c.assigned_trainer_name, c.assigned_trainer_npk) AS assigned_trainer_name,
          (SELECT COUNT(*) FROM dbo.course_sessions s WHERE s.course_id=c.course_id AND s.status='active') AS session_count,
          (SELECT COUNT(*) FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id WHERE s.course_id=c.course_id AND s.status='active') AS material_count
          FROM dbo.courses c
          LEFT JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
          LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
          WHERE c.status='active'
            AND (
              c.review_status IN ('pending_review','approved','revision_requested','published')
              OR (c.review_status = 'draft' AND (c.reviewed_at IS NOT NULL OR EXISTS (SELECT 1 FROM dbo.course_review_links l WHERE l.course_id = c.course_id AND l.reviewer_npk = @npk)))
            )
            AND (
              @wide=1
              OR c.reviewer_npk=@npk
              OR EXISTS (SELECT 1 FROM dbo.course_review_links l WHERE l.course_id = c.course_id AND l.reviewer_npk = @npk)
            )
          ORDER BY CASE c.review_status WHEN 'pending_review' THEN 0 ELSE 1 END, COALESCE(c.reviewed_at, c.published_at, c.updated_at) DESC, c.course_id DESC`);
      const courses = result.recordset.map((c) => ({
        ...c,
        id: c.course_id,
        public_id: encodePublicId('course', c.course_id),
      }));
      res.json({ courses });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', requirePermission('courses.view'), async (req, res, next) => {
    try {
      const result = await pool
        .request()
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
        .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.target_division,c.target_department_id,c.enrollment_scope,
          c.validity_days,c.recertify_course_id,
          (SELECT cp.prerequisite_course_id FROM dbo.course_prerequisites cp WHERE cp.course_id=c.course_id ORDER BY cp.prerequisite_course_id FOR JSON PATH) AS prerequisite_course_rows,
          c.review_status,c.reviewer_npk,COALESCE(rev.fullname, c.reviewer_name, c.reviewer_npk) AS reviewer_name,c.reviewer_comment,c.admin_comment,
          c.reviewed_at,c.published_at,c.thumbnail_path,c.status,c.assigned_trainer_npk,COALESCE(trainer.fullname, c.assigned_trainer_name, c.assigned_trainer_npk) AS assigned_trainer_name,
          ISNULL(sc.session_count, 0) AS session_count,
          ISNULL(mc.material_count, 0) AS material_count,
          ISNULL(tc.target_student_count, 0) AS target_student_count
          FROM dbo.courses c
          LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk=c.reviewer_npk
          LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
          LEFT JOIN (SELECT course_id, COUNT(*) AS session_count FROM dbo.course_sessions GROUP BY course_id) sc ON sc.course_id=c.course_id
          LEFT JOIN (SELECT s.course_id, COUNT(*) AS material_count FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id GROUP BY s.course_id) mc ON mc.course_id=c.course_id
          LEFT JOIN (SELECT course_id, COUNT(*) AS target_student_count FROM dbo.course_target_students GROUP BY course_id) tc ON tc.course_id=c.course_id
          WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)
          ORDER BY c.created_at DESC, c.course_id DESC`);
      const learnerStatsByCode = await loadCourseLearnerStatsMap(
        result.recordset.map((c) => c.course_code),
        'courses list'
      );

      const page = paginateCollection(
        req,
        result.recordset.map((course) => {
          const st = learnerStatsByCode.get(String(course.course_code)) || DEFAULT_LEARNER_STATS;
          let prereqIds = [];
          if (course.prerequisite_course_rows) {
            try {
              const parsed = JSON.parse(course.prerequisite_course_rows);
              if (Array.isArray(parsed))
                prereqIds = parsed.map((p) => Number(p.prerequisite_course_id)).filter((n) => n > 0);
            } catch {
              prereqIds = [];
            }
          }
          const cleanCourse = { ...course };
          delete cleanCourse.prerequisite_course_rows;
          return {
            ...cleanCourse,
            prerequisite_course_ids: prereqIds,
            ...st,
            public_id: encodePublicId('course', course.course_id),
          };
        })
      );
      res.json({ courses: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id/sessions', requirePermission('courses.view'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan.' } });
      const result = await pool.request().input('id', sql.BigInt, id.data)
        .query(`SELECT s.session_id, s.title, s.sort_order, s.status, COUNT(m.material_id) AS material_count
          FROM dbo.course_sessions s LEFT JOIN dbo.course_materials m ON m.session_id=s.session_id
          WHERE s.course_id=@id GROUP BY s.session_id,s.title,s.sort_order,s.status ORDER BY s.sort_order,s.session_id`);
      const page = paginateCollection(req, result.recordset);
      res.json({ sessions: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id/detail', requirePermission('courses.view'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
      const overview = await loadCourseOverview(id.data, { includeSubmissions: true, user: req.user });
      if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan.' } });
      res.json(overview);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id/participants', requirePermission('courses.view'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user))) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
      }
      const courseRes = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .query(`SELECT course_id, course_code, title FROM dbo.courses WHERE course_id=@id`);
      const courseRow = courseRes.recordset[0];
      if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan.' } });

      const studentPool = getStudentManagementPool();
      const [rows] = await studentPool.execute(
        `SELECT
            s.student_id,
            s.npk,
            s.fullname,
            s.email,
            s.department,
            s.position_name,
            s.phone_number,
            e.enrollment_status,
            COALESCE(e.progress, 0) AS progress,
            e.quiz_score,
            e.opened_at,
            e.created_at AS enrolled_at,
            e.completed_at,
            e.graded_at,
            (SELECT COUNT(*)
               FROM course_materials cm
               JOIN course_sessions cs ON cs.session_id = cm.session_id
              WHERE cs.course_id = c.course_id AND cs.status = 'active' AND cm.is_active = 1) AS total_materials,
            (SELECT COUNT(*)
               FROM material_progress mp
               JOIN course_materials cm ON cm.material_id = mp.material_id AND cm.is_active = 1
               JOIN course_sessions cs ON cs.session_id = cm.session_id AND cs.status = 'active'
              WHERE cs.course_id = c.course_id AND mp.student_id = e.student_id AND mp.progress_status = 'completed') AS completed_materials,
            (SELECT COUNT(*)
               FROM material_progress mp
               JOIN course_materials cm ON cm.material_id = mp.material_id AND cm.is_active = 1
               JOIN course_sessions cs ON cs.session_id = cm.session_id AND cs.status = 'active'
              WHERE cs.course_id = c.course_id AND mp.student_id = e.student_id AND mp.progress_status = 'in_progress') AS reading_materials,
            (SELECT MAX(COALESCE(mp.completed_at, mp.last_active_at, mp.opened_at, mp.updated_at))
               FROM material_progress mp
               JOIN course_materials cm ON cm.material_id = mp.material_id AND cm.is_active = 1
               JOIN course_sessions cs ON cs.session_id = cm.session_id AND cs.status = 'active'
              WHERE cs.course_id = c.course_id AND mp.student_id = e.student_id) AS latest_material_activity_at,
            (SELECT COUNT(*)
               FROM course_quizzes q
              WHERE q.course_id = c.course_id AND q.status <> 'inactive'
                AND EXISTS (SELECT 1 FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id)) AS total_quizzes,
            (SELECT COUNT(*)
               FROM course_quiz_attempts qa
               JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
              WHERE q.course_id = c.course_id AND qa.student_id = e.student_id) AS attempted_quizzes,
            (SELECT COUNT(*)
               FROM course_quiz_attempts qa
               JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
              WHERE q.course_id = c.course_id AND qa.student_id = e.student_id AND COALESCE(qa.score_released, 0) = 1) AS released_quizzes,
            (SELECT MAX(qa.submitted_at)
               FROM course_quiz_attempts qa
               JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
              WHERE q.course_id = c.course_id AND qa.student_id = e.student_id) AS latest_quiz_submitted_at,
            (SELECT ROUND(AVG(qa.score), 2)
               FROM course_quiz_attempts qa
               JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
              WHERE q.course_id = c.course_id AND qa.student_id = e.student_id AND COALESCE(qa.score_released, 0) = 1) AS avg_released_score
         FROM course_enrollments e
         JOIN courses c ON c.course_id = e.course_id
         JOIN student_accounts s ON s.student_id = e.student_id AND s.status = 'active'
         WHERE c.course_code = ? AND e.enrollment_status IN ('active', 'completed')`,
        [courseRow.course_code]
      );

      const participants = rows.map((r) => {
        const progress = Number(r.progress || 0);
        const totalMaterials = Number(r.total_materials || 0);
        const completedMaterials = Number(r.completed_materials || 0);
        const readingMaterials = Number(r.reading_materials || 0);
        const totalQuizzes = Number(r.total_quizzes || 0);
        const attemptedQuizzes = Number(r.attempted_quizzes || 0);
        const releasedQuizzes = Number(r.released_quizzes || 0);

        let learningStatus = 'not_started';
        if (r.enrollment_status === 'completed') {
          learningStatus = 'completed';
        } else if (
          progress > 0 ||
          completedMaterials > 0 ||
          readingMaterials > 0 ||
          attemptedQuizzes > 0 ||
          r.opened_at
        ) {
          learningStatus = 'in_progress';
        }

        const candidateDates = [
          r.latest_quiz_submitted_at,
          r.latest_material_activity_at,
          r.completed_at,
          r.opened_at,
          r.enrolled_at,
        ]
          .filter(Boolean)
          .map((d) => new Date(d).getTime())
          .filter((t) => Number.isFinite(t));
        const latestActivityAt = candidateDates.length ? new Date(Math.max(...candidateDates)).toISOString() : null;

        return {
          student_id: Number(r.student_id),
          npk: r.npk,
          fullname: r.fullname,
          email: r.email || null,
          department: r.department || null,
          position_name: r.position_name || null,
          phone_number: r.phone_number || null,
          enrollment_status: r.enrollment_status,
          learning_status: learningStatus,
          progress: r.enrollment_status === 'completed' ? 100 : progress,
          total_materials: totalMaterials,
          completed_materials: completedMaterials,
          total_quizzes: totalQuizzes,
          attempted_quizzes: attemptedQuizzes,
          released_quizzes: releasedQuizzes,
          avg_released_score:
            r.avg_released_score !== null && r.avg_released_score !== undefined ? Number(r.avg_released_score) : null,
          quiz_score: r.quiz_score !== null && r.quiz_score !== undefined ? Number(r.quiz_score) : null,
          opened_at: r.opened_at || null,
          enrolled_at: r.enrolled_at || null,
          completed_at: r.completed_at || null,
          latest_activity_at: latestActivityAt,
        };
      });

      const statusOrder = { in_progress: 0, completed: 1, not_started: 2 };
      participants.sort((a, b) => {
        const ordDiff = (statusOrder[a.learning_status] ?? 9) - (statusOrder[b.learning_status] ?? 9);
        if (ordDiff !== 0) return ordDiff;
        const ta = a.latest_activity_at ? new Date(a.latest_activity_at).getTime() : 0;
        const tb = b.latest_activity_at ? new Date(b.latest_activity_at).getTime() : 0;
        return tb - ta;
      });

      const summary = {
        total: participants.length,
        in_progress: participants.filter((p) => p.learning_status === 'in_progress').length,
        completed: participants.filter((p) => p.learning_status === 'completed').length,
        not_started: participants.filter((p) => p.learning_status === 'not_started').length,
      };

      res.json({
        course_code: courseRow.course_code,
        course_title: courseRow.title,
        summary,
        participants,
      });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerQueryRoutes };
