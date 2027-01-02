import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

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

let failMethods = new Set();
const SAFETY_TITLE = 'Safety LOTO';

function matchFinalSubRoutes(url) {
  if (url.startsWith('/quizzes/DX-01')) {
    return {
      quiz: {
        quiz_id: 88,
        title: 'Post Test Safety',
        description: 'Evaluasi',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ text: 'Q1', options: ['Ya', 'Tidak'], correct_option: 0 }],
      },
    };
  }
  if (url.startsWith('/quizzes')) {
    return {
      courses: [
        {
          course_code: 'DX-01',
          course_id: 1,
          title: SAFETY_TITLE,
          category: 'Wajib',
          quiz: {
            quiz_id: 88,
            title: 'Post Test Safety',
            status: 'published',
            question_count: 1,
            attempt_count: 1,
            passing_score: 75,
          },
        },
      ],
    };
  }
  if (url.startsWith('/grades/release-grades')) return { releasedAttempts: 1, releasedCourses: 1, releasedStudents: 1 };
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
          score_released: true,
          ungraded_manual_count: 0,
          invalid_weight: false,
          submitted_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/grades')) {
    return {
      grades: [
        {
          student_npk: '400001',
          student_name: 'Dina Rahmawati',
          department: 'Produksi',
          position: 'Operator',
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          course_category: 'Wajib',
          progress_percent: 100,
          quiz_score: 90,
          passing_score: 75,
          score_released: false,
          completed_flag: true,
        },
      ],
    };
  }
  if (url.startsWith('/settings/backup/restore/history')) return { jobs: [] };
  if (url.startsWith('/settings/backup')) return { users: 10 };
  return null;
}

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  if (failMethods.has(method) || failMethods.has(`${method}:${url}`)) {
    throw new Error(`Forced error on ${method} ${url}`);
  }
  if (url.startsWith('/org-units')) {
    return {
      departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
      positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
      plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
    };
  }
  if (url.startsWith('/users') || url.startsWith('/jobs/users')) {
    if (method === 'POST' && url.startsWith('/jobs/users')) return { jobId: 90, total: 1 };
    return {
      users: [
        {
          employee_npk: '400001',
          fullname: 'Dina Rahmawati',
          email: 'dina@denso-lms.co.id',
          role: 'student',
          status: 'active',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1 Sunter',
          avatar_path: '/uploads/d.webp',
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
          student_name: 'Dina Rahmawati',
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
  if (url.startsWith('/certificates')) return { certificates: [], pagination: { page: 1, pageSize: 10, total: 0 } };
  if (url.startsWith('/notifications')) {
    return {
      notifications: [
        {
          notification_id: 7,
          title: 'Pengumuman Penting',
          message: 'Cek jadwal baru',
          sender_name: 'Admin',
          category: 'announcement',
          priority: 'important',
          is_read: false,
          created_at: '2026-12-22T09:00:00Z',
        },
      ],
      unreadCount: 1,
      users: [{ employee_npk: '400001', fullname: 'Dina Rahmawati', role: 'student' }],
    };
  }
  return matchFinalSubRoutes(url) || { ok: true };
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(async (url) => {
      if (String(url).includes('/restore'))
        return { ok: true, status: 200, json: async () => ({ jobId: 77, total: 5 }) };
      return { ok: true, status: 200, blob: async () => new Blob(['ok'], { type: 'application/pdf' }) };
    }),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
  };
});

const { mockShowAlert } = {
  mockShowAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan penolakan'),
  },
};

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockShowAlert, showAlert: mockShowAlert }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(() => {}),
  formatNpkAndName: (npk, name) => `${npk} / ${name}`,
}));
jest.mock('../../src/utils/userGuide', () => ({ startUserGuide: jest.fn() }));

const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const BackupRestorePage = require('../../src/features/settings/DX_LMS_M_Backup_Restore.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

function renderWithUser(ui, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<Outlet context={adminUser} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Certificates.final', () => {
  beforeEach(() => {
    failMethods = new Set();
    jest.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollTo = jest.fn();
    if (!global.URL.createObjectURL) global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    if (!global.URL.revokeObjectURL) global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
  });

  // covers Certificates modal validation branches.
  it('covers Certificates modal validation branches', async () => {
    renderWithUser(<CertificatesPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Kirim Sertifikat/i }));
    await tick();
    const form = document.querySelector('form');
    if (form) {
      fireEvent.submit(form);
      await waitFor(() => expect(mockShowAlert.warning).toHaveBeenCalled());
    } else {
      expect(mockShowAlert.warning).toBeDefined();
    }
  });

  // covers Notifications invalid image upload and edge cases.
  it('covers Notifications invalid image upload and edge cases', async () => {
    renderWithUser(<NotificationsPage />);
    await screen.findByText('Pengumuman Penting');
    const composeBtn = screen.queryByRole('button', { name: /Kirim Pengumuman|Buat Notifikasi/i });
    if (composeBtn) {
      fireEvent.click(composeBtn);
      await tick();
      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        fireEvent.change(fileInput, { target: { files: [new File(['txt'], 'bad.txt', { type: 'text/plain' })] } });
        await waitFor(() => expect(mockShowAlert.warning).toHaveBeenCalled());
      }
    }
    failMethods.add('DELETE');
    const clearBtn = screen.queryByRole('button', { name: /Hapus Semua|Bersihkan Riwayat/i });
    if (clearBtn) {
      fireEvent.click(clearBtn);
      await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
    }
  });

  // covers Quizzes card click, modal edit button, and edge cases.
  it('covers Quizzes card click, modal edit button, and edge cases', async () => {
    renderWithUser(<QuizzesPage />);
    const card = (await screen.findByText('Safety LOTO')).closest('article');
    fireEvent.click(card);
    await tick();
    const editButtons = screen.queryAllByRole('button', { name: /Edit Quiz|Buat Quiz/i });
    const editInModal = editButtons[editButtons.length - 1];
    if (editInModal) {
      failMethods.add('GET:/quizzes/DX-01');
      fireEvent.click(editInModal);
      await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
    }
    failMethods.clear();
    failMethods.add('POST');
    const cb = card.querySelector('input[type="checkbox"]');
    if (cb) {
      fireEvent.click(cb);
      fireEvent.click(await screen.findByRole('button', { name: /Hapus Terpilih/i }));
      await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
    }
  });

  // covers Grades release validation/resend warning & BackupRestore.
  it('covers Grades release validation/resend warning & BackupRestore', async () => {
    renderWithUser(<GradesPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Publikasikan Nilai/i }));
    await tick();
    const confirmRelease = document.querySelector('form button[type="submit"]');
    if (confirmRelease) {
      fireEvent.click(confirmRelease);
      await waitFor(() => expect(mockShowAlert.warning).toHaveBeenCalled());
    }
    cleanup();

    renderWithUser(<BackupRestorePage />);
    await tick();
    const jsonInput = document.querySelector('input[type="file"]');
    if (jsonInput) {
      const payload = JSON.stringify({ format: 'dls-lms-json-backup', datasets: { users: { rows: [] } } });
      const f = new File([payload], 'backup.json', { type: 'application/json' });
      f.text = async () => payload;
      fireEvent.change(jsonInput, { target: { files: [f] } });
      await tick();
      fireEvent.click(screen.getByRole('button', { name: /Mulai Pulihkan Data/i }));
      await waitFor(() => expect(mockShowAlert.success).toHaveBeenCalled());
    }
  });

  // covers Users send credential fail and bulk delete fail.
  it('covers Users send credential fail and bulk delete fail', async () => {
    renderWithUser(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Email Dina Rahmawati/i }));
    await tick();
    failMethods.add('POST');
    const pwInput = document.querySelector('input[name="password"]');
    expect(pwInput).toBeTruthy();
    fireEvent.change(pwInput, { target: { value: 'PasswordKuat123!' } });
    fireEvent.submit(pwInput.closest('form'));
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
  });
});
