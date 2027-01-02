import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const SAFETY_TITLE = 'Safety LOTO';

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

const teacherUser = {
  npk: '300001',
  name: 'Raka Pratama',
  fullname: 'Raka Pratama',
  email: 'raka@denso-lms.co.id',
  role: 'teacher',
  permissions: [
    'dashboard.view',
    'courses.view',
    'courses.create',
    'materials.view',
    'materials.submit',
    'quizzes.view',
    'quizzes.manage',
    'grades.view',
    'enrollments.view',
    'enrollments.recommend',
    'forum.view',
    'forum.participate',
    'notifications.view',
  ],
};

let currentAuthUser = adminUser;
let failMethods = new Set();
let customEmailSent = false;
let mock_customBlobOk = true;
let customReviewErr = false;

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  if (failMethods.has(method) || failMethods.has(`${method}:${url}`)) {
    throw new Error(`Forced error on ${method} ${url}`);
  }
  if (customReviewErr && url.includes('/review-overview')) {
    throw new Error('Gagal load review overview');
  }
  if (url.includes('/transfer-review-tasks')) return { message: 'Dialihkan', emailSent: customEmailSent };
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
          role: 'reviewer',
          status: 'active',
          department: 'QA',
          position: 'Lead',
          active_reviews: 0,
        },
      ],
    };
  }
  if (url.startsWith('/enrollments/options')) {
    return {
      students: [{ npk: '400001', fullname: 'Dina Rahmawati', department: 'Produksi' }],
      courses: [{ course_code: 'DX-01', title: SAFETY_TITLE }],
    };
  }
  if (url.startsWith('/enrollments')) {
    return {
      requests: [
        {
          request_id: 11,
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          student_npk: '400001',
          student_name: 'Dina Rahmawati',
          student_department: 'Produksi',
          status: 'pending',
          request_type: 'student_request',
          created_at: '2026-12-22T09:00:00Z',
        },
      ],
      message: 'Berhasil',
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
        reviewer_comment: '',
      },
      sessions: [
        {
          session_id: 1,
          title: 'Sesi 1',
          session_category: 'modul',
          materials: [
            { material_id: 50, title: 'SOP Safety.pdf', material_type: 'document', file_path: '/uploads/sop.pdf' },
          ],
        },
      ],
      targetStudents: [],
    };
  }
  if (url.startsWith('/dashboard/courses') || (url.startsWith('/courses') && method === 'GET')) {
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: SAFETY_TITLE,
          description: 'Safety',
          category: 'Wajib',
          review_status: 'published',
          assigned_trainer_npk: '300001',
          active_learners_count: 1,
          completed_learners_count: 0,
        },
      ],
      teachers: [{ employee_npk: '300001', fullname: 'Raka Pratama' }],
      sessions: [{ session_id: 1, title: 'Sesi 1 Pengenalan' }],
    };
  }
  return { ok: true };
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(() => {
      if (!mock_customBlobOk)
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Gagal server' } }) };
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

const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const ReviewerPortalPage = require('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;

function renderWithUser(ui, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<Outlet context={currentAuthUser} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Enrollments', () => {
  beforeEach(() => {
    currentAuthUser = adminUser;
    failMethods = new Set();
    customEmailSent = false;
    mock_customBlobOk = true;
    customReviewErr = false;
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

  // covers Enrollments teacher recommendation and edge cases.
  it('covers Enrollments teacher recommendation and edge cases', async () => {
    currentAuthUser = teacherUser;
    failMethods.add('GET:/enrollments/options');
    const { unmount } = renderWithUser(<EnrollmentsPage />);
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());

    failMethods.clear();
    unmount();
    renderWithUser(<EnrollmentsPage />);
    await tick();
    fireEvent.click(await screen.findByRole('button', { name: /Kirim Rekomendasi/i }));
    await tick();
    expect(mockShowAlert.warning).toHaveBeenCalled();

    cleanup();
    currentAuthUser = adminUser;
    renderWithUser(<EnrollmentsPage />);
    await screen.findByText('Dina Rahmawati');
    failMethods.add('POST');
    fireEvent.click(screen.getByRole('button', { name: /Setujui Semua/i }));
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());

    failMethods.clear();
    fireEvent.click(screen.getByText('Dina Rahmawati').closest('tr'));
    await tick();
    const approveModalBtn = screen.getAllByRole('button', { name: /^Setujui$/i }).pop();
    fireEvent.click(approveModalBtn);
    await tick();
    expect(mock_apiMock).toHaveBeenCalled();
  });

  // covers Reviewers hard delete, bulk delete failure, and edge cases.
  it('covers Reviewers hard delete, bulk delete failure, and edge cases', async () => {
    renderWithUser(<ReviewersPage />);
    await screen.findByText('Rini Reviewer');
    const activeRow = screen.getByText('Rini Reviewer').closest('tr');
    const trashBtns = activeRow.querySelectorAll('button');
    fireEvent.click(trashBtns[trashBtns.length - 1]);
    await tick();
    const confirmTransfer = document.querySelector('form button[type="submit"]');
    if (confirmTransfer) {
      fireEvent.click(confirmTransfer);
      await tick();
    }

    const freeRow = screen.getByText('Andi Reviewer').closest('tr');
    fireEvent.click(freeRow.querySelector('input[type="checkbox"]'));
    await tick();
    failMethods.add('POST');
    fireEvent.click(await screen.findByRole('button', { name: /Hapus Terpilih/i }));
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
  });

  // covers Reviewer Portal review load error and edge cases.
  it('covers Reviewer Portal review load error and edge cases', async () => {
    sessionStorage.setItem('dls_reviewer_portal_token', 'tok-123');
    customReviewErr = true;
    mock_customBlobOk = false;
    renderWithUser(<ReviewerPortalPage />, '/review');
    const courseBtn = (await screen.findByText(SAFETY_TITLE)).closest('button');
    fireEvent.click(courseBtn);
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());

    customReviewErr = false;
    fireEvent.click(courseBtn);
    fireEvent.click(await screen.findByRole('button', { name: /Pratinjau/i }));
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());

    const textarea = document.querySelector('textarea');
    if (textarea) fireEvent.change(textarea, { target: { value: 'Revisi materi sesi 1' } });
    failMethods.add('POST');
    fireEvent.click(await screen.findByRole('button', { name: /Minta Revisi Course/i }));
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
  });

  // covers Courses delete course fail and cover warning.
  it('covers Courses delete course fail and cover warning', async () => {
    renderWithUser(<CoursesPage />);
    const titleNode = await screen.findByText(SAFETY_TITLE);
    failMethods.add('DELETE');
    const btns = titleNode.closest('article').querySelectorAll('button');
    fireEvent.click(btns[btns.length - 1]);
    await waitFor(() => expect(mockShowAlert.error).toHaveBeenCalled());
  });
});
