import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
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

const mock_apiMock = jest.fn(async (url) => {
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
          plant: 'Plant 1 Sunter',
        },
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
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
          active_reviews: 0,
        },
      ],
    };
  }
  if (url.startsWith('/courses') || url.startsWith('/dashboard/courses')) {
    return {
      courses: [
        {
          course_id: 1,
          course_code: 'DX-01',
          title: 'Safety LOTO',
          category: 'Wajib',
          review_status: 'published',
          session_count: 2,
          material_count: 3,
          assigned_trainer_npk: '300001',
          assigned_trainer_name: 'Raka',
        },
      ],
    };
  }
  if (url.startsWith('/material-workflow/trainers')) {
    return {
      trainers: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher' }],
    };
  }
  if (url.startsWith('/enrollments')) {
    return {
      requests: [
        {
          request_id: 1,
          student_npk: '400001',
          student_name: 'Dina',
          course_code: 'DX-01',
          course_title: 'Safety',
          status: 'pending',
          source: 'student',
        },
      ],
      courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety' }],
    };
  }
  if (url.startsWith('/notifications')) {
    return {
      notifications: [
        {
          notification_id: 1,
          title: 'Info',
          message: 'Pesan',
          category: 'general',
          priority: 'normal',
          created_at: '2026-12-22T10:00:00Z',
          audience_role: 'student',
        },
      ],
      recipients: [{ npk: '400001', fullname: 'Dina', role: 'student', email: 'dina@denso-lms.co.id' }],
    };
  }
  if (url.startsWith('/forum')) {
    return {
      courses: [
        {
          course_code: 'DX-01',
          course_title: 'Safety',
          session_code: 'S1',
          session_title: 'Sesi 1',
          threads_count: 2,
          unanswered_count: 1,
          locked_count: 0,
          is_open: true,
        },
      ],
      sessions: [],
      threads: [],
    };
  }
  if (url.startsWith('/quizzes')) {
    return {
      courses: [{ course_code: 'DX-01', title: 'Safety', has_quiz: true, question_count: 5 }],
      quizzes: [
        {
          quiz_id: 1,
          course_code: 'DX-01',
          title: 'Post Test Safety',
          status: 'published',
          passing_score: 75,
          question_count: 5,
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
      course_title: 'Safety',
      category: 'Wajib',
      progress: 100,
      quiz_score: 90,
      score: 92,
      enrollment_status: 'completed',
      ready_for_release: true,
      pending_release_attempts: 1,
      total_attempts: 1,
    };
    return { rows: [item], grades: [item] };
  }
  if (url.startsWith('/certificates/eligible-students')) {
    return {
      items: [
        {
          student_id: 1,
          student_npk: '400001',
          student_name: DINA_NAME,
          department: 'Produksi',
          completed_courses_count: 1,
          certificates_count: 0,
          pending_courses_count: 1,
          courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety' }],
        },
      ],
    };
  }
  if (url.startsWith('/certificates')) return { items: [] };
  if (url.startsWith('/activity') || url.startsWith('/dashboard/activity')) {
    return {
      activities: [
        {
          activity_id: 'emp-1',
          activity_type: 'Login',
          description: 'Admin login',
          actor_name: 'Hendra',
          actor_role: 'admin',
          created_at: '2026-12-22T10:00:00Z',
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
          permissions: adminUser.permissions,
        },
        { role_key: 'teacher', display_name: 'Teacher', can_access_staff_portal: true, permissions: ['courses.view'] },
      ],
      catalog: [
        {
          key: 'courses.view',
          category: 'courses',
          categoryLabel: 'Course',
          label: 'Lihat Course',
          description: 'Desc',
          riskLevel: 'low',
        },
      ],
      presets: [],
    };
  }
  return { jobs: [], events: [], ok: true };
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: () => null,
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(async () => ({ ok: true, json: async () => ({}) })),
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const ActivityPage = require('../../src/features/activity/DX_LMS_T_Activity.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const CreateUserPage = require('../../src/features/users/DX_LMS_M_User_Create.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const AppLayout = require('../../src/layouts/AppLayout.jsx').default;

function renderWithOutlet(element) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={adminUser} />}>
          <Route index element={element} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

function clickButtonsMatching(pattern) {
  for (const btn of screen.queryAllByRole('button')) {
    if (pattern.test(btn.textContent || '')) {
      fireEvent.click(btn);
    }
  }
}

describe('feature pages and modals', () => {
  beforeEach(() => {
    mock_apiMock.mockClear();
    globalThis.Element.prototype.scrollTo = jest.fn();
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

  // Verifies exercises UsersPage filters, Create modal, and OrgUnits button.
  it('exercises UsersPage filters, Create modal, and OrgUnits button', async () => {
    renderWithOutlet(<UsersPage />);
    expect(await screen.findByText(DINA_NAME)).toBeTruthy();
    for (const input of document.querySelectorAll('input[type="search"], input[placeholder*="Cari"]')) {
      fireEvent.change(input, { target: { value: 'Dina' } });
    }
    clickButtonsMatching(/Tambah Pengguna|Kelola Departemen|Semua|Student/i);
  });

  // Verifies exercises ReviewersPage, EnrollmentsPage, and edge cases.
  it('exercises ReviewersPage, EnrollmentsPage, and edge cases', async () => {
    renderWithOutlet(<ReviewersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();
    clickButtonsMatching(/Tambah Reviewer|Aktif/i);

    cleanup();
    renderWithOutlet(<EnrollmentsPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
    clickButtonsMatching(/Menunggu|Disetujui|Semua/i);

    cleanup();
    renderWithOutlet(<CertificatesPage session={adminUser} />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
    clickButtonsMatching(/Kirim|Dokumen Terbit|Riwayat/i);
  });

  // Verifies exercises Notifications, Courses, and edge cases.
  it('exercises Notifications, Courses, and edge cases', async () => {
    renderWithOutlet(<NotificationsPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
    clickButtonsMatching(/Kirim Notifikasi|Belum dibaca|Penting/i);

    cleanup();
    renderWithOutlet(<CoursesPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    clickButtonsMatching(/Mandatory|Opsional|Semua/i);

    cleanup();
    renderWithOutlet(<GradesPage />);
    expect(await screen.findByText(DINA_NAME)).toBeTruthy();
    clickButtonsMatching(/Rilis Nilai|Ekspor|Semua/i);

    cleanup();
    renderWithOutlet(<ForumPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));

    cleanup();
    renderWithOutlet(<QuizzesPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
  });

  // Verifies exercises RoleAccess, Activity, and edge cases.
  it('exercises RoleAccess, Activity, and edge cases', async () => {
    renderWithOutlet(<RoleAccessPage />);
    expect(await screen.findByText('Lihat Course')).toBeTruthy();
    const permSearch = document.querySelector('input[type="search"], input[placeholder*="Cari"]');
    if (permSearch) fireEvent.change(permSearch, { target: { value: 'Course' } });

    cleanup();
    renderWithOutlet(<ActivityPage />);
    expect(await screen.findByRole('button', { name: 'Tampilkan Isi' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan Isi' }));
    expect(await screen.findByText('Admin login')).toBeTruthy();

    cleanup();
    renderWithOutlet(<CreateCoursePage />);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    fireEvent.submit(document.querySelector('form'));

    cleanup();
    renderWithOutlet(<CreateUserPage />);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    fireEvent.submit(document.querySelector('form'));

    cleanup();
    render(
      <SubmitMaterialModal
        initialCourseId={1}
        initialSessionId={1}
        initialCourseTitle="Safety LOTO"
        initialSessionTitle="Sesi 1"
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />
    );
    expect(await screen.findByText(/Simpan & Selesai/i)).toBeTruthy();
    const titleInput = document.querySelector('input[placeholder*="Contoh:"]');
    if (titleInput) fireEvent.change(titleInput, { target: { value: 'Materi Uji' } });
    const editorArea = document.querySelector('textarea[aria-label="Editor"]');
    if (editorArea) fireEvent.change(editorArea, { target: { value: '<p>Isi materi</p>' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());

    cleanup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<AppLayout user={adminUser} onLogout={jest.fn()} onUserUpdated={jest.fn()} />}>
            <Route index element={<div>Konten</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Konten')).toBeTruthy();
  });
});
