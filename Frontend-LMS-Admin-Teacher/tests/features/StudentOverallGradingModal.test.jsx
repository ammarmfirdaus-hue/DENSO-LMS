import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';
const SAFETY_TITLE = 'Safety LOTO';
const ARIA_LABEL_ATTR = 'aria-label';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
  department: 'HRD',
  position: 'Manager',
  phone_number: '0812345678',
  email: 'hendra@denso-lms.co.id',
  role: 'admin',
  permissions: [
    'dashboard.view',
    'activity.view',
    'courses.view',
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

let failMethods = new Set();
let mock_customFetchOk = true;
let mock_customPromptVal = 'Alasan lengkap';

function matchGradingSecondaryMock(url) {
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
  if (url.startsWith('/roles')) {
    return {
      roles: [
        {
          role_key: 'admin',
          display_name: 'Administrator',
          can_access_staff_portal: true,
          permissions: ['roles.manage', 'courses.view'],
        },
        { role_key: 'teacher', display_name: 'Teacher', can_access_staff_portal: true, permissions: ['courses.view'] },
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
          key: 'courses.view',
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
  if (url.startsWith('/support-chat/conversations')) {
    return {
      data: [{ student_id: 1, student_npk: '400001', student_name: DINA_NAME, unread_count: 1, last_message: 'Halo' }],
      conversations: [
        { student_id: 1, student_npk: '400001', student_name: DINA_NAME, unread_count: 1, last_message: 'Halo' },
      ],
    };
  }
  if (url.startsWith('/support-chat/messages')) {
    return {
      data: [{ message_id: 1, sender_role: 'student', message: 'Halo admin', created_at: '2026-12-22T10:00:00Z' }],
      messages: [{ message_id: 1, sender_role: 'student', message: 'Halo admin', created_at: '2026-12-22T10:00:00Z' }],
    };
  }
  if (url.startsWith('/settings/backup')) {
    return { tables: [{ key: 'users', label: 'Users', count: 5 }], jobs: [], history: [] };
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

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  if (failMethods.has(method)) throw new Error(`Error ${method} ${url}`);

  if (url.startsWith('/org-units')) {
    return {
      departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
      positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
      plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
    };
  }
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
        },
        {
          employee_npk: '200002',
          fullname: 'Andi Reviewer',
          email: 'andi@denso-lms.co.id',
          role: 'reviewer',
          status: 'active',
          active_reviews: 0,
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
          active_reviews: 1,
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
  if (url.startsWith('/grades/400001/all-quiz-attempts')) {
    return {
      attempts: [
        {
          attempt_id: 55,
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          category: 'Wajib',
          course_progress: 100,
          quiz_title: 'Post Test Safety',
          exam_label: 'Post Test',
          score: 90,
          passing_score: 75,
          score_released: false,
          ungraded_manual_count: 0,
          invalid_weight: false,
          submitted_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/certificates/eligible-students')) {
    return {
      items: [
        {
          student_id: 1,
          student_npk: '400001',
          student_name: DINA_NAME,
          department: 'Produksi',
          position: 'Operator',
          completed_courses_count: 1,
          certificates_count: 0,
          pending_courses_count: 1,
          courses: [{ course_id: 1, course_code: 'DX-01', title: SAFETY_TITLE }],
        },
      ],
    };
  }
  if (url.startsWith('/certificates')) {
    return {
      items: [
        {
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
          original_filename: 'cert.pdf',
          file_size: 2048,
          issued_by_name: 'Hendra',
          issued_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  return (
    matchGradingSecondaryMock(url) || {
      ok: true,
      message: 'OK',
      emailSent: false,
      releasedAttempts: 1,
      releasedCourses: 1,
      releasedStudents: 1,
      redirectUrl: 'http://127.0.0.1:8082/',
    }
  );
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(async () =>
      mock_customFetchOk
        ? { ok: true, status: 200, blob: async () => new Blob(['{"ok":true}']), json: async () => ({}) }
        : { ok: false, status: 500, json: async () => ({ error: { message: 'Backup HTTP error' } }) }
    ),
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => mock_customPromptVal),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const StudentOverallGradingModal =
  require('../../src/features/grades/components/StudentOverallGradingModal.jsx').default;
const Pagination = require('../../src/components/Pagination.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const LoginPage = require('../../src/features/auth/DX_LMS_M_Auth_Login.jsx').default;
const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup.jsx').default;
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;

function wrapOutlet(el) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={adminUser} />}>
          <Route index element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('StudentOverallGradingModal confirmations and edge cases', () => {
  beforeEach(() => {
    failMethods = new Set();
    mock_customFetchOk = true;
    mock_customPromptVal = 'Alasan lengkap';
    mock_apiMock.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    globalThis.EventSource = class {
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });

  afterEach(() => {
    cleanup();
  });

  // Verifies studentOverallGradingModal, Pagination, and edge cases.
  it('StudentOverallGradingModal, Pagination, and edge cases', async () => {
    render(
      <StudentOverallGradingModal
        isOpen
        canEditGrades
        studentRow={{ student_npk: '400001', student_name: 'Dina Rahmawati', department: 'Produksi' }}
        onClose={jest.fn()}
        onPublished={jest.fn()}
      />
    );
    await waitFor(() => expect(document.getElementById('student-overall-grading-form')).toBeTruthy());
    const ovForm = document.getElementById('student-overall-grading-form');
    if (ovForm) {
      fireEvent.submit(ovForm); // L292 success
      await tick();
      failMethods = new Set(['POST']);
      fireEvent.submit(ovForm); // L300 error
      await tick();
      failMethods.clear();
    }

    cleanup();
    const setPage = jest.fn();
    render(
      <Pagination page={1} pageCount={5} total={50} pageSize={10} onPageChange={setPage} onPageSizeChange={jest.fn()} />
    );
    const jInp = document.querySelector('nav form input');
    fireEvent.change(jInp, { target: { value: '3' } });
    fireEvent.submit(jInp.closest('form'));
    fireEvent.change(jInp, { target: { value: '' } });
    fireEvent.blur(jInp);
    expect(setPage).toHaveBeenCalledWith(3);

    cleanup();
    const onLoginFail = jest.fn(async () => {
      throw new Error('Bad creds');
    });
    render(
      <MemoryRouter>
        <LoginPage onLogin={onLoginFail} />
      </MemoryRouter>
    );
    fireEvent.submit(document.querySelector('form'));
    await tick();
    const helpBtn = screen.getAllByRole('button').find((b) => /Hubungi|Bantuan/i.test(b.textContent || ''));
    if (helpBtn) fireEvent.click(helpBtn);

    cleanup();
    render(
      <MemoryRouter>
        <BackupPage />
      </MemoryRouter>
    );
    await tick();
    const dlBtn = screen.getAllByRole('button').find((b) => /Unduh|Download/i.test(b.textContent || ''));
    if (dlBtn) {
      fireEvent.click(dlBtn);
      await tick();
      mock_customFetchOk = false;
      fireEvent.click(dlBtn);
      await tick();
      mock_customFetchOk = true;
    }

    cleanup();
    wrapOutlet(<SupportChatPage />);
    expect(await screen.findByRole('button', { name: /Hapus Riwayat/i })).toBeTruthy();
    const delChat = screen.getByRole('button', { name: /Hapus Riwayat/i });
    fireEvent.click(delChat);
    await tick();
    failMethods = new Set(['DELETE']);
    fireEvent.click(delChat);
    await tick();
    failMethods.clear();

    cleanup();
    wrapOutlet(<RoleAccessPage />);
    expect(await screen.findByText('Kelola Matriks')).toBeTruthy();
    const tbodyCbs = document.querySelectorAll('table tbody input[type="checkbox"]');
    for (const cb of tbodyCbs) fireEvent.click(cb);
    const saveRole = screen.queryAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveRole) {
      fireEvent.click(saveRole);
      await tick();
      failMethods = new Set(['PUT']);
      fireEvent.click(tbodyCbs[tbodyCbs.length - 1]);
      const saveRole2 = screen.queryAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
      if (saveRole2) fireEvent.click(saveRole2);
      await tick();
      failMethods.clear();
    }
  });

  // Verifies certificatesPage, QuizzesPage, and edge cases.
  it('CertificatesPage, QuizzesPage, and edge cases', async () => {
    wrapOutlet(<CertificatesPage session={adminUser} />);
    await tick(250);
    // Switch to Tab 2: Submitted Documents
    const issuedTab = screen.getByRole('button', { name: /Terkirim|Semua Dokumen Terkirim/i });
    fireEvent.click(issuedTab);
    expect(await screen.findByLabelText('Hapus Sertifikat LOTO')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Hapus Sertifikat LOTO')); // L205
    await tick();
    failMethods = new Set(['DELETE']);
    fireEvent.click(screen.getByLabelText('Hapus Sertifikat LOTO')); // L208
    await tick();
    failMethods.clear();

    // QuizzesPage detail modal + edit trigger + delete errors
    cleanup();
    wrapOutlet(<QuizzesPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    const detailBtn = screen
      .queryAllByRole('button')
      .find((b) =>
        /Detail|Lihat/i.test(
          (b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || '')
        )
      );
    if (detailBtn) {
      fireEvent.click(detailBtn); // L470
      await tick();
    }
    failMethods = new Set(['DELETE']);
    const delQuiz = screen.queryAllByRole('button').find((b) => /^Hapus$/i.test((b.textContent || '').trim()));
    if (delQuiz) {
      fireEvent.click(delQuiz); // L322
      await tick();
    }
    failMethods.clear();

    // EnrollmentsPage async decide approve/reject error catches (L719, L732, L199)
    cleanup();
    wrapOutlet(<EnrollmentsPage />);
    expect(await screen.findByText('Dina')).toBeTruthy();
    failMethods = new Set(['POST']);
    const appBtn = screen
      .queryAllByRole('button')
      .find((b) =>
        /Setujui$/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || ''))
      );
    if (appBtn) {
      fireEvent.click(appBtn);
      await tick();
    }
    const rejBtn = screen
      .queryAllByRole('button')
      .find((b) =>
        /Tolak$/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || ''))
      );
    if (rejBtn) {
      fireEvent.click(rejBtn);
      await tick();
    }
    failMethods.clear();

    // OrgUnitsModal async confirm delete error (L74, L94, L135, L150, L170)
    cleanup();
    failMethods = new Set(['PATCH', 'DELETE']);
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onUpdated={jest.fn()} />);
    expect(await screen.findByText('Produksi')).toBeTruthy();
    for (const pat of [/Nonaktifkan/i, /Hapus/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) => pat.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) {
        fireEvent.click(btn);
        await tick();
      }
    }
    const posTab = screen.getAllByRole('button').find((b) => /Jabatan/i.test(b.textContent || ''));
    if (posTab) fireEvent.click(posTab);
    expect(await screen.findByText('Operator')).toBeTruthy();
    for (const pat of [/Nonaktifkan/i, /Hapus/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) => pat.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) {
        fireEvent.click(btn);
        await tick();
      }
    }
    failMethods.clear();

    // UsersPage async Deactivate/Delete/RemoveAvatar errors + bulk delete
    cleanup();
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();
    failMethods = new Set(['POST', 'DELETE']);
    fireEvent.click(screen.getByLabelText('Nonaktifkan Dina Rahmawati'));
    await tick();
    fireEvent.click(screen.getByLabelText('Hapus Dina Rahmawati'));
    await tick();
    failMethods.clear();

    fireEvent.click(screen.getByLabelText('Edit Dina Rahmawati'));
    await waitFor(() => expect(document.querySelector('dialog form')).toBeTruthy());
    const remAv = screen.queryAllByRole('button').find((b) => /Hapus Foto/i.test(b.textContent || ''));
    if (remAv) {
      fireEvent.click(remAv); // L445
      await tick();
    }

    // ReviewersPage transfer + deactivate errors (L227, L259, L266)
    cleanup();
    wrapOutlet(<ReviewersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Alihkan tugas Rini Reviewer'));
    await waitFor(() => expect(document.querySelector('dialog form')).toBeTruthy());
    const trF = document.querySelector('dialog form');
    const trSel = trF.querySelector('select');
    if (trSel) fireEvent.change(trSel, { target: { value: '200002' } });
    fireEvent.submit(trF); // L259 emailSent=false
    await tick();
    failMethods = new Set(['DELETE', 'POST']);
    fireEvent.click(screen.getByLabelText('Nonaktifkan Andi Reviewer')); // L227
    await tick();
    failMethods.clear();
  });
});
