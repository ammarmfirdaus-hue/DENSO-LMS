import { jest } from '@jest/globals';

const COURSES_VIEW_PERM = 'courses.view';
const DINA_NAME = 'Dina Rahmawati';
const SAFETY_TITLE = 'Safety LOTO';
const SAMPLE_ISO_TS = '2026-12-22T10:00:00Z';

export const SUITE_ADMIN_USER = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
  email: 'hendra@denso-lms.co.id',
  department: 'HRD',
  position: 'Manager',
  phone_number: '0812345678',
  role: 'admin',
  permissions: [
    'dashboard.view',
    'activity.view',
    COURSES_VIEW_PERM,
    'courses.create',
    'courses.manage_cover',
    'courses.assign_trainer',
    'courses.manage_sessions',
    'materials.view',
    'materials.submit',
    'materials.send_to_reviewer',
    'materials.review',
    'materials.publish',
    'materials.delete',
    'quizzes.view',
    'quizzes.manage',
    'grades.view',
    'grades.edit',
    'users.view',
    'users.manage',
    'enrollments.view',
    'enrollments.recommend',
    'enrollments.decide',
    'reviewers.view',
    'reviewers.manage',
    'forum.view',
    'forum.participate',
    'forum.moderate',
    'notifications.view',
    'notifications.send',
    'settings.api',
    'roles.manage',
  ],
};

export const SUITE_TEACHER_USER = {
  ...SUITE_ADMIN_USER,
  npk: '300001',
  name: 'Raka Pratama',
  fullname: 'Raka Pratama',
  email: 'raka@denso-lms.co.id',
  role: 'teacher',
  can_switch_to_student: true,
  permissions: [
    COURSES_VIEW_PERM,
    'courses.create',
    'enrollments.view',
    'enrollments.recommend',
    'grades.view',
    'grades.edit',
    'quizzes.view',
    'quizzes.manage',
    'forum.view',
    'forum.participate',
    'materials.submit',
  ],
};

const BASE_ORG_UNITS = {
  departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
  positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
  plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
};

const ELIGIBLE_STUDENT_ITEM = {
  student_id: 1,
  student_npk: '400001',
  fullname: DINA_NAME,
  student_name: DINA_NAME,
  employee_npk: '400001',
  department: 'Produksi',
  position: 'Operator',
  completed_courses_count: 1,
  certificates_count: 0,
  pending_courses_count: 1,
  courses: [{ course_id: 1, course_code: 'DX-01', title: SAFETY_TITLE }],
  completed_courses: [{ course_id: 1, course_code: 'DX-01', title: SAFETY_TITLE }],
};

const CERT_ITEM = {
  certificate_id: 77,
  student_id: 1,
  student_npk: '400001',
  student_name: DINA_NAME,
  course_id: 1,
  course_code: 'DX-01',
  course_title: SAFETY_TITLE,
  award_type: 'certificate',
  title: 'Sertifikat LOTO',
  file_path: '/uploads/cert.pdf',
  file_name: 'cert.pdf',
  issued_at: SAMPLE_ISO_TS,
};

function getMockRolesPayload() {
  return {
    roles: [
      {
        role_key: 'admin',
        display_name: 'Administrator',
        can_access_staff_portal: true,
        permissions: ['roles.manage', COURSES_VIEW_PERM],
      },
      { role_key: 'teacher', display_name: 'Teacher', can_access_staff_portal: true, permissions: [COURSES_VIEW_PERM] },
    ],
    catalog: [
      {
        key: 'roles.manage',
        category: 'roles',
        categoryLabel: 'Roles',
        label: 'Kelola Matriks',
        description: 'RBAC',
        riskLevel: 'high',
      },
      {
        key: COURSES_VIEW_PERM,
        category: 'courses',
        categoryLabel: 'Course',
        label: 'Lihat Course',
        description: 'View',
        riskLevel: 'low',
      },
      {
        key: 'grades.view',
        category: 'grades',
        categoryLabel: 'Grades',
        label: 'Lihat Nilai',
        description: 'View grades',
        riskLevel: 'low',
      },
    ],
    presets: [],
  };
}

function getMockJobsOrSettings(url) {
  if (url.startsWith('/jobs') && !url.includes('/events')) {
    return {
      jobs: [
        {
          job_id: 1,
          job_type: 'user_upsert',
          status: 'running',
          title: 'Job Aktif',
          total_items: 2,
          processed_items: 1,
        },
        {
          job_id: 2,
          job_type: 'grade_release',
          status: 'completed',
          title: 'Job Selesai',
          total_items: 1,
          processed_items: 1,
        },
      ],
      job: {
        job_id: 1,
        job_type: 'user_upsert',
        status: 'running',
        title: 'Job Aktif',
        total_items: 2,
        processed_items: 1,
      },
      events: [],
    };
  }
  if (url.includes('/jobs/') && url.includes('/events')) {
    return { job: { job_id: 1, status: 'running', processed_items: 1, total_items: 2 }, events: [] };
  }
  if (url.startsWith('/settings/api')) return { apiUrl: 'http://127.0.0.1:3001/api/v1' };
  if (url.startsWith('/roles')) return getMockRolesPayload();
  if (url.startsWith('/certificates/eligible-students')) return { items: [ELIGIBLE_STUDENT_ITEM] };
  if (url.startsWith('/certificates')) return { items: [CERT_ITEM] };
  return null;
}

function getMockGradesPayload(url) {
  if (url.startsWith('/grades/400001/DX-01/quiz-answers')) {
    return {
      attempts: [
        {
          attempt_id: 55,
          quiz_title: 'Post Test Safety',
          score: 50,
          passing_score: 75,
          status: 'submitted',
          submitted_at: SAMPLE_ISO_TS,
          is_released: false,
          questions: [
            {
              question_id: 101,
              question_index: 0,
              question_type: 'pg',
              text: 'Q1',
              options: ['A', 'B'],
              selected_option: 0,
              correct_option: 0,
              points: 50,
              is_correct: true,
            },
            {
              question_id: 102,
              question_index: 1,
              question_type: 'essay',
              text: 'Q2',
              answer_text: 'Isi',
              file_path: '/uploads/ans.pdf',
              points: 50,
              is_correct: null,
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/grades/400001/overall-summary')) {
    return {
      courses: [
        {
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          category: 'Wajib',
          progress: 100,
          attempts: [
            {
              attempt_id: 55,
              quiz_title: 'Post Test Safety',
              quiz_kind: 'posttest',
              score: 100,
              passing_score: 75,
              is_released: false,
              ungraded_manual_count: 0,
              submitted_at: SAMPLE_ISO_TS,
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/grades')) {
    const item = {
      student_npk: '400001',
      student_name: DINA_NAME,
      department: 'Produksi',
      course_code: 'DX-01',
      course_title: SAFETY_TITLE,
      category: 'Wajib',
      progress: 100,
      quiz_score: 90,
      score: 92,
      ready_for_release: true,
      pending_release_attempts: 1,
      total_attempts: 1,
    };
    return { rows: [item], grades: [item] };
  }
  return null;
}

function getMockForumOrCoursePayload(url) {
  if (url.startsWith('/forum/management/courses')) {
    return {
      sessions: [
        {
          session_id: 1,
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          session_code: '1',
          session_title: 'Sesi 1',
          is_open: true,
          threads_count: 1,
          unanswered_count: 1,
        },
      ],
    };
  }
  if (url.startsWith('/forum/management/threads')) {
    return {
      threads: [
        {
          thread_id: 9,
          title: 'Tanya LOTO',
          body: 'Bagaimana prosedur?',
          author_name: 'Dina',
          author_role: 'student',
          status: 'open',
          likes_count: 1,
          replies_count: 1,
          created_at: SAMPLE_ISO_TS,
        },
      ],
    };
  }
  if (url.startsWith('/forum/threads/9/replies')) return { ok: true };
  if (url.startsWith('/forum/threads/9')) {
    return {
      thread: { thread_id: 9, title: 'Tanya LOTO', body: 'Bagaimana prosedur?' },
      replies: [
        {
          reply_id: 11,
          body: 'Pakai gembok merah',
          author_name: 'Raka',
          author_role: 'teacher',
          likes_count: 0,
          created_at: '2026-12-22T11:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/forum/likes')) return { likes_count: 2, liked: true };
  if (url.startsWith('/quizzes/DX-01')) {
    return {
      quiz: {
        quiz_id: 5,
        title: 'Post Test Safety',
        description: 'Ujian',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 100 }],
      },
    };
  }
  if (url.startsWith('/quizzes')) {
    return {
      courses: [
        {
          course_id: 1,
          course_code: 'DX-01',
          title: SAFETY_TITLE,
          category: 'Wajib',
          quiz: {
            quiz_id: 5,
            title: 'Post Test',
            passing_score: 75,
            question_count: 1,
            attempt_count: 1,
            status: 'published',
          },
        },
      ],
    };
  }
  if (url.startsWith('/dashboard/courses') || url.startsWith('/courses')) {
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: SAFETY_TITLE,
          category: 'Wajib',
          review_status: 'published',
          session_count: 1,
          material_count: 1,
          assigned_trainer_npk: '300001',
        },
      ],
      course: { course_id: 1, public_id: 'pub-1', course_code: 'DX-01', title: SAFETY_TITLE },
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul', materials: [] }],
    };
  }
  if (url.startsWith('/material-workflow/trainers')) {
    return { trainers: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher' }] };
  }
  return null;
}

function normalizeMockUrl(url) {
  if (typeof url === 'string') return url;
  return url instanceof URL ? url.href : '';
}

// Creates a mock API client returning standard fixture responses for jobs, users, and org units.
export function createMockApi(state) {
  return jest.fn(async (url, opts = {}) => {
    const method = String(opts?.method || 'GET').toUpperCase();
    const urlStr = normalizeMockUrl(url);
    if (state.failMethods.has(method)) throw new Error(`Error ${method} ${urlStr}`);
    if (urlStr.startsWith('/org-units')) return BASE_ORG_UNITS;
    const hit = getMockJobsOrSettings(urlStr) || getMockGradesPayload(urlStr) || getMockForumOrCoursePayload(urlStr);
    if (hit) return hit;
    return {
      ok: true,
      items: [],
      message: 'OK',
      avatarPath: '/uploads/av.webp',
      imagePath: '/uploads/q.webp',
      user: { ...SUITE_ADMIN_USER, profileComplete: true },
      releasedAttempts: 1,
      releasedCourses: 1,
      releasedStudents: 1,
    };
  });
}

function getCatchesPeoplePayload(url) {
  if (url.startsWith('/users')) {
    return {
      users: [
        {
          employee_npk: '400001',
          fullname: DINA_NAME,
          email: 'dina@denso-lms.co.id',
          role: 'student',
          status: 'active',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1 Sunter',
          phone_number: '0812345678',
          avatar_path: '/uploads/a.webp',
        },
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          role: 'reviewer',
          status: 'active',
          active_reviews: 2,
        },
        {
          employee_npk: '400002',
          fullname: 'Budi Nonaktif',
          email: 'budi@denso-lms.co.id',
          role: 'student',
          status: 'inactive',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1 Sunter',
        },
      ],
    };
  }
  if (url.startsWith('/reviewers')) {
    return {
      reviewers: [
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          status: 'active',
          department: 'HRD',
          position: 'Reviewer',
          phone_number: '0812',
          active_reviews: 1,
        },
        {
          employee_npk: '200002',
          fullname: 'Andi Reviewer',
          email: 'andi@denso-lms.co.id',
          status: 'active',
          department: 'QA',
          position: 'Lead',
          phone_number: '0813',
          active_reviews: 0,
        },
        {
          employee_npk: '200003',
          fullname: 'Cici Nonaktif',
          email: 'cici@denso-lms.co.id',
          status: 'inactive',
          department: 'QA',
          position: 'Lead',
          phone_number: '0814',
          active_reviews: 0,
        },
      ],
    };
  }
  if (url.startsWith('/enrollments/options'))
    return { students: [{ npk: '400001', fullname: DINA_NAME, department: 'Produksi' }] };
  if (url.startsWith('/enrollments')) {
    return {
      requests: [
        {
          request_id: 1,
          student_npk: '400001',
          student_name: 'Dina',
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          status: 'pending',
          source: 'student',
        },
      ],
      courses: [{ course_id: 1, course_code: 'DX-01', title: SAFETY_TITLE }],
    };
  }
  if (url.startsWith('/notifications/members'))
    return { members: [{ npk: '400001', name: DINA_NAME, role: 'student', department: 'Produksi' }] };
  if (url.startsWith('/notifications')) {
    return {
      notifications: [
        {
          notification_id: 1,
          title: 'Info Penting',
          message: 'Pesan penting',
          category: 'announcement',
          priority: 'important',
          is_read: 0,
          created_at: SAMPLE_ISO_TS,
          sender_name: 'Hendra',
        },
      ],
      unreadCount: 1,
      recipients: [{ npk: '400001' }],
    };
  }
  return null;
}

// Creates a mock API client that rejects when the request method matches failMethods.
export function createCatchesApi(state) {
  return jest.fn(async (url, opts = {}) => {
    const method = String(opts?.method || 'GET').toUpperCase();
    const urlStr = normalizeMockUrl(url);
    if (state.failMethods.has(method)) throw new Error(`Simulasi error ${method} ${urlStr}`);
    if (urlStr.startsWith('/org-units')) return BASE_ORG_UNITS;
    const hit =
      getCatchesPeoplePayload(urlStr) ||
      getMockJobsOrSettings(urlStr) ||
      getMockGradesPayload(urlStr) ||
      getMockForumOrCoursePayload(urlStr);
    if (hit) return hit;
    return { ok: true, items: [], message: 'Berhasil', avatarPath: '/uploads/new.webp', emailSent: false };
  });
}

function getFullPeopleAndEnrollmentPayload(url, state) {
  if (url.includes('/transfer-review-tasks')) {
    return { message: 'Tugas dialihkan', emailSent: state.reviewerTransferEmailSent };
  }
  if (url.startsWith('/reviewers')) {
    return {
      reviewers: [
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          status: 'active',
          department: 'HRD',
          position: 'Reviewer',
          active_reviews: 2,
        },
        {
          employee_npk: '200002',
          fullname: 'Andi Reviewer',
          email: 'andi@denso-lms.co.id',
          status: 'active',
          department: 'QA',
          position: 'Lead',
          active_reviews: 0,
        },
      ],
    };
  }
  if (url.startsWith('/jobs/users')) return { jobId: 91, total: 1 };
  if (url.startsWith('/jobs/enrollments')) return { jobId: 92, total: 1 };
  if (url.startsWith('/users')) {
    return {
      users: [
        {
          employee_npk: '400001',
          fullname: DINA_NAME,
          email: 'dina@denso-lms.co.id',
          role: 'student',
          status: 'active',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1 Sunter',
          avatar_path: '/uploads/d.webp',
        },
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          role: 'reviewer',
          status: 'active',
          active_reviews: 2,
          department: 'HRD',
          position: 'Reviewer',
        },
        {
          employee_npk: '200002',
          fullname: 'Andi Reviewer',
          email: 'andi@denso-lms.co.id',
          role: 'reviewer',
          status: 'active',
          active_reviews: 0,
          department: 'QA',
          position: 'Lead',
        },
      ],
    };
  }
  if (url.startsWith('/enrollments/options')) {
    return {
      students: [{ npk: '400001', fullname: DINA_NAME, department: 'Produksi' }],
      courses: [{ course_code: 'DX-01', title: SAFETY_TITLE }],
    };
  }
  if (url.startsWith('/enrollments/bulk')) return { message: 'Bulk enrollment diperbarui' };
  if (url.startsWith('/enrollments')) {
    return {
      requests: [
        {
          request_id: 11,
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          student_npk: '400001',
          student_name: DINA_NAME,
          student_department: 'Produksi',
          status: 'pending',
          request_type: 'student_request',
          created_at: '2026-12-22T09:00:00Z',
        },
      ],
    };
  }
  return null;
}

function getFullAlertsAndGradesPayload(url, state) {
  if (url.startsWith('/dashboard/menu-badges')) return { badges: { notifications: 1 } };
  if (url.startsWith('/notifications/unread-count')) return { unreadCount: 1 };
  if (url.startsWith('/notifications')) {
    state.notifCallCount += 1;
    return {
      notifications: [
        {
          notification_id: state.notifCallCount > 1 ? 105 : 104,
          title: 'Pengumuman Penting',
          message: 'Cek update',
          sender_name: 'Admin',
          category: 'announcement',
          priority: 'important',
          is_read: false,
          show_popup: true,
          created_at: '2026-12-22T09:00:00Z',
        },
      ],
      unreadCount: 1,
      users: [{ employee_npk: '400001', fullname: DINA_NAME, role: 'student' }],
    };
  }
  if (url.startsWith('/certificates/eligible-students')) return { items: [ELIGIBLE_STUDENT_ITEM] };
  if (url.startsWith('/certificates')) return { certificates: [] };
  if (url.startsWith('/grades/release-grades')) return { releasedAttempts: 1, releasedCourses: 1, releasedStudents: 1 };
  if (url.startsWith('/grades')) {
    return {
      grades: [
        {
          student_npk: '400001',
          student_name: DINA_NAME,
          department: 'Produksi',
          position: 'Operator',
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          course_category: 'Wajib',
          progress_percent: 100,
          quiz_score: 90,
          passing_score: 75,
          score_released: true,
          completed_flag: true,
        },
      ],
    };
  }
  return null;
}

// Creates a full mock API client supporting forced URL/method failures and state overrides.
export function createFullMockApi(state) {
  return jest.fn(async (url, opts = {}) => {
    const method = String(opts?.method || 'GET').toUpperCase();
    const urlStr = normalizeMockUrl(url);
    for (const f of state.failUrls) {
      if (urlStr.includes(f) || method === f || `${method}:${urlStr}`.includes(f)) {
        throw new Error(`Forced error ${method} ${urlStr}`);
      }
    }
    if (urlStr.startsWith('/org-units')) return BASE_ORG_UNITS;
    const hit = getFullPeopleAndEnrollmentPayload(urlStr, state) || getFullAlertsAndGradesPayload(urlStr, state);
    return hit || { ok: true };
  });
}
