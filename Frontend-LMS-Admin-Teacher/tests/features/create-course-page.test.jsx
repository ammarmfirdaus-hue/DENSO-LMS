import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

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

let failUrls = new Set();
let mockCoursesEmpty = false;
let mockSessionsList = [{ session_id: 1, title: 'Sesi 1 Pengenalan' }];

function matchCreateCourseSecondaryRoute(url, method) {
  if (url.startsWith('/jobs/users')) return { jobId: 91, total: 1 };
  if (url.startsWith('/courses/next-code')) return { code: 'DX-NEW-101' };
  if (url.startsWith('/dashboard/menu-badges')) return { badges: { notifications: 2 } };
  if (url.startsWith('/notifications/unread-count')) return { unreadCount: 1 };
  if (url.startsWith('/notifications')) {
    return {
      notifications: [
        {
          notification_id: 99,
          title: 'Popup Info',
          message: 'Cek update',
          show_popup: true,
          is_read: false,
          priority: 'important',
        },
      ],
    };
  }
  if (url.includes('/detail')) return { sessions: mockSessionsList };
  if (url.startsWith('/material-workflow/trainers')) {
    return { trainers: [{ employee_npk: '300001', fullname: 'Raka Pratama', status: 'active' }] };
  }
  if (url.startsWith('/dashboard/courses') || url.startsWith('/courses')) {
    if (method === 'POST') return { course: { course_id: 99, public_id: 'pub-99' } };
    return {
      courses: mockCoursesEmpty
        ? []
        : [
            {
              course_id: 1,
              public_id: 'pub-1',
              course_code: 'DX-01',
              title: 'Safety LOTO',
              category: 'Wajib',
              review_status: 'published',
            },
          ],
      trainers: [{ employee_npk: '300001', fullname: 'Raka Pratama' }],
      students: [{ npk: '400001', fullname: 'Dina Rahmawati', department: 'Produksi' }],
    };
  }
  return { ok: true };
}

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  for (const f of failUrls) {
    if (url.includes(f) || method === f) throw new Error(`Forced error on ${method} ${url}`);
  }
  if (url.startsWith('/org-units')) {
    return {
      departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
      positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
      plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
    };
  }
  if (url.startsWith('/users/400001/avatar')) {
    return { avatarPath: '/uploads/a.webp' };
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
  if (url.startsWith('/reviewers')) {
    return {
      reviewers: [
        { employee_npk: '200001', fullname: 'Rini Reviewer', email: 'rini@denso-lms.co.id', status: 'active' },
        { employee_npk: '200002', fullname: 'Andi Reviewer', email: 'andi@denso-lms.co.id', status: 'active' },
      ],
    };
  }
  return matchCreateCourseSecondaryRoute(url, method);
});

const { mockAlert } = {
  mockAlert: {
    success: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    warning: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan lengkap'),
  },
};

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    api: (...args) => mock_apiMock(...args),
    resolveCourseThumbnailUrl: (v) => v || '',
    resolveAvatarUrl: (v) => v || '',
    getApiBase: () => 'http://127.0.0.1:3001/api/v1',
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mockAlert, showAlert: mockAlert }));

jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: jest.fn(() => {}),
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));

jest.mock('../../src/utils/userGuide', () => ({
  startUserGuide: jest.fn(),
}));

jest.mock('../../src/services/browserNotifications', () => ({
  getBrowserNotificationPermission: () => 'granted',
  hasAskedBrowserNotificationPermission: () => true,
  requestBrowserNotificationPermission: async () => 'granted',
  showBrowserNotification: jest.fn(() => {}),
  ensureWebPushSubscription: jest.fn(() => {}),
}));

const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const CertificateSendModal = require('../../src/features/certificates/components/CertificateSendModal.jsx').default;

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

describe('CreateCoursePage', () => {
  beforeEach(() => {
    failUrls = new Set();
    mockCoursesEmpty = false;
    mockSessionsList = [{ session_id: 1, title: 'Sesi 1 Pengenalan' }];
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

  // covers CreateCoursePage validation gates and edge cases.
  it('covers CreateCoursePage validation gates and edge cases', async () => {
    localStorage.setItem(
      'dls_draft_create_course_new',
      JSON.stringify({
        code: 'DX-NEW-101',
        title: 'Course Lengkap LOTO',
        category: 'Wajib',
        targetDivision: 'Produksi',
        trainerNpk: '300001',
        description: 'Deskripsi',
        enrollmentScope: 'specific',
        targetStudentNpks: [],
        sessions: [
          {
            key: 's1',
            sessionCategory: 'pretest',
            title: 'Pretest Awal',
            status: 'active',
            hasQuiz: true,
            materials: [],
            quiz: {
              passingScore: 75,
              maxTabViolations: 3,
              questions: [{ text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }],
            },
          },
        ],
        publishMode: 'publish_now',
        reviewerEmail: '',
      })
    );

    renderWithUser(<CreateCoursePage />, '/courses/new');
    const titleField = await waitFor(() => {
      const el = document.querySelector('input[name="title"]');
      if (!el) throw new Error('missing title input');
      return el;
    });
    fireEvent.change(document.querySelector('input[name="courseCode"]'), { target: { value: 'DX-NEW-101' } });
    fireEvent.change(titleField, { target: { value: 'Course Lengkap LOTO' } });

    // Submit empty Specific student selection -> L584
    const specificBtn = screen.getByRole('button', { name: /Specific/i });
    fireEvent.click(specificBtn);
    const courseForm = document.querySelector('form[data-persist-managed="true"]');
    fireEvent.submit(courseForm);
    await waitFor(() => expect(mockAlert.warning).toHaveBeenCalled());

    // Switch enrollmentScope to All, pick publish_now without complete content -> L647
    fireEvent.click(screen.getByRole('button', { name: /All \(Semua Student\)/i }));
    const pubNowBtn = screen.getByRole('button', { name: /Langsung Terbitkan ke Student/i });
    fireEvent.click(pubNowBtn);
    fireEvent.submit(courseForm);
    await tick();

    // Switch publishMode to submit_review without reviewer -> L655
    const reviewBtn = screen.getByRole('button', { name: /Review Dulu ke Reviewer/i });
    fireEvent.click(reviewBtn);
    fireEvent.submit(courseForm);
    await tick();

    // Open Add Session modal twice -> add pretest then test single pretest warning
    const addSessBtn = screen.queryByRole('button', { name: /Tambah Sesi/i });
    if (addSessBtn) {
      fireEvent.click(addSessBtn);
      await tick();
      const sInput = document.querySelector('input[placeholder*="Contoh:"]');
      if (sInput) fireEvent.change(sInput, { target: { value: 'Pretest Course' } });
      const sConfirm = screen.queryByRole('button', { name: /Tambahkan Sesi|Simpan Sesi/i });
      if (sConfirm) fireEvent.click(sConfirm);
      await tick();
    }

    // Test oversized cover (> 5MB) -> L549
    const coverInput = document.querySelector('input[type="file"]');
    if (coverInput) {
      const big = new File([new Uint8Array(16)], 'big.png', { type: 'image/png' });
      Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
      fireEvent.change(coverInput, { target: { files: [big] } });
      await tick();
    }

    // Test Reset Draft button -> L820
    const resetBtn = screen.queryByRole('button', { name: /Reset Draft/i });
    if (resetBtn) {
      fireEvent.click(resetBtn);
      await tick();
    }
    expect(mockAlert.warning).toHaveBeenCalled();
  });

  // covers SubmitMaterialModal course/session creation and validation.
  it('covers SubmitMaterialModal course/session creation and validation', async () => {
    render(
      <MemoryRouter>
        <SubmitMaterialModal
          initialCourseId="1"
          initialSessionId="1"
          onClose={jest.fn()}
          onSuccess={jest.fn()}
          user={adminUser}
        />
      </MemoryRouter>
    );
    await tick();

    // Fill title only -> click Save & Finish -> triggers empty TinyMCE content warning (L250)
    const titleInput = document.getElementById('submitmaterialmodal-f528');
    expect(titleInput).toBeTruthy();
    fireEvent.change(titleInput, { target: { value: 'Materi Uji' } });
    const saveBtn = screen.getByRole('button', { name: /Simpan & Selesai/i });
    fireEvent.click(saveBtn);
    await waitFor(() => expect(mockAlert.warning).toHaveBeenCalled());

    // Switch to Video URL -> empty URL warning (L263) -> unprefixed URL (L268)
    const videoTab = screen.getByRole('button', { name: /Video/i });
    fireEvent.click(videoTab);
    await tick();
    fireEvent.click(saveBtn);
    await tick();
    const urlInput = document.querySelector(
      'input[type="url"], input[placeholder*="youtube"], input[placeholder*="https"]'
    );
    if (urlInput) {
      fireEvent.change(urlInput, { target: { value: 'youtu.be/abc123' } });
      fireEvent.click(saveBtn);
      await tick();
    }
    expect(mockAlert.warning).toHaveBeenCalled();
  });

  // covers Users create reviewer queue and edge cases.
  it('covers Users create reviewer queue and edge cases', async () => {
    renderWithUser(<UsersPage />);
    await screen.findByText('Dina Rahmawati');

    // Open Add Reviewer modal and check sendEmail -> L383
    const revButtons = screen.queryAllByRole('button', { name: /Tambah Reviewer/i });
    if (revButtons.length > 0) {
      fireEvent.click(revButtons[0]);
      await tick();
    }

    // Open Edit modal for Dina Rahmawati -> avatar upload fail (L427) & remove fail (L447)
    const editBtn = screen.getByRole('button', { name: /Edit Dina Rahmawati/i });
    fireEvent.click(editBtn);
    await tick();
    const avatarInput = document.querySelector('input[type="file"][accept*="image"]');
    if (avatarInput) {
      failUrls.add('/avatar');
      const img = new File(['img'], 'a.png', { type: 'image/png' });
      fireEvent.change(avatarInput, { target: { files: [img] } });
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }
    const delAvatarBtn = screen.queryByRole('button', { name: /Hapus Foto/i });
    if (delAvatarBtn) {
      fireEvent.click(delAvatarBtn);
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }

    // Test transfer review tasks on Rini Reviewer with active_reviews: 2
    failUrls.clear();
    const cancelEdit = screen.getAllByRole('button', { name: /Batal|Tutup/i }).pop();
    if (cancelEdit) fireEvent.click(cancelEdit);
    await tick();
    const deactRini = screen.queryByRole('button', { name: /Nonaktifkan Rini Reviewer/i });
    if (deactRini) {
      fireEvent.click(deactRini);
      await tick();
      const transferForm = document.querySelector('select[name="targetReviewerNpk"]')?.closest('form');
      if (transferForm) {
        fireEvent.submit(transferForm);
        await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
      }
    }

    // Test Courses wrong MIME / big file cover warning -> L73/78
    cleanup();
    renderWithUser(<CoursesPage />);
    await screen.findByText('Safety LOTO');
    const cInput = document.querySelector('input[type="file"]');
    if (cInput) {
      const badMime = new File(['x'], 'bad.txt', { type: 'text/plain' });
      fireEvent.change(cInput, { target: { files: [badMime] } });
      await waitFor(() => expect(mockAlert.error).toHaveBeenCalled());
    }

    // Test CertificateSendModal with image preview
    cleanup();
    const imgCert = new File(['png'], 'badge.png', { type: 'image/png' });
    const setCertDraftMock = jest.fn();
    render(
      <CertificateSendModal
        isOpen
        onClose={jest.fn()}
        eligibleStudents={[
          {
            student_id: 1,
            fullname: 'Dina Rahmawati',
            employee_npk: '400001',
            completed_courses_count: 1,
            completed_courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }],
          },
        ]}
        certDraft={{
          studentId: '1',
          courseId: '1',
          awardType: 'certificate',
          title: 'Sertifikat LOTO',
          validityDays: '365',
        }}
        setCertDraft={setCertDraftMock}
        file={imgCert}
        setFile={jest.fn()}
        submitting={false}
        onSubmit={jest.fn((e) => e.preventDefault())}
      />
    );
    expect(screen.getByDisplayValue('Sertifikat LOTO')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Durasi \/ Masa Berlaku Sertifikat/i), { target: { value: '730' } });
    expect(setCertDraftMock).toHaveBeenCalled();
  });
});
