'use strict';

const { listUserActivityDirectory, getUserActivityDetail } = require('../../src/services/user-activity');

function createMockMssqlPool(handler) {
  return {
    request() {
      const inputs = {};
      const req = {
        input(name, _type, value) {
          inputs[name] = value;
          return req;
        },
        async query(sqlText) {
          return handler(sqlText, inputs);
        },
      };
      return req;
    },
  };
}

function createMockMysqlPool(handler) {
  return {
    async query(sqlText, params = []) {
      return handler(sqlText, params);
    },
    async execute(sqlText, params = []) {
      return handler(sqlText, params);
    },
  };
}

describe('user-activity service', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('listUserActivityDirectory aggregates cross-DB telemetry, filters, sorts, and scopes by role', async () => {
    const now = new Date().toISOString();
    const oldDate = '2025-01-10T08:00:00.000Z';

    const mssqlPool = createMockMssqlPool((sqlText) => {
      if (sqlText.includes('FROM dbo.employee_accounts')) {
        return {
          recordset: [
            {
              employee_npk: '100001',
              fullname: 'Admin Satu',
              email: 'admin@denso.local',
              role: 'admin',
              status: 'active',
              department: 'IT',
              position: 'Manager',
              plant: 'Plant 1',
              avatar_path: '/img/a.png',
              created_at: oldDate,
              updated_at: now,
            },
            {
              employee_npk: '200001',
              fullname: 'Budi Teacher',
              email: 'budi@denso.local',
              role: 'teacher',
              status: 'active',
              department: 'Quality',
              position: 'Instructor',
              plant: 'Plant 2',
              avatar_path: null,
              created_at: oldDate,
              updated_at: oldDate,
            },
            {
              employee_npk: '300001',
              fullname: 'Citra Reviewer',
              email: 'citra@denso.local',
              role: 'reviewer',
              status: 'inactive',
              department: 'Production',
              position: 'Supervisor',
              plant: 'Plant 1',
              avatar_path: null,
              created_at: oldDate,
              updated_at: oldDate,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.activity_logs')) {
        return { recordset: [{ employee_npk: '100001', cnt: 5, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.courses')) {
        return { recordset: [{ npk: '200001', course_cnt: 3, last_at: now }] };
      }
      if (sqlText.includes('submitted_by AS npk')) {
        return { recordset: [{ npk: '200001', cnt: 4, last_at: now }] };
      }
      if (sqlText.includes('reviewer_npk AS npk')) {
        return { recordset: [{ npk: '300001', cnt: 2, last_at: oldDate }] };
      }
      if (sqlText.includes('FROM dbo.forum_threads')) {
        return { recordset: [{ npk: '400001', cnt: 3, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.lms_admin_jobs')) {
        return { recordset: [{ npk: '100001', cnt: 1, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.auth_refresh_sessions')) {
        return { recordset: [{ npk: '100001', cnt: 2, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.lms_notifications')) {
        return { recordset: [{ npk: '100001', cnt: 1, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.student_certificates')) {
        return { recordset: [{ npk: '400001', cnt: 1, last_at: now }] };
      }
      if (sqlText.includes('FROM dbo.support_chat_messages')) {
        return { recordset: [{ npk: '400001', cnt: 2, last_at: now }] };
      }
      return { recordset: [] };
    });

    const mPool = createMockMysqlPool((sqlText) => {
      if (sqlText.includes('FROM student_accounts')) {
        return [
          [
            {
              student_id: 11,
              npk: '400001',
              fullname: 'Dina Student',
              email: 'dina@denso.local',
              status: 'active',
              department: 'Quality',
              position_name: 'Operator',
              plant: 'Plant 1',
              avatar_path: null,
              created_at: oldDate,
              updated_at: oldDate,
            },
            {
              student_id: 12,
              npk: '400002',
              fullname: 'Eka Student',
              email: 'eka@denso.local',
              status: 'active',
              department: 'IT',
              position_name: 'Staff',
              plant: 'Plant 2',
              avatar_path: null,
              created_at: oldDate,
              updated_at: oldDate,
            },
          ],
        ];
      }
      if (sqlText.includes('FROM activity_logs')) {
        return [[{ npk: '400001', cnt: 2, last_at: now }]];
      }
      if (sqlText.includes('FROM course_enrollments')) {
        return [[{ npk: '400001', total_courses: 3, completed_courses: 1, avg_progress: 67.4, last_at: now }]];
      }
      if (sqlText.includes('FROM material_progress')) {
        return [[{ npk: '400001', total_opened: 5, completed_materials: 2, total_reading_seconds: 185, last_at: now }]];
      }
      if (sqlText.includes('FROM course_quiz_attempts')) {
        return [[{ npk: '400001', attempts: 2, avg_score: 88.55, attempt_violations: 1, last_at: now }]];
      }
      if (sqlText.includes('FROM course_quiz_attempt_sessions')) {
        return [[{ npk: '400001', quiz_sessions: 2, session_violations: 3, last_at: now }]];
      }
      return [[]];
    });

    const deps = { pool: mssqlPool, getStudentManagementPool: () => mPool };

    // Admin sees everyone sorted by violations_desc.
    const adminRes = await listUserActivityDirectory(
      { role: 'admin', sub: '100001' },
      { sort: 'violations_desc', page: 1, limit: 10 },
      deps
    );
    expect(adminRes.summary.total_users).toBe(5);
    expect(adminRes.summary.total_students).toBe(2);
    expect(adminRes.summary.total_teachers).toBe(1);
    expect(adminRes.summary.total_reviewers).toBe(1);
    expect(adminRes.summary.total_admins).toBe(1);
    expect(adminRes.summary.total_violations).toBe(3);
    expect(adminRes.departments).toEqual(['IT', 'Production', 'Quality']);
    expect(adminRes.users[0].npk).toBe('400001');
    expect(adminRes.users[0].metrics.avg_score).toBe(88.5);
    expect(adminRes.users[0].metrics.total_activities).toBe(18);

    // Filter + sort variants.
    const filtered = await listUserActivityDirectory(
      { role: 'admin', sub: '100001' },
      { role: 'student', status: 'active', department: 'Quality', search: 'dina', sort: 'activities_desc' },
      deps
    );
    expect(filtered.users).toHaveLength(1);
    expect(filtered.users[0].npk).toBe('400001');

    const byName = await listUserActivityDirectory(
      { role: 'admin', sub: '100001' },
      { sort: 'name_asc', page: 99, limit: 2 },
      deps
    );
    expect(byName.pagination.page).toBe(3);
    expect(byName.pagination.hasMore).toBe(false);

    const byNpk = await listUserActivityDirectory({ role: 'admin', sub: '100001' }, { sort: 'npk_asc' }, deps);
    expect(byNpk.users[0].npk).toBe('100001');

    // Non-admin only sees students + their own account.
    const teacherRes = await listUserActivityDirectory({ role: 'teacher', sub: '200001' }, { sort: 'recent' }, deps);
    expect(teacherRes.summary.total_staff).toBe(1);
    expect(teacherRes.users.some((u) => u.npk === '100001')).toBe(false);
    expect(teacherRes.users.some((u) => u.npk === '200001')).toBe(true);

    // Null student pool and DB errors fall back gracefully.
    const degradedPool = createMockMssqlPool((sqlText) => {
      if (sqlText.includes('FROM dbo.employee_accounts')) {
        return { recordset: [{ employee_npk: '100001', fullname: 'Admin', role: 'admin' }] };
      }
      throw new Error('simulated table unavailable');
    });
    const noStudentRes = await listUserActivityDirectory(
      { role: 'admin', sub: '100001' },
      {},
      { pool: degradedPool, getStudentManagementPool: () => null }
    );
    expect(noStudentRes.summary.total_students).toBe(0);
    expect(noStudentRes.users).toHaveLength(1);
  });

  test('getUserActivityDetail validates NPK, enforces scope, and returns 404 when missing', async () => {
    const mssqlPool = createMockMssqlPool(() => ({ recordset: [] }));
    const deps = { pool: mssqlPool, getStudentManagementPool: () => null };

    await expect(getUserActivityDetail({ role: 'admin', sub: '1' }, '', deps)).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_NPK',
    });

    await expect(getUserActivityDetail({ role: 'teacher', sub: '200001' }, '100001', deps)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN_ACTIVITY_SCOPE',
    });

    await expect(getUserActivityDetail({ role: 'admin', sub: '100001' }, '999999', deps)).rejects.toMatchObject({
      status: 404,
      code: 'USER_NOT_FOUND',
    });
  });

  test('getUserActivityDetail builds full student timeline and sections', async () => {
    const ts = '2026-12-30T10:00:00.000Z';
    const ts2 = '2026-12-29T09:00:00.000Z';

    const mPool = createMockMysqlPool((sqlText) => {
      if (sqlText.includes('FROM student_accounts WHERE npk')) {
        return [
          [
            {
              student_id: 11,
              npk: '400001',
              fullname: 'Dina Student',
              email: 'dina@denso.local',
              status: 'active',
              department: 'Quality',
              position_name: 'Operator',
              plant: 'Plant 1',
              created_at: ts2,
              updated_at: ts,
            },
          ],
        ];
      }
      if (sqlText.includes('FROM activity_logs')) {
        return [
          [
            { activity_id: 1, activity_type: 'login', description: 'Masuk portal', created_at: ts },
            { activity_id: 2, activity_type: 'view_course', description: 'Membuka kursus', created_at: ts2 },
          ],
        ];
      }
      if (sqlText.includes('FROM course_enrollments')) {
        return [
          [
            {
              enrollment_id: 21,
              course_id: 5,
              course_code: 'DX-ISO9-010',
              title: 'ISO 9001',
              category: 'Quality',
              progress: 100,
              score: 92,
              quiz_score: 90,
              grade_feedback: 'Sangat baik',
              graded_at: ts,
              enrollment_status: 'completed',
              opened_at: ts2,
              completed_at: ts,
              created_at: ts2,
              updated_at: ts,
            },
            {
              enrollment_id: 22,
              course_id: 6,
              course_code: 'DX-K3-001',
              title: 'K3 Dasar',
              category: 'Safety',
              progress: 40,
              score: null,
              quiz_score: null,
              grade_feedback: '',
              graded_at: null,
              enrollment_status: 'active',
              opened_at: ts2,
              completed_at: null,
              created_at: ts2,
              updated_at: ts2,
            },
          ],
        ];
      }
      if (sqlText.includes('FROM course_enrollment_requests')) {
        return [
          [
            {
              request_id: 31,
              course_id: 5,
              course_code: 'DX-ISO9-010',
              title: 'ISO 9001',
              request_type: 'enroll',
              request_note: 'Wajib',
              status: 'approved',
              decision_by_npk: '100001',
              decision_note: 'Disetujui',
              requested_at: ts2,
              decided_at: ts,
            },
            {
              request_id: 32,
              course_id: 7,
              course_code: 'DX-5S-001',
              title: '5S',
              request_type: 'unenroll',
              request_note: '',
              status: 'rejected',
              decision_by_npk: '100001',
              decision_note: '',
              requested_at: ts2,
              decided_at: ts2,
            },
            {
              request_id: 33,
              course_id: 8,
              course_code: 'DX-TPM-001',
              title: 'TPM',
              request_type: 'enroll',
              request_note: '',
              status: 'pending',
              decision_by_npk: null,
              decision_note: '',
              requested_at: ts,
              decided_at: null,
            },
          ],
        ];
      }
      if (sqlText.includes('FROM material_progress')) {
        return [
          [
            {
              progress_id: 41,
              material_id: 1,
              progress_status: 'completed',
              opened_at: ts2,
              reading_seconds: 3725,
              last_active_at: ts,
              completed_at: ts,
              updated_at: ts,
              material_title: 'Video Intro',
              material_type: 'video',
              min_read_minutes: 5,
              session_title: 'Sesi 1',
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
            {
              progress_id: 42,
              material_id: 2,
              progress_status: 'in_progress',
              opened_at: ts2,
              reading_seconds: 45,
              last_active_at: ts2,
              completed_at: null,
              updated_at: ts2,
              material_title: 'SOP PDF',
              material_type: 'pdf',
              min_read_minutes: 2,
              session_title: 'Sesi 2',
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
          ],
        ];
      }
      if (sqlText.includes('FROM course_quiz_attempts')) {
        return [
          [
            {
              attempt_id: 51,
              quiz_id: 3,
              score: 95,
              score_released: 1,
              released_at: ts,
              released_by: '100001',
              correct_count: 19,
              total_questions: 20,
              is_auto_submit: 0,
              violation_count: 0,
              grader_feedback: 'Bagus',
              submitted_at: ts,
              quiz_title: 'Post-Test ISO',
              quiz_type: 'post_test',
              passing_score: 75,
              duration_seconds: 1800,
              max_tab_violations: 3,
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
            {
              attempt_id: 52,
              quiz_id: 4,
              score: 50,
              score_released: 1,
              released_at: null,
              released_by: null,
              correct_count: 5,
              total_questions: 10,
              is_auto_submit: 1,
              violation_count: 2,
              grader_feedback: '',
              submitted_at: ts2,
              quiz_title: 'Pre-Test ISO',
              quiz_type: 'pre_test',
              passing_score: 75,
              duration_seconds: 900,
              max_tab_violations: 3,
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
          ],
        ];
      }
      if (sqlText.includes('FROM course_quiz_attempt_sessions')) {
        return [
          [
            {
              session_token: 'abcdef1234567890',
              quiz_id: 3,
              started_at: ts2,
              expires_at: ts,
              status: 'submitted',
              violation_count: 1,
              violation_logs: JSON.stringify([{ reason: 'tab_switch', at: ts }]),
              created_at: ts2,
              quiz_title: 'Post-Test ISO',
              quiz_type: 'post_test',
              max_tab_violations: 3,
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
            {
              session_token: 'brokenjson000000',
              quiz_id: 4,
              started_at: ts2,
              expires_at: ts,
              status: 'in_progress',
              violation_count: 0,
              violation_logs: '{bad-json',
              created_at: ts2,
              quiz_title: 'Pre-Test ISO',
              quiz_type: 'pre_test',
              max_tab_violations: 3,
              course_code: 'DX-ISO9-010',
              course_title: 'ISO 9001',
            },
          ],
        ];
      }
      return [[]];
    });

    const mssqlPool = createMockMssqlPool((sqlText) => {
      if (sqlText.includes('FROM dbo.scorm_attempts')) {
        return {
          recordset: [
            {
              attempt_id: 61,
              package_id: 1,
              package_title: 'SCORM Safety',
              lesson_status: 'passed',
              score_raw: 90,
              score_max: 100,
              total_time: '00:10:00',
              updated_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.xapi_statements')) {
        return {
          recordset: [
            {
              statement_id: 71,
              verb_id: 'http://adlnet.gov/expapi/verbs/completed',
              object_id: 'course/iso-9001',
              course_id: 5,
              result_json: JSON.stringify({ score: { raw: 95 } }),
              recorded_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.forum_threads')) {
        return {
          recordset: [
            {
              thread_id: 81,
              course_code: 'DX-ISO9-010',
              session_code: 'S1',
              title: 'Tanya ISO',
              body: 'Mohon penjelasan klausul 4',
              created_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.forum_replies')) {
        return { recordset: [{ reply_id: 82, thread_id: 81, body: 'Terima kasih atas jawabannya', created_at: ts2 }] };
      }
      if (sqlText.includes('FROM dbo.student_certificates')) {
        return {
          recordset: [
            {
              certificate_id: 91,
              certificate_no: 'CERT-001',
              course_title: 'ISO 9001',
              title: 'Kelulusan',
              award_type: 'course',
              issued_by_name: 'Admin',
              issued_at: ts,
              expires_at: null,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.support_chat_messages')) {
        return {
          recordset: [
            {
              message_id: 101,
              sender_name: 'Dina',
              sender_role: 'student',
              message_text: 'Butuh bantuan ujian',
              is_read: 1,
              created_at: ts,
            },
          ],
        };
      }
      return { recordset: [] };
    });

    const detail = await getUserActivityDetail({ role: 'teacher', sub: '200001' }, '400001', {
      pool: mssqlPool,
      getStudentManagementPool: () => mPool,
    });

    expect(detail.kind).toBe('student');
    expect(detail.stats.total_courses).toBe(2);
    expect(detail.stats.completed_courses).toBe(1);
    expect(detail.stats.materials_opened).toBe(2);
    expect(detail.stats.total_reading_seconds).toBe(3770);
    expect(detail.stats.exam_attempts).toBe(2);
    expect(detail.stats.avg_score).toBe(72.5);
    expect(detail.stats.violations_count).toBe(2);
    expect(detail.stats.certificates_count).toBe(1);
    expect(detail.stats.forum_count).toBe(2);
    expect(detail.stats.chat_count).toBe(1);
    expect(detail.sections.exams.sessions[0].violation_logs).toEqual([{ reason: 'tab_switch', at: ts }]);
    expect(detail.sections.exams.sessions[1].violation_logs).toEqual([]);
    expect(detail.timeline.length).toBeGreaterThanOrEqual(15);
  });

  test('getUserActivityDetail builds full staff timeline and sections', async () => {
    const ts = '2026-12-30T11:00:00.000Z';
    const ts2 = '2026-12-28T07:30:00.000Z';

    const mPool = createMockMysqlPool((sqlText) => {
      if (sqlText.includes('FROM student_accounts WHERE npk')) return [[]];
      if (sqlText.includes('FROM course_enrollment_requests')) {
        return [
          [
            {
              request_id: 1,
              student_npk: '400001',
              student_name: 'Dina',
              status: 'approved',
              decision_note: 'OK',
              requested_at: ts2,
              decided_at: ts,
              course_code: 'DX-ISO9-010',
              title: 'ISO 9001',
            },
          ],
        ];
      }
      if (sqlText.includes('FROM course_quiz_attempts')) {
        return [
          [
            {
              attempt_id: 2,
              student_npk: '400001',
              score: 90,
              released_at: ts,
              quiz_title: 'Post-Test',
              course_code: 'DX-ISO9-010',
            },
          ],
        ];
      }
      return [[]];
    });

    const mssqlPool = createMockMssqlPool((sqlText) => {
      if (sqlText.includes('FROM dbo.employee_accounts')) {
        return {
          recordset: [
            {
              employee_npk: '100001',
              fullname: 'Admin Utama',
              email: 'admin@denso.local',
              role: 'admin',
              status: 'active',
              department: 'IT',
              position: 'Lead',
              plant: 'Plant 1',
              created_at: ts2,
              updated_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.activity_logs')) {
        return {
          recordset: [{ activity_id: 1, activity_type: 'update_role', description: 'Ubah hak akses', created_at: ts }],
        };
      }
      if (sqlText.includes('FROM dbo.auth_refresh_sessions')) {
        return {
          recordset: [
            {
              session_id: 11,
              user_role: 'admin',
              ip_address: '10.0.0.1',
              user_agent: 'Mozilla/5.0 Edg/120',
              created_at: ts2,
              last_used_at: ts,
              revoked_at: null,
              revoked_reason: null,
            },
            {
              session_id: 12,
              user_role: 'admin',
              ip_address: '10.0.0.2',
              user_agent: 'Mozilla/5.0 Chrome/120',
              created_at: ts2,
              last_used_at: ts2,
              revoked_at: ts,
              revoked_reason: 'logout',
            },
            {
              session_id: 13,
              user_role: 'admin',
              ip_address: '10.0.0.3',
              user_agent: 'Mozilla/5.0 Firefox/120',
              created_at: ts2,
              last_used_at: ts2,
              revoked_at: null,
              revoked_reason: null,
            },
            {
              session_id: 14,
              user_role: 'admin',
              ip_address: '10.0.0.4',
              user_agent: 'Mozilla/5.0 Safari/17',
              created_at: ts2,
              last_used_at: ts2,
              revoked_at: null,
              revoked_reason: null,
            },
            {
              session_id: 15,
              user_role: 'admin',
              ip_address: '10.0.0.5',
              user_agent: 'curl/8.4.0',
              created_at: ts2,
              last_used_at: ts2,
              revoked_at: null,
              revoked_reason: null,
            },
            {
              session_id: 16,
              user_role: 'admin',
              ip_address: '10.0.0.6',
              user_agent: '',
              created_at: ts2,
              last_used_at: ts2,
              revoked_at: null,
              revoked_reason: null,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.courses')) {
        return {
          recordset: [
            {
              course_id: 5,
              course_code: 'DX-ISO9-010',
              title: 'ISO 9001',
              category: 'Quality',
              review_status: 'published',
              status: 'active',
              created_at: ts2,
              updated_at: ts,
              reviewed_at: ts,
              published_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('WHERE ms.submitted_by = @npk')) {
        return {
          recordset: [
            {
              submission_id: 21,
              title: 'Modul PDF',
              material_type: 'pdf',
              status: 'approved',
              reviewer_comment: 'Bagus',
              admin_comment: '',
              created_at: ts2,
              updated_at: ts,
              course_code: 'DX-ISO9-010',
            },
          ],
        };
      }
      if (sqlText.includes('WHERE ms.reviewer_npk = @npk')) {
        return {
          recordset: [
            {
              submission_id: 22,
              title: 'Video K3',
              material_type: 'video',
              status: 'revision_requested',
              submitter_name: 'Budi',
              reviewer_comment: 'Perjelas audio',
              reviewed_at: ts,
              updated_at: ts,
              course_code: 'DX-K3-001',
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.lms_admin_jobs')) {
        return {
          recordset: [
            {
              job_id: 31,
              job_type: 'notifications_broadcast',
              status: 'completed',
              total_items: 10,
              processed_items: 10,
              success_count: 10,
              failure_count: 0,
              created_at: ts2,
              started_at: ts2,
              finished_at: ts,
            },
            {
              job_id: 32,
              job_type: 'backup_restore',
              status: 'failed',
              total_items: 1,
              processed_items: 1,
              success_count: 0,
              failure_count: 1,
              created_at: ts2,
              started_at: ts2,
              finished_at: ts,
            },
            {
              job_id: 33,
              job_type: 'users',
              status: 'running',
              total_items: 5,
              processed_items: 2,
              success_count: 2,
              failure_count: 0,
              created_at: ts,
              started_at: ts,
              finished_at: null,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.lms_notifications')) {
        return {
          recordset: [
            {
              notification_id: 41,
              title: 'Pengumuman',
              category: 'system',
              priority: 'high',
              audience_role: 'student',
              recipient_npk: '400001',
              created_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.student_certificates')) {
        return {
          recordset: [
            {
              certificate_id: 51,
              certificate_no: 'CERT-001',
              course_title: 'ISO 9001',
              title: 'Sertifikat',
              student_npk: '400001',
              student_name: 'Dina',
              issued_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.forum_threads')) {
        return {
          recordset: [
            {
              thread_id: 61,
              course_code: 'DX-ISO9-010',
              session_code: 'S1',
              title: 'Info Audit',
              body: 'Jadwal minggu depan',
              created_at: ts,
            },
          ],
        };
      }
      if (sqlText.includes('FROM dbo.forum_replies')) {
        return { recordset: [{ reply_id: 62, thread_id: 61, body: 'Siap dilaksanakan', created_at: ts }] };
      }
      if (sqlText.includes('FROM dbo.lms_role_audit_logs')) {
        return { recordset: [{ audit_id: 71, role_key: 'reviewer', summary: 'Tambah izin review', created_at: ts }] };
      }
      if (sqlText.includes('FROM dbo.support_chat_messages')) {
        return {
          recordset: [
            {
              message_id: 81,
              student_npk: '400001',
              student_name: 'Dina',
              message_text: 'Halo, sudah kami bantu',
              created_at: ts,
            },
          ],
        };
      }
      return { recordset: [] };
    });

    const detail = await getUserActivityDetail({ role: 'admin', sub: '100001' }, '100001', {
      pool: mssqlPool,
      getStudentManagementPool: () => mPool,
    });

    expect(detail.kind).toBe('staff');
    expect(detail.stats.published_courses).toBe(1);
    expect(detail.stats.submissions_count).toBe(1);
    expect(detail.stats.reviews_count).toBe(1);
    expect(detail.stats.sessions_count).toBe(6);
    expect(detail.stats.jobs_count).toBe(3);
    expect(detail.stats.notifications_sent).toBe(1);
    expect(detail.stats.certificates_issued).toBe(1);
    expect(detail.stats.grade_releases).toBe(1);
    expect(detail.sections.sessions.map((s) => s.device)).toEqual([
      'Microsoft Edge',
      'Google Chrome',
      'Mozilla Firefox',
      'Safari',
      'cURL / CLI',
      'Perangkat tidak diketahui',
    ]);
    expect(detail.sections.jobs[0].job_type).toBe('Notifikasi Broadcast');
    expect(detail.sections.submissions).toHaveLength(2);
  });
});
