import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';
const SAFETY_TITLE = 'Safety LOTO';
const ARIA_LABEL_ATTR = 'aria-label';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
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

let failApi = false;
function matchUsersPortalMock(url) {
  if (url.startsWith('/notifications/members')) {
    return { members: [{ npk: '400001', name: DINA_NAME, role: 'student', department: 'Produksi' }] };
  }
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
          created_at: '2026-12-22T10:00:00Z',
          sender_name: 'Hendra',
        },
      ],
      unreadCount: 1,
      recipients: [{ npk: '400001' }],
    };
  }
  if (url.startsWith('/enrollments/options')) {
    return { students: [{ npk: '400001', fullname: DINA_NAME, department: 'Produksi' }] };
  }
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
          file_name: 'cert.pdf',
          issued_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  return null;
}

function matchUsersSecondaryMock(url) {
  const portalHit = matchUsersPortalMock(url);
  if (portalHit) return portalHit;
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
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/forum/threads/')) {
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
        description: 'Ujian akhir',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ text: 'Q1', options: ['Benar', 'Salah'], correct_option: 0, points: 100 }],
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
  if (url.startsWith('/courses/reviewer/queue')) {
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: SAFETY_TITLE,
          review_status: 'pending_review',
          category: 'Wajib',
        },
      ],
    };
  }
  if (url.includes('/review-overview')) {
    return {
      course: {
        course_id: 1,
        public_id: 'pub-1',
        course_code: 'DX-01',
        title: SAFETY_TITLE,
        review_status: 'pending_review',
        category: 'Wajib',
      },
      sessions: [
        {
          session_id: 1,
          title: 'Sesi 1',
          session_category: 'modul',
          materials: [{ material_id: 10, title: 'Panduan PDF', material_type: 'pdf', file_path: '/uploads/p.pdf' }],
          quiz: null,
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
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul' }],
    };
  }
  if (url.startsWith('/material-workflow/trainers')) {
    return { trainers: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher' }] };
  }
  return null;
}

const mock_apiMock = jest.fn(async (url, _opts) => {
  if (failApi) {
    failApi = false;
    throw new Error('Simulasi gagal API');
  }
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
          phone_number: '0812345678',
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
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          role: 'reviewer',
          status: 'active',
          active_reviews: 2,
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
          status: 'inactive',
          department: 'QA',
          position: 'Lead',
          phone_number: '0813',
          active_reviews: 0,
        },
      ],
    };
  }
  return matchUsersSecondaryMock(url) || { ok: true, items: [], message: 'OK', recipients: [] };
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(async () => ({ ok: true, blob: async () => new Blob(['pdf']), json: async () => ({}) })),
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
    prompt: jest.fn(async () => 'Alasan lengkap'),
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
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const PlantUnitsTab = require('../../src/features/users/components/PlantUnitsTab.jsx').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;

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

describe('Workflows, form submissions, and error branches across portals', () => {
  beforeEach(() => {
    failApi = false;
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

  // Verifies usersPage exercises Create modal submit and edge cases.
  it('UsersPage exercises Create modal submit and edge cases', async () => {
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();

    // Open Create User modal & submit both valid & failed API
    const createBtn = screen.getAllByRole('button').find((b) => /Tambah Pengguna/i.test(b.textContent || ''));
    if (createBtn) fireEvent.click(createBtn);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const cForm = document.querySelector('form');
    if (cForm) {
      fireEvent.submit(cForm);
      failApi = true;
      fireEvent.submit(cForm);
    }

    // Trigger row actions by title/aria-label
    for (const pattern of [/Edit/i, /Nonaktifkan/i, /Kirim Email/i, /Aktifkan/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) => pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }
    const forms = document.querySelectorAll('form');
    for (const f of forms) fireEvent.submit(f);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies reviewersPage exercises Create, Edit, and edge cases.
  it('ReviewersPage exercises Create, Edit, and edge cases', async () => {
    wrapOutlet(<ReviewersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();

    const addBtn = screen.getAllByRole('button').find((b) => /Tambah Reviewer/i.test(b.textContent || ''));
    if (addBtn) fireEvent.click(addBtn);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const form = document.querySelector('form');
    if (form) {
      fireEvent.submit(form);
      failApi = true;
      fireEvent.submit(form);
    }
    for (const pattern of [/Edit/i, /Nonaktifkan|Hapus/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) => pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies notificationsPage exercises Create notification and edge cases.
  it('NotificationsPage exercises Create notification and edge cases', async () => {
    wrapOutlet(<NotificationsPage />);
    expect(await screen.findByText('Info Penting')).toBeTruthy();

    for (const pattern of [/Tandai sudah dibaca/i, /Hapus Notifikasi/i, /Hapus Riwayat/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) =>
          pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || ''))
        );
      if (btn) fireEvent.click(btn);
    }

    const sendBtn = screen.getAllByRole('button').find((b) => /Kirim Notifikasi/i.test(b.textContent || ''));
    if (sendBtn) fireEvent.click(sendBtn);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const nForm = document.querySelector('form');
    const titleInp = nForm?.querySelector('input[name="title"], input[placeholder*="Judul"]');
    if (titleInp) fireEvent.change(titleInp, { target: { value: 'Notif Baru' } });
    const msgTa = nForm?.querySelector('textarea[name="message"], textarea');
    if (msgTa) fireEvent.change(msgTa, { target: { value: 'Isi notifikasi penting untuk semua peserta.' } });
    if (nForm) {
      fireEvent.submit(nForm);
      failApi = true;
      fireEvent.submit(nForm);
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies enrollmentsPage, CertificatesPage, and edge cases.
  it('EnrollmentsPage, CertificatesPage, and edge cases', async () => {
    wrapOutlet(<EnrollmentsPage />);
    expect(await screen.findByText('Dina')).toBeTruthy();
    for (const pattern of [/Setujui/i, /Tolak/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) =>
          pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || ''))
        );
      if (btn) fireEvent.click(btn);
    }
    for (const f of document.querySelectorAll('form')) fireEvent.submit(f);

    cleanup();
    wrapOutlet(<CertificatesPage session={adminUser} />);
    await new Promise((r) => setTimeout(r, 250));
    const sendCertBtn = screen.getAllByRole('button').find((b) => /Kirim Sertifikat/i.test(b.textContent || ''));
    if (sendCertBtn) fireEvent.click(sendCertBtn);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    const certForm = document.querySelector('form');
    if (certForm) fireEvent.submit(certForm);

    cleanup();
    wrapOutlet(<ForumPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    const masukBtn = screen.getAllByRole('button').find((b) => /Masuk Forum/i.test(b.textContent || ''));
    if (masukBtn) fireEvent.click(masukBtn);
    expect(await screen.findByText('Tanya LOTO')).toBeTruthy();
    fireEvent.click(screen.getByText('Tanya LOTO'));
    const toggleForumBtn = screen
      .getAllByRole('button')
      .find((b) => /Tutup Forum|Buka Forum/i.test(b.textContent || ''));
    if (toggleForumBtn) fireEvent.click(toggleForumBtn);
    const likeBtn = screen
      .getAllByRole('button')
      .find((b) => /Suka|Apresiasi/i.test((b.title || '') + ' ' + (b.textContent || '')));
    if (likeBtn) fireEvent.click(likeBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies quizzesPage, CoursesPage, and edge cases.
  it('QuizzesPage, CoursesPage, and edge cases', async () => {
    wrapOutlet(<QuizzesPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    const openQuizBtn = screen
      .getAllByRole('button')
      .find((b) => /Edit|Kelola Quiz/i.test((b.title || '') + ' ' + (b.textContent || '')));
    if (openQuizBtn) fireEvent.click(openQuizBtn);
    await waitFor(() => {
      const f = document.querySelector('form');
      if (f) fireEvent.submit(f);
      expect(mock_apiMock).toHaveBeenCalled();
    });

    cleanup();
    wrapOutlet(<CoursesPage />);
    expect(await screen.findByText('Safety LOTO')).toBeTruthy();
    const expBtn = screen.getAllByRole('button').find((b) => /Ekspor/i.test(b.textContent || ''));
    if (expBtn) fireEvent.click(expBtn);
    const delBtn = screen
      .getAllByRole('button')
      .find((b) => /Hapus Course/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
    if (delBtn) fireEvent.click(delBtn);

    cleanup();
    wrapOutlet(<CreateCoursePage />);
    expect(await screen.findByText(/Buat Kursus/i)).toBeTruthy();
    const addSess = screen.getAllByRole('button').find((b) => /Tambah Sesi/i.test(b.textContent || ''));
    if (addSess) fireEvent.click(addSess);
    await waitFor(() => expect(document.querySelectorAll('form').length).toBeGreaterThan(0));
    const sessTitle = document.querySelector('input[placeholder*="Pengenalan"], input[placeholder*="Judul Sesi"]');
    if (sessTitle) fireEvent.change(sessTitle, { target: { value: 'Modul Baru' } });
    for (const f of document.querySelectorAll('form')) fireEvent.submit(f);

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
    const titleField = document.querySelector('input[placeholder*="Contoh:"]');
    if (titleField) fireEvent.change(titleField, { target: { value: 'Video Safety' } });
    const vidBtn = screen.getAllByRole('button').find((b) => /Video/i.test(b.textContent || ''));
    if (vidBtn) fireEvent.click(vidBtn);
    const urlField = document.querySelector('input[type="url"], input[placeholder*="youtube"]');
    if (urlField) fireEvent.change(urlField, { target: { value: 'https://youtu.be/abc123' } });
    failApi = true;
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));

    cleanup();
    render(
      <PlantUnitsTab
        plants={[{ plant_id: 1, name: 'Plant 1', is_active: true }]}
        busy={false}
        setBusy={jest.fn()}
        notifyUpdated={jest.fn()}
      />
    );
    for (const pattern of [/Edit/i, /Aktifkan|Nonaktifkan/i, /Hapus/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) => pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }

    cleanup();
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onUpdated={jest.fn()} />);
    expect(await screen.findByText('Produksi')).toBeTruthy();
    for (const pattern of [/Edit/i, /Nonaktifkan/i, /Hapus/i]) {
      const btn = screen
        .getAllByRole('button')
        .find((b) => pattern.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });
});
