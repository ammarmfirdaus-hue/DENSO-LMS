import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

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

let failRules = new Set();
let mock_fetchFail = false;
let reviewerTransferEmailSent = false;

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  for (const r of failRules) {
    if (url.includes(r) || method === r) throw new Error(`Forced error ${method} ${url}`);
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
          fullname: 'Dina Rahmawati',
          email: 'dina@denso-lms.co.id',
          role: 'student',
          status: 'active',
          department: 'Produksi',
          position: 'Operator',
          plant: 'Plant 1 Sunter',
          avatar_path: '/uploads/d.webp',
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
  if (url.startsWith('/courses/next-code')) return { code: 'DX-NEW-099' };
  if (url.startsWith('/material-workflow/reviewers'))
    return { reviewers: [{ employee_npk: '200002', fullname: 'Andi Reviewer', email: 'andi@denso-lms.co.id' }] };
  if (url.startsWith('/material-workflow/trainers'))
    return { trainers: [{ employee_npk: '300001', fullname: 'Budi Teacher' }] };
  if (url.startsWith('/jobs/users')) return { jobId: 91, total: 1 };
  if (url.startsWith('/settings/api')) {
    if (method === 'POST') return { ok: true };
    return {
      apiBaseUrl: 'http://127.0.0.1:3001/api/v1',
      studentSync: {
        configured: true,
        running: true,
        enabled: true,
        intervalMs: 30000,
        host: '127.0.0.1',
        database: 'dls_student',
      },
    };
  }
  if (url.includes('/transfer-review-tasks')) return { message: 'Dialihkan', emailSent: reviewerTransferEmailSent };
  if (url.startsWith('/reviewers')) {
    return {
      reviewers: [
        {
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          email: 'rini@denso-lms.co.id',
          status: 'active',
          active_reviews: 2,
        },
        {
          employee_npk: '200002',
          fullname: 'Andi Reviewer',
          email: 'andi@denso-lms.co.id',
          status: 'active',
          active_reviews: 0,
        },
      ],
    };
  }
  if (url.startsWith('/settings/backup')) return { tables: [{ key: 'users', label: 'Users', count: 10 }], history: [] };
  return { ok: true };
});

const { mockAlert } = {
  mockAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan'),
  },
};

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(() => {
      if (mock_fetchFail)
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Backup failed' } }) };
      return { ok: true, status: 200, blob: async () => ({ size: 128 }) };
    }),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockAlert, showAlert: mockAlert }));
jest.mock('../../src/utils/userGuide', () => ({ startUserGuide: jest.fn() }));

const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const SettingsApiPage = require('../../src/features/settings/DX_LMS_M_Settings_Api.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

function renderWithUser(ui, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Outlet context={adminUser} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Backup', () => {
  beforeEach(() => {
    failRules = new Set();
    mock_fetchFail = false;
    jest.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollTo = jest.fn();
    global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = jest.fn();
    HTMLAnchorElement.prototype.click = jest.fn();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
  });

  // covers Users sendEmail queued update, update error, and edge cases.
  it('covers Users sendEmail queued update, update error, and edge cases', async () => {
    renderWithUser(<UsersPage />);
    await screen.findByText('Dina Rahmawati');
    fireEvent.click(screen.getByRole('button', { name: /Edit Dina Rahmawati/i }));
    const editForm = await waitFor(() => {
      const f = document.getElementById('edit-user-account-form');
      if (!f) throw new Error('wait editForm');
      return f;
    });
    const sendCb = editForm.querySelector('input[name="sendEmail"]');
    if (!sendCb.checked) fireEvent.click(sendCb);
    fireEvent.change(editForm.querySelector('input[name="password"]'), { target: { value: 'PasswordKuat123!' } });
    fireEvent.submit(editForm);
    await waitFor(() => {
      expect(mockAlert.error.mock.calls).toEqual([]);
      expect(mockAlert.success).toHaveBeenCalled();
    });
    await waitFor(() => expect(document.getElementById('edit-user-account-form')).toBeFalsy());
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit Dina Rahmawati/i }).disabled).toBe(false));

    cleanup();
    renderWithUser(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Edit Dina Rahmawati/i }));
    const editForm2 = await waitFor(() => {
      const f = document.getElementById('edit-user-account-form');
      if (!f) throw new Error('wait editForm2');
      return f;
    });
    failRules.add('PUT');
    fireEvent.submit(editForm2);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: /^Batal$/i }));

    mockAlert.error.mockClear();
    failRules.add('POST');
    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan Dina Rahmawati/i }));
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers BackupPage success history (L131/133) and edge cases.
  it('covers BackupPage success history (L131/133) and edge cases', async () => {
    renderWithUser(<BackupPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Pilih Semua/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Unduh.*Data/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    cleanup();

    renderWithUser(<SettingsApiPage />);
    const syncBtn = await screen.findByRole('button', { name: /Sinkronkan Sekarang/i });
    await waitFor(() => expect(syncBtn.disabled).toBe(false));
    mockAlert.success.mockClear();
    fireEvent.click(syncBtn);
    await waitFor(() => {
      expect(mockAlert.error.mock.calls).toEqual([]);
      expect(mockAlert.success).toHaveBeenCalled();
    });

    failRules.add('/student-sync');
    mockAlert.error.mockClear();
    await waitFor(() => expect(syncBtn.disabled).toBe(false));
    fireEvent.click(syncBtn);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    cleanup();

    failRules.clear();
    reviewerTransferEmailSent = false;
    renderWithUser(<ReviewersPage />);
    const openTransfer = async (nameRegex) => {
      await new Promise((r) => setTimeout(r, 350));
      const btn = await waitFor(() => {
        const b = screen.getByRole('button', { name: nameRegex });
        if (b.disabled) throw new Error('btn busy');
        return b;
      });
      fireEvent.click(btn);
      const s = await waitFor(() => {
        const el = document.querySelector('input[name="targetReviewerNpk"]');
        if (!el) throw new Error('wait sel');
        return el;
      });
      s.value = '200002';
      fireEvent.submit(s.closest('form'));
    };

    await openTransfer(/Alihkan tugas Rini Reviewer/i);
    await waitFor(() => expect(mockAlert.warning).toHaveBeenCalled());
    reviewerTransferEmailSent = true;
    mockAlert.success.mockClear();
    await openTransfer(/Alihkan tugas Rini Reviewer/i);
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());

    failRules.add('POST');
    mockAlert.error.mockClear();
    await openTransfer(/Alihkan tugas Rini Reviewer/i);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    const cancelBtn = screen.queryByRole('button', { name: /^Batal$/i });
    if (cancelBtn) fireEvent.click(cancelBtn);

    mockAlert.error.mockClear();
    const deleteAndiBtn = await waitFor(() => {
      const b = screen.getByRole('button', { name: /Hapus Andi Reviewer/i });
      if (b.disabled) throw new Error('delete btn busy');
      return b;
    });
    fireEvent.click(deleteAndiBtn);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers CourseBuilderSessionsCard accordion and edge cases.
  it('covers CourseBuilderSessionsCard accordion and edge cases', async () => {
    const firstMaterialTitle = 'Materi Pertama';
    localStorage.setItem(
      'dls_draft_create_course_v3',
      JSON.stringify({
        courseCode: 'DX-TREE-01',
        title: 'Tree Connector Test Course',
        category: 'Wajib',
        targetDivision: 'Produksi',
        trainerNpk: '300001',
        description: 'Testing hierarchy',
        enrollmentScope: 'all',
        targetStudentNpks: [],
        targetStudentBulkText: '',
        publishMode: 'draft',
        reviewerEmail: '',
        reviewComment: '',
        sessions: [
          {
            key: 's-pre',
            title: 'Pretest Awal',
            sessionCategory: 'pretest',
            status: 'active',
            hasQuiz: true,
            materials: [],
            quiz: {
              title: 'Pretest',
              passingScore: 75,
              maxTabViolations: 3,
              questions: [
                { questionType: 'pg', text: 'Soal 1?', options: ['Ya', 'Tidak'], correctOption: 0, points: 100 },
              ],
            },
          },
          {
            key: 's-mod',
            title: 'Modul Inti LOTO',
            sessionCategory: 'modul',
            status: 'active',
            hasQuiz: false,
            materials: [
              {
                key: 'm1',
                title: firstMaterialTitle,
                type: 'text',
                minReadMinutes: 2,
                content: '<p>Paragraf <strong>pertama</strong></p>',
              },
              {
                key: 'm2',
                title: 'Materi Kedua',
                type: 'link',
                minReadMinutes: 0,
                content: 'https://denso-lms.co.id/sop',
              },
            ],
            quiz: { title: 'Quiz Modul', passingScore: 75, maxTabViolations: 3, questions: [] },
          },
          {
            key: 's-post',
            title: 'Post Test Evaluasi',
            sessionCategory: 'posttest',
            status: 'draft',
            hasQuiz: true,
            materials: [],
            quiz: { title: 'Post Test', passingScore: 75, maxTabViolations: 3, questions: [] },
          },
        ],
      })
    );

    renderWithUser(<CreateCoursePage />);
    expect(await screen.findByText(firstMaterialTitle)).toBeTruthy();
    expect(screen.getByText('Paragraf pertama')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Turunkan urutan Materi Pertama/i }));
    fireEvent.click(screen.getByRole('button', { name: /Naikkan urutan Materi Pertama/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tutup Semua/i }));
    expect(screen.queryByText(firstMaterialTitle)).toBeNull();
    await new Promise((r) => setTimeout(r, 320));
    fireEvent.click(screen.getByRole('button', { name: /Buka Semua/i }));
    expect(screen.getByText(firstMaterialTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan konten Modul Inti LOTO/i }));
    expect(screen.queryByText(firstMaterialTitle)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan konten Modul Inti LOTO/i }));
    expect(screen.getByText(firstMaterialTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Aktifkan$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Atur Soal/i }));
    fireEvent.click(screen.getByRole('button', { name: /Selesai Kelola Soal/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hapus materi Materi Kedua/i }));
    expect(screen.queryByText('Materi Kedua')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Hapus sesi Post Test Evaluasi/i }));
    expect(screen.queryByText('Post Test Evaluasi')).toBeNull();
  });
});
