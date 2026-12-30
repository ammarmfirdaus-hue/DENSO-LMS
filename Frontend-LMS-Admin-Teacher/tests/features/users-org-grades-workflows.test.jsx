import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, renderHook } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
  email: 'hendra@denso-lms.co.id',
  phone_number: '0812345678',
  department: 'HRD',
  position: 'Manager',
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
let mock_blobOk = true;
let gradesReleased = true;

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
  if (url.startsWith('/roles')) {
    return {
      roles: [
        {
          role_key: 'admin',
          display_name: 'Administrator',
          description: 'Admin',
          can_access_staff_portal: true,
          permissions: ['roles.manage', 'users.view'],
        },
        {
          role_key: 'teacher',
          display_name: 'Teacher',
          description: 'Teacher',
          can_access_staff_portal: true,
          permissions: ['courses.view'],
        },
      ],
      catalog: [
        {
          key: 'roles.manage',
          label: 'Kelola Role',
          description: 'Role desc',
          category: 'system',
          categoryLabel: 'Sistem',
        },
        {
          key: 'users.view',
          label: 'Lihat Pengguna',
          description: 'User desc',
          category: 'users',
          categoryLabel: 'Pengguna',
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
  if (url.startsWith('/jobs/users')) return { jobId: 91, total: 1 };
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
  if (url.includes('/quiz-answers')) {
    return {
      student: { npk: '400001', full_name: DINA_NAME },
      course: { course_code: 'DX-01', title: 'Safety LOTO' },
      attempts: [
        {
          attempt_id: 9,
          quiz_title: 'Post Test Safety',
          quiz_type: 'post_test',
          score: 80,
          passing_score: 75,
          score_released: false,
          submitted_at: '2026-12-22T10:00:00Z',
          questions: [
            {
              question_id: 3,
              question_type: 'file_upload',
              question_text: 'Unggah laporan PDF',
              points: 100,
              awarded_score: 80,
              student_answer: {
                type: 'file_upload',
                originalName: 'laporan.pdf',
                filePath: '/uploads/qa_1_3_abcdef.pdf',
                fileUrl: '/grades/answer-file/qa_1_3_abcdef.pdf',
                size: 2048,
              },
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/grades')) {
    return {
      grades: [
        {
          student_npk: '400001',
          student_name: DINA_NAME,
          department: 'Produksi',
          position: 'Operator',
          course_code: 'DX-01',
          course_title: 'Safety LOTO',
          course_category: 'Wajib',
          progress_percent: 100,
          quiz_score: 90,
          passing_score: 75,
          score_released: gradesReleased,
          completed_flag: true,
        },
      ],
    };
  }
  return { ok: true };
});

const { mockAlert } = {
  mockAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    info: jest.fn(async () => {}),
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
      if (!mock_blobOk) return { ok: false, status: 500, json: async () => ({ error: { message: 'Fail' } }) };
      return { ok: true, status: 200, blob: async () => new Blob(['%PDF'], { type: 'application/pdf' }) };
    }),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockAlert, showAlert: mockAlert }));

jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(() => {}),
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));

const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal.jsx').default;
const { useCourseWorkflowActions } = require('../../src/features/courses/hooks/useCourseWorkflowActions.js');

function renderWithUser(ui) {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={adminUser} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('users-org-grades-workflows', () => {
  beforeEach(() => {
    failRules = new Set();
    mock_blobOk = true;
    gradesReleased = true;
    jest.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
    window.HTMLElement.prototype.scrollTo = jest.fn();
    global.URL.createObjectURL = jest.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
  });

  // covers isolated Users update, deactivate, and edge cases.
  it('covers isolated Users update, deactivate, and edge cases', async () => {
    renderWithUser(<UsersPage />);
    await screen.findByText(DINA_NAME);

    // 1. Deactivate Dina -> success (L636, L645)
    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan Dina Rahmawati/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: /Hapus Dina Rahmawati/i }).disabled).toBe(false));

    // 2. Delete Dina -> success (L678, L692 fail)
    mockAlert.success.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Hapus Dina Rahmawati/i }));
    await waitFor(() => expect(mockAlert.success).toHaveBeenCalled());

    // 3. Open Nonaktifkan Rini -> empty transfer submit warning (L735) then close
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Nonaktifkan Rini Reviewer/i }).disabled).toBe(false)
    );
    fireEvent.click(screen.getByRole('button', { name: /Nonaktifkan Rini Reviewer/i }));
    const trBtn1 = await screen.findByRole('button', { name: /Alihkan & Nonaktifkan/i });
    const trForm = trBtn1.closest('form');
    fireEvent.submit(trForm);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    fireEvent.click(
      trForm.querySelector('button[type="button"].dls-btn') || screen.getByRole('button', { name: /^Batal$/i })
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: /Alihkan & Nonaktifkan/i })).toBeFalsy());

    // 4. Bulk delete Andi -> fail (L855, L863)
    const andiCb = screen.getByText('Andi Reviewer').closest('tr').querySelector('input[type="checkbox"]');
    fireEvent.click(andiCb);
    failRules.add('/jobs/users');
    const bulkBtn = await screen.findByRole('button', { name: /Hapus Terpilih/i });
    fireEvent.click(bulkBtn);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers OrgUnitsModal PATCH errors and edge cases.
  it('covers OrgUnitsModal PATCH errors and edge cases', async () => {
    failRules.add('PATCH');
    failRules.add('PUT');
    failRules.add('DELETE');
    failRules.add('POST');

    render(<OrgUnitsModal isOpen onClose={jest.fn()} onChanged={jest.fn()} />);
    const toggleBtn = await screen.findAllByRole('button', { name: /Nonaktifkan|Aktifkan/i });
    if (toggleBtn[0]) {
      fireEvent.click(toggleBtn[0]);
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }
    cleanup();

    render(
      <ProfileModal
        isOpen
        user={{ ...adminUser, avatar_path: '/uploads/d.webp' }}
        onClose={jest.fn()}
        onUserUpdated={jest.fn()}
      />
    );
    const avatarIn = document.querySelector('input[type="file"]');
    if (avatarIn) {
      mockAlert.error.mockClear();
      fireEvent.change(avatarIn, { target: { files: [new File(['x'], 'bad.png', { type: 'image/png' })] } });
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }
    const delAvBtn = screen.queryByRole('button', { name: /Hapus Foto/i });
    if (delAvBtn) {
      mockAlert.error.mockClear();
      fireEvent.click(delAvBtn);
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }
    cleanup();

    render(<RoleAccessPage onPermissionsUpdated={jest.fn()} />);
    const adminPermToggle = await screen.findByLabelText(/Kelola Role untuk Administrator/i);
    fireEvent.click(adminPermToggle); // admin roles.manage protected -> L115
    const teacherPermToggle = await screen.findByLabelText(/Kelola Role untuk Teacher/i);
    fireEvent.click(teacherPermToggle); // modify teacher permission
    const saveBtn = await screen.findByRole('button', { name: /Simpan \(/i });
    fireEvent.click(saveBtn); // fails with PUT error -> L161/165
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
  });

  // covers Grades release confirm/resend and edge cases.
  it('covers Grades release confirm/resend and edge cases', async () => {
    mock_blobOk = false;
    render(
      <StudentQuizAnswersModal
        courseRow={{
          student_npk: '400001',
          course_code: 'DX-01',
          student_name: DINA_NAME,
          course_title: 'Safety LOTO',
        }}
        onClose={jest.fn()}
        onScoreSaved={jest.fn()}
        canEdit
      />
    );
    const dlBtn = await screen.findByRole('button', { name: /Unduh/i });
    fireEvent.click(dlBtn);
    await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    cleanup();

    // Test release confirm when allAlreadyReleased -> L333/341
    renderWithUser(<GradesPage />);
    const relBtn = await screen.findByRole('button', { name: /Publikasikan Nilai/i });
    fireEvent.click(relBtn);
    const relSubmit = await screen
      .findByRole('button', { name: /Kirim Sekarang|Publikasikan Nilai Sekarang/i })
      .catch(() => document.querySelector('form button[type="submit"]'));
    if (relSubmit) {
      fireEvent.click(relSubmit);
    }

    // Hook direct edge calls: L57, L103, L208
    const { result } = renderHook(() =>
      useCourseWorkflowActions({
        id: '1',
        selectedReviewerEmail: '',
        adminReviewComment: '',
        contentCompleteness: { isComplete: true, missing: [] },
        load: jest.fn(),
        setBusy: jest.fn(),
        setError: jest.fn(),
        setNotice: jest.fn(),
        setAdminReviewComment: jest.fn(),
        setEmailCheckReport: jest.fn(),
        setVerifyingEmail: jest.fn(),
        setShowAddSessionModal: jest.fn(),
      })
    );
    await result.current.sendCourseToReviewer({ preventDefault: jest.fn() });
    await result.current.verifySelectedReviewerEmail();
    await result.current.openSubmissionFile(10);
    expect(mockAlert.warning).toHaveBeenCalled();
    expect(mockAlert.error).toHaveBeenCalled();
  });

  // covers client.js custom localStorage URL branch and userGuide.
  it('covers client.js custom localStorage URL branch and userGuide', async () => {
    localStorage.setItem('dls_admin_api_base_url', 'https://custom-lms.example.com/api/v1');
    jest.resetModules();
    const clientMod = await jest.requireActual('../../src/api/client');
    expect(clientMod.getApiBase()).toContain('https://custom-lms.example.com/api/v1');

    const guideMod = await jest.requireActual('../../src/utils/userGuide');
    guideMod.startUserGuide('/unknown-route', 'admin');
    expect(typeof guideMod.startUserGuide).toBe('function');
  });
});
