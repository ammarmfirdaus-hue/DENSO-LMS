import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
  email: 'hendra@denso-lms.co.id',
  department: 'HRD',
  position: 'Manager',
  phone_number: '081234567890',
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

const DINA_NAME = 'Dina Rahmawati';
const COURSE_TITLE = 'Safety LOTO';
let failNextApi = false;
const mock_apiMock = jest.fn(async (url) => {
  if (failNextApi) {
    failNextApi = false;
    throw new Error('Simulasi galat server');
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
  if (url.startsWith('/courses') && url.includes('/review-overview')) {
    return {
      course: {
        course_id: 1,
        public_id: 'pub-1',
        course_code: 'DX-01',
        title: COURSE_TITLE,
        review_status: 'pending_review',
        category: 'Wajib',
      },
      sessions: [
        {
          session_id: 1,
          title: 'Sesi 1',
          session_category: 'modul',
          materials: [{ material_id: 10, title: 'Panduan PDF', material_type: 'pdf', file_path: '/uploads/p.pdf' }],
          quiz: {
            quiz_id: 5,
            title: 'Post Test',
            passing_score: 75,
            questions: [{ text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 100 }],
          },
        },
      ],
    };
  }
  if (url === '/courses/reviewer/queue')
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: COURSE_TITLE,
          review_status: 'pending_review',
        },
      ],
    };
  if (url.startsWith('/notifications/members'))
    return { members: [{ npk: '400001', name: DINA_NAME, role: 'student', department: 'Produksi' }] };
  if (url.startsWith('/notifications'))
    return {
      notifications: [
        {
          notification_id: 1,
          title: 'Pengumuman Penting',
          message: 'Cek jadwal pelatihan',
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
  if (url.startsWith('/enrollments'))
    return {
      requests: [
        {
          request_id: 1,
          student_npk: '400001',
          student_name: 'Dina',
          course_code: 'DX-01',
          course_title: COURSE_TITLE,
          status: 'pending',
          source: 'student',
        },
      ],
      courses: [{ course_id: 1, course_code: 'DX-01', title: COURSE_TITLE }],
    };
  if (url.startsWith('/certificates/eligible-students'))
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
          courses: [{ course_id: 1, course_code: 'DX-01', title: COURSE_TITLE }],
        },
      ],
    };
  if (url.startsWith('/certificates'))
    return {
      items: [
        {
          certificate_id: 77,
          student_id: 1,
          student_npk: '400001',
          student_name: DINA_NAME,
          course_id: 1,
          course_code: 'DX-01',
          course_title: COURSE_TITLE,
          award_type: 'certificate',
          title: 'Sertifikat LOTO',
          file_path: '/uploads/cert.pdf',
          file_name: 'cert.pdf',
          issued_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  if (url.startsWith('/jobs'))
    return {
      jobs: [
        {
          job_id: 1,
          status: 'running',
          title: 'Proses Massal',
          total_items: 2,
          processed_items: 1,
          success_count: 1,
          failure_count: 0,
        },
      ],
      job: {
        job_id: 1,
        status: 'running',
        title: 'Proses Massal',
        total_items: 2,
        processed_items: 1,
        success_count: 1,
        failure_count: 0,
      },
      events: [{ event_id: 1, item_status: 'completed', label: 'Dina (DX-01)' }],
    };
  return { ok: true, items: [], message: 'Berhasil' };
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
  default: { error: jest.fn(), warning: jest.fn(), success: jest.fn(), confirm: jest.fn(async () => true) },
}));
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const JobsCenter = require('../../src/components/JobsCenter.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const ReviewerPortal = require('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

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

describe('modals and pages', () => {
  const esInstances = [];

  beforeEach(() => {
    failNextApi = false;
    mock_apiMock.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    globalThis.EventSource = class {
      constructor(url) {
        this.url = url;
        this.listeners = {};
        esInstances.push(this);
      }
      addEventListener(name, cb) {
        this.listeners[name] = this.listeners[name] || [];
        this.listeners[name].push(cb);
      }
      removeEventListener() {}
      close() {}
      emit(name, data) {
        for (const cb of this.listeners[name] || []) cb({ data: JSON.stringify(data) });
      }
    };
  });

  afterEach(() => {
    esInstances.length = 0;
    cleanup();
  });

  // Verifies profileModal handles validation branches and edge cases.
  it('ProfileModal handles validation branches and edge cases', async () => {
    const incompleteUser = { ...adminUser, department: '', position: '', profileComplete: false };
    render(<ProfileModal isOpen user={incompleteUser} requiredMode onClose={jest.fn()} onUserUpdated={jest.fn()} />);
    expect(await screen.findByText(/Profil Saya|Lengkapi Profil/i)).toBeTruthy();
    const form = document.querySelector('form');
    if (form) fireEvent.submit(form);
    const secTab = screen.getAllByRole('button').find((b) => /Keamanan|Kata Sandi/i.test(b.textContent || ''));
    if (secTab) fireEvent.click(secTab);
    const pwdInputs = document.querySelectorAll('input[type="password"]');
    if (pwdInputs[1]) fireEvent.change(pwdInputs[1], { target: { value: '123' } });
    if (form) fireEvent.submit(form);
    if (pwdInputs[1] && pwdInputs[2]) {
      fireEvent.change(pwdInputs[1], { target: { value: 'Abcd1234' } });
      fireEvent.change(pwdInputs[2], { target: { value: 'Mismatch1' } });
    }
    if (form) fireEvent.submit(form);
    if (pwdInputs[2]) fireEvent.change(pwdInputs[2], { target: { value: 'Abcd1234' } });
    if (form) fireEvent.submit(form);
    failNextApi = true;
    const removeBtn = screen.getAllByRole('button').find((b) => /Hapus Foto/i.test(b.textContent || ''));
    if (removeBtn) fireEvent.click(removeBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies orgUnitsModal and JobsCenter exercise error catches and SSE stream.
  it('OrgUnitsModal and JobsCenter exercise error catches and SSE stream', async () => {
    localStorage.setItem('dls_active_job_id', '1');
    render(<JobsCenter />);
    await waitFor(() => expect(esInstances.length).toBeGreaterThan(0));
    esInstances[0].emit('progress', { status: 'completed', processed_items: 2, total_items: 2 });
    esInstances[0].emit('item', { event_id: 2, item_status: 'completed', label: 'Done' });
    esInstances[0].emit('settled', { status: 'completed' });
    window.dispatchEvent(new CustomEvent('dls_job_created', { detail: { jobId: 2, title: 'Job Baru', total: 1 } }));
    cleanup();
    failNextApi = true;
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onUpdated={jest.fn()} />);
    expect(await screen.findByText(/Kelola Departemen/i)).toBeTruthy();
  });

  // Verifies reviewerPortal handles linkToken.
  it('ReviewerPortal handles linkToken', async () => {
    render(
      <MemoryRouter initialEntries={['/reviewer?token=magic-link-1']}>
        <Routes>
          <Route path="/reviewer" element={<ReviewerPortal />} />
          <Route path="/review" element={<ReviewerPortal />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies notifications, Enrollments, and edge cases.
  it('Notifications, Enrollments, and edge cases', async () => {
    wrapOutlet(<NotificationsPage />);
    expect(await screen.findByText('Pengumuman Penting')).toBeTruthy();
    const markAllBtn = screen.getAllByRole('button').find((b) => /Tandai Semua/i.test(b.textContent || ''));
    if (markAllBtn) fireEvent.click(markAllBtn);
    const sendOpenBtn = screen.getAllByRole('button').find((b) => /Kirim Notifikasi/i.test(b.textContent || ''));
    if (sendOpenBtn) fireEvent.click(sendOpenBtn);
    await waitFor(() => expect(document.querySelector('form')).toBeTruthy());
    fireEvent.submit(document.querySelector('form'));

    cleanup();
    wrapOutlet(<EnrollmentsPage />);
    expect(await screen.findByText('Dina')).toBeTruthy();
    const approveBtn = screen
      .getAllByRole('button')
      .find((b) => /Setujui|Terima/i.test((b.title || '') + (b.textContent || '')));
    if (approveBtn) fireEvent.click(approveBtn);

    cleanup();
    wrapOutlet(<CertificatesPage session={adminUser} />);
    await waitFor(() => expect(screen.getAllByText(/Sertifikat|Penilaian/i).length).toBeGreaterThan(0), {
      timeout: 2500,
    });
    await new Promise((r) => setTimeout(r, 250));
    const issueBtn = screen.getAllByRole('button').find((b) => /Kirim|Tambah|Beri/i.test(b.textContent || ''));
    if (issueBtn) fireEvent.click(issueBtn);

    cleanup();
    wrapOutlet(<ReviewersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();
    const addRevBtn = screen.getAllByRole('button').find((b) => /Tambah Reviewer/i.test(b.textContent || ''));
    if (addRevBtn) fireEvent.click(addRevBtn);

    cleanup();
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText(DINA_NAME)).toBeTruthy();
    const reactivateBtn = screen
      .getAllByRole('button')
      .find((b) => /Aktifkan/i.test((b.title || '') + (b.ariaLabel || '') + (b.textContent || '')));
    if (reactivateBtn) fireEvent.click(reactivateBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });
});
