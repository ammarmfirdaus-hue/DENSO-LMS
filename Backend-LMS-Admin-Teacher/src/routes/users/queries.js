const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission } = require('../../middleware/auth');
const { paginateCollection } = require('../../middleware/pagination');
const { listStudentAccounts, getStudentManagementPool } = require('../../services/student-auth');

async function fetchStudentDetailPayload(mPool, npkValue) {
  if (!mPool) return null;
  const [stuRows] = await mPool.execute(
    `SELECT student_id, npk AS employee_npk, fullname, email, 'student' AS role, status, department,
            position_name AS position, phone_number, birth_date, birth_place, plant, avatar_path, created_at, updated_at
     FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1`,
    [npkValue]
  );
  if (!stuRows.length) return null;
  const stu = stuRows[0];
  const [[enrollRows], [actRows], certRes] = await Promise.all([
    mPool.execute(
      `SELECT c.course_code, c.title, c.category, e.progress, e.enrollment_status, e.score, e.quiz_score, e.completed_at, e.updated_at
       FROM course_enrollments e JOIN courses c ON c.course_id = e.course_id
       WHERE e.student_id = ? ORDER BY e.updated_at DESC, c.title ASC`,
      [stu.student_id]
    ),
    mPool.execute(
      `SELECT activity_id, activity_type, description, created_at FROM activity_logs WHERE student_id = ? ORDER BY created_at DESC LIMIT 8`,
      [stu.student_id]
    ),
    pool
      .request()
      .input('npk', sql.VarChar(50), npkValue)
      .query(`SELECT COUNT(*) AS total FROM dbo.student_certificates WHERE student_npk = @npk`),
  ]);
  const totalCourses = enrollRows.length;
  const completedCourses = enrollRows.filter((r) => r.enrollment_status === 'completed').length;
  const avgProgress = totalCourses
    ? Math.round(enrollRows.reduce((sum, r) => sum + Number(r.progress || 0), 0) / totalCourses)
    : 0;
  const scored = enrollRows.filter((r) => r.score !== null && r.score !== undefined);
  const avgScore = scored.length
    ? Number((scored.reduce((sum, r) => sum + Number(r.score), 0) / scored.length).toFixed(1))
    : null;
  return {
    user: {
      ...stu,
      profileComplete: Boolean(stu.fullname && stu.email && stu.department && stu.position && stu.phone_number),
    },
    stats: {
      totalCourses,
      completedCourses,
      avgProgress,
      avgScore,
      certificatesCount: Number(certRes.recordset[0]?.total || 0),
    },
    courses: enrollRows,
    activities: actRows,
  };
}

// Registers user listing and multi-database user detail routes.
function registerUserQueryRoutes(router) {
  router.get('/', requirePermission('users.view'), async (req, res, next) => {
    try {
      const [students, empResult] = await Promise.all([
        listStudentAccounts(),
        pool.request().query(`
          SELECT ea.employee_npk, ea.fullname, ea.email, ea.role, ea.status, ea.department, ea.position,
            ea.phone_number, ea.birth_date, ea.birth_place, ea.plant, ea.avatar_path, ea.created_at,
            ISNULL(rv.total_reviews, 0) AS total_reviews,
            ISNULL(rv.active_reviews, 0) AS active_reviews
          FROM dbo.employee_accounts ea
          LEFT JOIN (
            SELECT reviewer_npk,
              COUNT(*) AS total_reviews,
              SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) AS active_reviews
            FROM dbo.material_submissions
            WHERE reviewer_npk IS NOT NULL
            GROUP BY reviewer_npk
          ) rv ON rv.reviewer_npk = ea.employee_npk
        `),
      ]);
      const employees = empResult.recordset || [];
      const decorated = [...employees, ...students].map((item) => ({
        item,
        ts: item.created_at ? new Date(item.created_at).getTime() : 0,
        npk: String(item.employee_npk || ''),
      }));
      decorated.sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        return b.npk.localeCompare(a.npk, undefined, { numeric: true });
      });
      const combined = decorated.map((entry) => entry.item);
      const page = paginateCollection(req, combined);
      res.json({ users: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:npk/detail', requirePermission('users.view'), async (req, res, next) => {
    const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
    if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
    try {
      const studentDetail = await fetchStudentDetailPayload(getStudentManagementPool(), npk.data);
      if (studentDetail) return res.json(studentDetail);

      if (req.user.role === 'teacher') {
        return res
          .status(403)
          .json({ error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat melihat detail akun Student.' } });
      }
      const empRes = await pool.request().input('npk', sql.VarChar(50), npk.data).query(`
        SELECT ea.employee_npk, ea.fullname, ea.email, ea.role, ea.status, ea.department,
               ea.position, ea.phone_number, ea.birth_date, ea.birth_place, ea.plant, ea.avatar_path, ea.created_at, ea.updated_at
        FROM dbo.employee_accounts ea WHERE ea.employee_npk = @npk
      `);
      const emp = empRes.recordset[0];
      if (!emp)
        return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });

      const coursesRes =
        emp.role === 'reviewer'
          ? await pool
              .request()
              .input('npk', sql.VarChar(50), npk.data)
              .query(
                `SELECT TOP 12 course_code, title, category, review_status, reviewed_at, updated_at FROM dbo.courses WHERE reviewer_npk = @npk ORDER BY updated_at DESC`
              )
          : await pool
              .request()
              .input('npk', sql.VarChar(50), npk.data)
              .query(
                `SELECT TOP 12 course_code, title, category, review_status, status, updated_at FROM dbo.courses WHERE assigned_trainer_npk = @npk OR created_by = @npk ORDER BY updated_at DESC`
              );
      const courses = coursesRes.recordset;
      const actRes = await pool
        .request()
        .input('npk', sql.VarChar(50), npk.data)
        .query(
          `SELECT TOP 8 activity_id, activity_type, description, created_at FROM dbo.activity_logs WHERE employee_npk = @npk ORDER BY created_at DESC`
        );

      return res.json({
        user: {
          ...emp,
          profileComplete: Boolean(emp.fullname && emp.email && emp.department && emp.position && emp.phone_number),
        },
        stats: {
          totalCourses: courses.length,
          publishedCourses: courses.filter((c) => (c.review_status || 'draft') === 'published').length,
          pendingCourses: courses.filter((c) => c.review_status === 'pending_review').length,
          activitiesCount: actRes.recordset.length,
        },
        courses,
        activities: actRes.recordset,
      });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerUserQueryRoutes };
