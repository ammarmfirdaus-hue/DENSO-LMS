const { sql, pool } = require('../config/database');
const { getStudentManagementPool } = require('./student-auth');

// Loads MSSQL courses keyed by uppercase course_code for cross-DB mapping and teacher scoping.
async function loadMssqlCoursesByCode() {
  const res = await pool.request().query(`
    SELECT course_id, course_code, title, category, created_by, assigned_trainer_npk
    FROM dbo.courses
  `);
  const map = new Map();
  for (const row of res.recordset || []) {
    const code = String(row.course_code || '')
      .trim()
      .toUpperCase();
    if (code) map.set(code, row);
  }
  return map;
}

// Verifies whether a student has completed a specific course (by course_code) or at least one course at 100%.
async function checkStudentCompletionEligibility(studentId, courseCode = null) {
  const studentPool = getStudentManagementPool();
  if (courseCode) {
    const [rows] = await studentPool.execute(
      `SELECT e.enrollment_id, c.course_code, c.title, e.progress, e.enrollment_status, e.completed_at
       FROM course_enrollments e
       JOIN courses c ON c.course_id = e.course_id
       WHERE e.student_id = ?
         AND UPPER(c.course_code) = UPPER(?)
         AND (e.enrollment_status = 'completed' OR COALESCE(e.progress, 0) >= 100)
       LIMIT 1`,
      [Number(studentId), String(courseCode).trim()]
    );
    return rows.length > 0;
  }
  const [rows] = await studentPool.execute(
    `SELECT e.enrollment_id
     FROM course_enrollments e
     WHERE e.student_id = ?
       AND (e.enrollment_status = 'completed' OR COALESCE(e.progress, 0) >= 100)
     LIMIT 1`,
    [Number(studentId)]
  );
  return rows.length > 0;
}

async function fetchCertificatesByStudent(isTeacher, actorNpk) {
  const certReq = pool.request();
  let certWhere = '';
  if (isTeacher) {
    certReq.input('teacher_npk', sql.VarChar(50), String(actorNpk || ''));
    certWhere = `WHERE (sc.issued_by_npk = @teacher_npk OR c.created_by = @teacher_npk OR c.assigned_trainer_npk = @teacher_npk)`;
  }
  const certRes = await certReq.query(`
    SELECT
      sc.certificate_id, sc.student_id, sc.student_npk, sc.student_name,
      sc.course_id, sc.course_title, c.course_code,
      sc.title, sc.award_type, sc.certificate_no, sc.description,
      sc.original_filename, sc.mime_type, sc.file_size,
      sc.issued_by_npk, sc.issued_by_name, sc.issued_at
    FROM dbo.student_certificates sc
    LEFT JOIN dbo.courses c ON c.course_id = sc.course_id
    ${certWhere}
    ORDER BY sc.issued_at DESC, sc.certificate_id DESC
  `);
  const certsByStudent = new Map();
  for (const cert of certRes.recordset || []) {
    const sid = Number(cert.student_id);
    if (!certsByStudent.has(sid)) certsByStudent.set(sid, []);
    certsByStudent.get(sid).push(cert);
  }
  return certsByStudent;
}

function appendCompletedCourseToStudent(entry, row, codeKey, mssqlCourse) {
  if (entry._seenCourses.has(codeKey)) return;
  entry._seenCourses.add(codeKey);
  const courseCerts = entry.issued_certificates.filter(
    (cert) =>
      String(cert.course_code || '')
        .trim()
        .toUpperCase() === codeKey ||
      (mssqlCourse && Number(cert.course_id) === Number(mssqlCourse.course_id))
  );
  const completedAt = row.completed_at || row.updated_at || null;
  entry.completed_courses.push({
    course_id: mssqlCourse ? Number(mssqlCourse.course_id) : null,
    mysql_course_id: Number(row.mysql_course_id),
    course_code: row.course_code,
    title: mssqlCourse?.title || row.course_title,
    category: row.category || 'Wajib',
    progress: Number(row.progress ?? 100),
    score: row.score != null ? Number(row.score) : null,
    quiz_score: row.quiz_score != null ? Number(row.quiz_score) : null,
    completed_at: completedAt,
    certificate_count: courseCerts.length,
    has_certificate: courseCerts.length > 0,
  });
  if (!completedAt) return;
  const ts = new Date(completedAt).getTime();
  const prevTs = entry.latest_completed_at ? new Date(entry.latest_completed_at).getTime() : 0;
  if (!Number.isNaN(ts) && ts > prevTs) {
    entry.latest_completed_at = completedAt;
  }
}

function finalizeEligibleStudents(studentMap, search, statusFilter) {
  let items = Array.from(studentMap.values()).map((entry) => {
    const { _seenCourses, ...clean } = entry;
    clean.completed_courses.sort(
      (a, b) => new Date(b.completed_at || 0).getTime() - new Date(a.completed_at || 0).getTime()
    );
    clean.completed_courses_count = clean.completed_courses.length;
    clean.pending_courses_count = clean.completed_courses.filter((c) => !c.has_certificate).length;
    clean.has_any_certificate = clean.certificates_count > 0;
    return clean;
  });

  const q = String(search || '')
    .trim()
    .toLowerCase();
  if (q) {
    items = items.filter((s) => {
      const courseSearch = s.completed_courses.map((c) => `${c.title} ${c.course_code}`).join(' ');
      return `${s.fullname} ${s.employee_npk} ${s.department || ''} ${s.position_name || ''} ${courseSearch}`
        .toLowerCase()
        .includes(q);
    });
  }

  if (statusFilter === 'awarded') {
    items = items.filter((s) => s.certificates_count > 0);
  } else if (statusFilter === 'pending') {
    items = items.filter((s) => s.pending_courses_count > 0);
  }

  items.sort((a, b) => {
    const ta = a.latest_completed_at ? new Date(a.latest_completed_at).getTime() : 0;
    const tb = b.latest_completed_at ? new Date(b.latest_completed_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return a.fullname.localeCompare(b.fullname, 'id');
  });
  return items;
}

// Builds a deduplicated, sorted list of students who completed >= 1 course at 100%, enriched with issued certificates.
async function buildEligibleStudentsList({ role, actorNpk, search = '', statusFilter = 'all' }) {
  const isTeacher = String(role || '').toLowerCase() === 'teacher';
  const studentPool = getStudentManagementPool();

  const [completedRows] = await studentPool.query(`
    SELECT
      COALESCE(s.student_id, 0) AS student_id,
      COALESCE(s.npk, e.student_npk) AS employee_npk,
      COALESCE(s.fullname, e.student_name, e.student_npk) AS fullname,
      s.email, s.department, s.position_name, s.avatar_path,
      COALESCE(s.status, 'deleted') AS account_status,
      c.course_id AS mysql_course_id, c.course_code, c.title AS course_title, c.category,
      e.progress, e.score, e.quiz_score, e.enrollment_status, e.completed_at, e.updated_at
    FROM course_enrollments e
    LEFT JOIN student_accounts s ON s.student_id = e.student_id
    JOIN courses c ON c.course_id = e.course_id
    WHERE (s.student_id IS NULL OR s.account_type = 'student')
      AND (e.enrollment_status = 'completed' OR COALESCE(e.progress, 0) >= 100)
    ORDER BY COALESCE(e.completed_at, e.updated_at) DESC, fullname ASC
  `);

  const mssqlCoursesByCode = await loadMssqlCoursesByCode();
  const certsByStudent = await fetchCertificatesByStudent(isTeacher, actorNpk);

  const studentMap = new Map();
  for (const row of completedRows || []) {
    const codeKey = String(row.course_code || '')
      .trim()
      .toUpperCase();
    const mssqlCourse = mssqlCoursesByCode.get(codeKey) || null;
    if (
      isTeacher &&
      (!mssqlCourse ||
        (String(mssqlCourse.created_by || '') !== String(actorNpk || '') &&
          String(mssqlCourse.assigned_trainer_npk || '') !== String(actorNpk || '')))
    ) {
      continue;
    }

    const sid = Number(row.student_id);
    if (!studentMap.has(sid)) {
      const issued = certsByStudent.get(sid) || [];
      studentMap.set(sid, {
        student_id: sid,
        employee_npk: String(row.employee_npk || ''),
        fullname: String(row.fullname || ''),
        email: row.email || null,
        department: row.department || null,
        position_name: row.position_name || null,
        avatar_path: row.avatar_path || null,
        account_status: row.account_status || 'active',
        completed_courses: [],
        issued_certificates: issued,
        certificates_count: issued.length,
        latest_completed_at: null,
        _seenCourses: new Set(),
      });
    }
    appendCompletedCourseToStudent(studentMap.get(sid), row, codeKey, mssqlCourse);
  }

  return finalizeEligibleStudents(studentMap, search, statusFilter);
}

module.exports = {
  loadMssqlCoursesByCode,
  checkStudentCompletionEligibility,
  buildEligibleStudentsList,
};
