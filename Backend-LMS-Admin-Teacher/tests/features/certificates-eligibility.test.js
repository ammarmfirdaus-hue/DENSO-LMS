const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const { pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');

// Verifies certificates-eligibility builds grouped eligible students.
test('certificates-eligibility builds grouped eligible students', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  try {
    delete require.cache[require.resolve('../../src/services/certificates-eligibility')];
  } catch {}

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('FROM dbo.courses')) {
        return {
          recordset: [
            {
              course_id: 10,
              course_code: 'DX-K3-001',
              title: 'Safety LOTO',
              category: 'Wajib',
              created_by: '100001',
              assigned_trainer_npk: '300001',
            },
            {
              course_id: 11,
              course_code: 'DX-6SIG-009',
              title: 'Six Sigma',
              category: 'Pilihan',
              created_by: '100001',
              assigned_trainer_npk: '300002',
            },
          ],
        };
      }
      if (s.includes('FROM dbo.student_certificates')) {
        return {
          recordset: [
            {
              certificate_id: 50,
              student_id: 1,
              course_id: 10,
              course_code: 'DX-K3-001',
              title: 'Sertifikat LOTO',
              award_type: 'certificate',
              issued_by_npk: '100001',
            },
          ],
        };
      }
      return { recordset: [] };
    },
  });

  studentAuth.getStudentManagementPool = () => ({
    async execute(_q, params = []) {
      if (params.length === 2 && String(params[1]) === 'DX-NONE') return [[]];
      return [[{ enrollment_id: 1, course_code: 'DX-K3-001' }]];
    },
    async query() {
      return [
        [
          {
            student_id: 1,
            employee_npk: '400001',
            fullname: 'Dina Rahmawati',
            email: 'd@denso.co.id',
            department: 'Produksi',
            position_name: 'Operator',
            account_status: 'active',
            mysql_course_id: 1,
            course_id: 10,
            course_code: 'DX-K3-001',
            course_title: 'Safety LOTO',
            category: 'Wajib',
            progress: 100,
            score: 92,
            quiz_score: 90,
            completed_at: '2026-12-20T10:00:00Z',
          },
          {
            student_id: 2,
            employee_npk: '400002',
            fullname: 'Budi Santoso',
            email: 'b@denso.co.id',
            department: 'Engineering',
            position_name: 'Staff',
            account_status: 'active',
            mysql_course_id: 2,
            course_id: 11,
            course_code: 'DX-6SIG-009',
            course_title: 'Six Sigma',
            category: 'Pilihan',
            progress: 100,
            score: 85,
            quiz_score: 85,
            completed_at: '2026-12-21T10:00:00Z',
          },
        ],
      ];
    },
  });

  try {
    const elig = require('../../src/services/certificates-eligibility');
    assert.equal(await elig.checkStudentCompletionEligibility(1, 'DX-K3-001'), true);
    assert.equal(await elig.checkStudentCompletionEligibility(1, 'DX-NONE'), false);
    assert.equal(await elig.checkStudentCompletionEligibility(1), true);

    const all = await elig.buildEligibleStudentsList({ role: 'admin', actorNpk: '100001' });
    assert.equal(all.length, 2);

    const awarded = await elig.buildEligibleStudentsList({
      role: 'admin',
      actorNpk: '100001',
      search: 'dina',
      statusFilter: 'awarded',
    });
    assert.equal(awarded.length, 1);

    const pending = await elig.buildEligibleStudentsList({
      role: 'admin',
      actorNpk: '100001',
      statusFilter: 'pending',
    });
    assert.equal(pending.length, 1);

    const teacherScoped = await elig.buildEligibleStudentsList({ role: 'teacher', actorNpk: '300001' });
    assert.equal(teacherScoped.length, 1);
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});

// Verifies course-enrollments handles recommendations and edge cases.
test('course-enrollments handles recommendations and edge cases', async () => {
  const origStuPool = studentAuth.getStudentManagementPool;
  try {
    delete require.cache[require.resolve('../../src/services/course-enrollments')];
  } catch {}

  let mode = 'create';
  let enrollmentsRow = [];
  const reqStatus = 'pending';

  const mockConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(q) {
      const s = String(q);
      if (s.includes('FROM student_accounts WHERE npk')) return [[{ student_id: 1 }]];
      if (s.includes('FROM courses WHERE course_code')) return [[{ course_id: 10 }]];
      if (s.includes('pending_key')) return [mode === 'pending' ? [{ request_id: 5 }] : []];
      if (s.includes('INSERT INTO course_enrollment_requests')) return [{ insertId: 88 }];
      if (s.includes('FROM course_enrollment_requests WHERE request_id')) {
        if (mode === 'missing_req') return [[]];
        return [[{ request_id: 88, student_id: 1, course_id: 10, status: reqStatus }]];
      }
      if (s.includes('JOIN courses c ON c.course_id'))
        return [[{ student_npk: '400001', student_name: 'Dina', course_code: 'DX-K3-001', course_title: 'LOTO' }]];
      if (s.includes('FROM student_accounts WHERE student_id')) return [[{ student_id: 1 }]];
      if (s.includes('FROM courses WHERE course_id')) return [[{ course_id: 10 }]];
      if (s.includes('FROM course_enrollments')) return [enrollmentsRow];
      return [{ affectedRows: 1 }];
    },
  };

  let courseCategory = 'Wajib';
  studentAuth.getStudentManagementPool = () => ({
    async getConnection() {
      return mockConn;
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('SELECT npk,fullname FROM student_accounts')) return [[{ npk: '400001', fullname: 'Dina' }]];
      if (s.includes('FROM course_enrollment_requests r'))
        return [[{ request_id: 88, student_npk: '400001', status: 'pending' }]];
      if (s.includes('SELECT course_id, category FROM courses')) return [[{ course_id: 10, category: courseCategory }]];
      if (s.includes('SELECT student_id FROM student_accounts')) return [[{ student_id: 1 }]];
      return [{ affectedRows: 2 }];
    },
  });

  try {
    const ce = require('../../src/services/course-enrollments');
    assert.equal((await ce.listActiveStudents('Dina', 10)).length, 1);
    assert.equal((await ce.listActiveStudents('', 10)).length, 1);

    const recId = await ce.createTeacherRecommendation({
      studentNpk: '400001',
      courseCode: 'DX-K3-001',
      teacherNpk: '300001',
      note: 'Disarankan',
    });
    assert.equal(recId, 88);

    mode = 'pending';
    await assert.rejects(
      () => ce.createTeacherRecommendation({ studentNpk: '400001', courseCode: 'DX-K3-001', teacherNpk: '300001' }),
      { code: 'REQUEST_PENDING' }
    );

    mode = 'create';
    enrollmentsRow = [{ enrollment_status: 'active' }];
    await assert.rejects(
      () => ce.createTeacherRecommendation({ studentNpk: '400001', courseCode: 'DX-K3-001', teacherNpk: '300001' }),
      { code: 'ALREADY_ENROLLED' }
    );

    assert.equal(
      (await ce.listEnrollmentRequests({ isAdmin: false, teacherNpk: '300001', status: 'pending' })).length,
      1
    );

    enrollmentsRow = [{ enrollment_status: 'dropped' }];
    const approved = await ce.decideEnrollmentRequest({
      requestId: 88,
      action: 'approved',
      adminNpk: '100001',
      note: 'OK',
    });
    assert.equal(approved.studentNpk, '400001');

    enrollmentsRow = [];
    await ce.decideEnrollmentRequest({ requestId: 88, action: 'rejected', adminNpk: '100001' });

    courseCategory = 'Pilihan';
    assert.deepEqual(await ce.enrollCourseAudience({ courseCode: 'DX-OPT-012', scope: 'all' }), { enrolled: 0 });
    courseCategory = 'Wajib';
    assert.deepEqual(await ce.enrollCourseAudience({ courseCode: 'DX-K3-001', scope: 'all' }), { enrolled: 2 });
    assert.deepEqual(
      await ce.enrollCourseAudience({ courseCode: 'DX-K3-001', scope: 'specific', studentNpks: ['400001', '400002'] }),
      { enrolled: 2 }
    );
    assert.deepEqual(await ce.enrollStudentInAllScopeCourses('400001'), { enrolled: 2 });
  } finally {
    studentAuth.getStudentManagementPool = origStuPool;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});
