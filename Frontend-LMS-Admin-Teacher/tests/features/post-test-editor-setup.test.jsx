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
let confirmResult = true;
let mock_importResult = {
  errors: [],
  questions: [{ questionType: 'pg', text: 'Q2', options: ['A', 'B'], correctOption: 0, points: 40 }],
  totalPoints: 40,
};
let mock_throwCompress = false;
let mock_fetchFail = false;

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
  if (url.startsWith('/jobs/users')) return { jobId: 91, total: 1 };
  if (url.startsWith('/notifications')) {
    return {
      notifications: [
        {
          notification_id: 7,
          title: 'Info Penting',
          message: 'Detail pesan',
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
  if (url.startsWith('/courses/reviewer/queue')) {
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: 'Safety LOTO',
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
        title: 'Safety LOTO',
        review_status: 'pending_review',
        reviewer_comment: '',
      },
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul', materials: [] }],
      targetStudents: [],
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
jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async (f) => {
    if (mock_throwCompress) throw new Error('Compress error');
    return f;
  }),
}));
jest.mock('../../src/features/quizzes/utils/quiz-excel', () => {
  const actual = jest.requireActual('../../src/features/quizzes/utils/quiz-excel');
  return { ...actual, parseAndValidateQuizImportFile: jest.fn(async () => mock_importResult) };
});

const {
  default: PostTestEditor,
  resolveQuizImageUrl,
} = require('../../src/features/quizzes/components/PostTestEditor.jsx');
const CreateUserPage = require('../../src/features/users/DX_LMS_M_User_Create.jsx').default;
const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const ReviewerPortalPage = require('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal.jsx').default;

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

describe('PostTestEditor.setup', () => {
  beforeEach(() => {
    failRules = new Set();
    confirmResult = true;
    mockAlert.confirm.mockImplementation(async () => confirmResult);
    mock_throwCompress = false;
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

  // covers PostTestEditor resolveQuizImageUrl and import append vs.
  it('covers PostTestEditor resolveQuizImageUrl and import append vs', async () => {
    expect(resolveQuizImageUrl('uploads/q.png')).toContain('/uploads/q.png');
    const { container } = render(
      <PostTestEditor
        value={{
          title: 'Post Test',
          questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 60 }],
        }}
        onChange={jest.fn()}
      />
    );
    const fileIn = container.querySelector('input[type="file"]');
    expect(fileIn).toBeTruthy();

    confirmResult = false;
    mock_importResult = {
      errors: [],
      questions: [{ questionType: 'pg', text: 'Q2', options: ['A', 'B'], correctOption: 0, points: 40 }],
      totalPoints: 40,
    };
    fireEvent.change(fileIn, { target: { files: [new File(['x'], 'q.xlsx')] } });
    await waitFor(() => {
      expect(mockAlert.error.mock.calls).toEqual([]);
      expect(mockAlert.success).toHaveBeenCalled();
    });

    mockAlert.success.mockClear();
    confirmResult = true;
    mock_importResult = {
      errors: [],
      questions: [{ questionType: 'pg', text: 'Q3', options: ['A', 'B'], correctOption: 0, points: 80 }],
      totalPoints: 80,
    };
    fireEvent.change(fileIn, { target: { files: [new File(['x'], 'q2.xlsx')] } });
    await waitFor(() => {
      expect(mockAlert.error.mock.calls).toEqual([]);
      expect(mockAlert.success).toHaveBeenCalled();
    });
  });

  // covers CreateUserPage queue success + error & BackupPage download.
  it('covers CreateUserPage queue success + error & BackupPage download', async () => {
    renderWithUser(<CreateUserPage />);
    const form = document.querySelector('form');
    fireEvent.change(form.querySelector('input[name="npk"]'), { target: { value: '400088' } });
    fireEvent.change(form.querySelector('input[name="fullname"]'), { target: { value: 'Sari Student' } });
    fireEvent.change(form.querySelector('input[name="email"]'), { target: { value: 'sari@denso-lms.co.id' } });
    fireEvent.change(form.querySelector('input[name="password"]'), { target: { value: 'PasswordKuat123!' } });

    failRules.add('POST');
    fireEvent.submit(form);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());

    failRules.clear();
    mockAlert.error.mockClear();
    fireEvent.submit(form);
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    cleanup();

    mock_fetchFail = true;
    mockAlert.error.mockClear();
    renderWithUser(<BackupPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Pilih Semua/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Unduh.*Data/i }));
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers Notifications compress error, toggle all, and edge cases.
  it('covers Notifications compress error, toggle all, and edge cases', async () => {
    renderWithUser(<NotificationsPage />);
    await screen.findByText('Info Penting');
    fireEvent.click(screen.getByRole('button', { name: /Buka Semua/i }));

    mock_throwCompress = true;
    fireEvent.click(screen.getByRole('button', { name: /Kirim Notifikasi/i }));
    const fileIn = document.querySelector('input[type="file"]');
    if (fileIn) {
      fireEvent.change(fileIn, { target: { files: [new File(['png'], 'pic.png', { type: 'image/png' })] } });
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }
    const cancelBtn = screen.queryByRole('button', { name: /^Batal$/i });
    if (cancelBtn) fireEvent.click(cancelBtn);

    mockAlert.error.mockClear();
    failRules.add('DELETE');
    fireEvent.click(screen.getByRole('button', { name: /Hapus notifikasi Info Penting/i }));
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());

    mockAlert.error.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Hapus Riwayat/i }));
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers ReviewerPortal invalid token and edge cases.
  it('covers ReviewerPortal invalid token and edge cases', async () => {
    failRules.add('/consume');
    failRules.add('/redeem');
    render(
      <MemoryRouter initialEntries={['/review?token=badtok']}>
        <Routes>
          <Route path="*" element={<ReviewerPortalPage />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    cleanup();

    failRules.clear();
    failRules.add('/courses/reviewer/queue');
    sessionStorage.setItem('dls_reviewer_portal_token', 'tok-expired');
    render(
      <MemoryRouter initialEntries={['/review']}>
        <Routes>
          <Route path="*" element={<ReviewerPortalPage />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    cleanup();

    failRules.clear();
    mockAlert.error.mockClear();
    sessionStorage.setItem('dls_reviewer_portal_token', 'tok-ok');
    render(
      <MemoryRouter initialEntries={['/review']}>
        <Routes>
          <Route path="*" element={<ReviewerPortalPage />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click((await screen.findByText('Safety LOTO')).closest('button'));
    fireEvent.click(await screen.findByRole('button', { name: /Setujui Course/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
  });
});
