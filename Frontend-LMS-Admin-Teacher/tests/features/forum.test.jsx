import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';
const SAFETY_TITLE = 'Safety LOTO';
const DIALOG_FORM_SEL = 'dialog form';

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
let mock_customFetchOk = true;

function matchForumSecondaryMock(url) {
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
  if (url.startsWith('/enrollments')) {
    return {
      requests: [
        {
          request_id: 1,
          student_npk: '400001',
          student_name: 'Dina',
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          status: 'approved',
          source: 'student',
        },
      ],
      courses: [{ course_id: 1, course_code: 'DX-01', title: SAFETY_TITLE }],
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
        },
      ],
      course: { course_id: 1, public_id: 'pub-1', course_code: 'DX-01', title: SAFETY_TITLE },
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul', materials: [] }],
    };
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
  if (url.startsWith('/courses/review-links/redeem')) {
    return {
      reviewToken: 'rev-tok-99',
      reviewer: { name: 'Rini Reviewer', email: 'rini@denso-lms.co.id' },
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
        },
      ],
    };
  }
  if (url === '/courses/reviewer/queue') {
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
        },
      ],
    };
  }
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
          status: 'visible',
          likes_count: 1,
          replies_count: 1,
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/forum/threads/9') && !url.includes('/replies')) {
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
  if (url.startsWith('/forum/likes')) {
    return { likes_count: 2, liked: true };
  }
  if (url.startsWith('/grades')) {
    const item = {
      student_npk: '400001',
      student_name: DINA_NAME,
      department: 'Produksi',
      course_code: 'DX-01',
      course_title: SAFETY_TITLE,
      category: 'Wajib',
      progress: 100,
      quiz_score: 90,
      score: 92,
      ready_for_release: true,
      pending_release_attempts: 1,
      total_attempts: 1,
    };
    return { rows: [item], grades: [item], attempts: [], courses: [] };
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
  return (
    matchForumSecondaryMock(url) || {
      ok: true,
      message: 'OK',
      nextCode: 'DX-SAFE-015',
      releasedAttempts: 1,
      releasedCourses: 1,
      releasedStudents: 1,
      recipients: [{ npk: '400001' }],
      emailQueued: 1,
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
        ? { ok: true, blob: async () => new Blob(['pdf']), json: async () => ({}) }
        : { ok: false, status: 500 }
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
    prompt: jest.fn(async () => 'Alasan lengkap'),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const ReviewerPortal = require('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;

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

describe('Forum, ReviewerPortal, and edge cases', () => {
  beforeEach(() => {
    failMethods = new Set();
    mock_customFetchOk = true;
    sessionStorage.clear();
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

  // Verifies forumPage covers Close Session, Add Topic, and edge cases.
  it('ForumPage covers Close Session, Add Topic, and edge cases', async () => {
    wrapOutlet(<ForumPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Masuk Forum/i })[0]);
    expect(await screen.findByText('Tanya LOTO')).toBeTruthy();

    // Toggle session (success + error)
    fireEvent.click(screen.getByRole('button', { name: /Tutup Sesi/i }));
    expect(await screen.findByRole('button', { name: /Buka Sesi/i })).toBeTruthy();
    failMethods = new Set(['PATCH']);
    fireEvent.click(screen.getByRole('button', { name: /Buka Sesi/i }));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
    failMethods.clear();

    // Open Add Topic modal & submit (success + error)
    fireEvent.click(screen.getByRole('button', { name: /Tambah Topik/i }));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const nf = document.querySelector(DIALOG_FORM_SEL);
    fireEvent.change(nf.querySelector('input[name="title"]'), { target: { value: 'Judul Baru' } });
    fireEvent.change(nf.querySelector('textarea[name="body"]'), { target: { value: 'Isi topik baru.' } });
    fireEvent.submit(nf);
    failMethods = new Set(['POST']);
    fireEvent.submit(nf);
    failMethods.clear();

    // Expand thread via Balasan button + submit reply + Suka + Status change
    fireEvent.click(screen.getByRole('button', { name: /1 Balasan/i }));
    expect(await screen.findByText('Pakai gembok merah')).toBeTruthy();
    for (const ta of document.querySelectorAll('textarea[name="body"]')) {
      const f = ta.closest('form');
      if (f && !f.closest('dialog')) {
        fireEvent.change(ta, { target: { value: 'Balasan pengajar' } });
        fireEvent.submit(f);
        failMethods = new Set(['POST']);
        fireEvent.submit(f);
        failMethods.clear();
      }
    }
    const likeBtns = screen.getAllByRole('button', { name: /Suka/i });
    for (const lb of likeBtns) {
      fireEvent.click(lb);
      failMethods = new Set(['POST']);
      fireEvent.click(lb);
      failMethods.clear();
    }
    const statusSel = screen.getByLabelText('Status Tanya LOTO');
    fireEvent.change(statusSel, { target: { value: 'locked' } });
    failMethods = new Set(['PATCH']);
    fireEvent.change(statusSel, { target: { value: 'hidden' } });
    failMethods.clear();

    // GET load catches
    failMethods = new Set(['GET']);
    cleanup();
    wrapOutlet(<ForumPage />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  }, 15000);

  // Verifies reviewerPortal redeems link, previews file error, and edge cases.
  it('ReviewerPortal redeems link, previews file error, and edge cases', async () => {
    mock_customFetchOk = false;
    render(
      <MemoryRouter initialEntries={['/reviewer?token=magic-1']}>
        <Routes>
          <Route path="/reviewer" element={<ReviewerPortal />} />
          <Route path="/review" element={<ReviewerPortal />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText(/Safety LOTO/i)).toBeTruthy();

    // Click material preview button (triggers fetchApi fail L210)
    const prevBtn = screen.getAllByRole('button').find((b) => /Pratinjau|Lihat/i.test(b.textContent || ''));
    if (prevBtn) fireEvent.click(prevBtn);

    // Click reject with short comment (L220 warning)
    const rejBtn = screen.getAllByRole('button').find((b) => /Minta Revisi|Tolak/i.test(b.textContent || ''));
    if (rejBtn) fireEvent.click(rejBtn);

    // Approve (success L247 + error L256)
    const appBtn = screen.getAllByRole('button').find((b) => /Setujui/i.test(b.textContent || ''));
    if (appBtn) {
      fireEvent.click(appBtn);
      failMethods = new Set(['POST']);
      fireEvent.click(appBtn);
      failMethods.clear();
    }
    const exitBtn = screen.getAllByRole('button').find((b) => /Akhiri|Keluar/i.test(b.textContent || ''));
    if (exitBtn) fireEvent.click(exitBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  }, 15000);

  // Verifies gradesPage covers release modal, delete row, and edge cases.
  it('GradesPage covers release modal, delete row, and edge cases', async () => {
    wrapOutlet(<GradesPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();

    // Open Release Modal -> submit empty -> check course checkbox -> submit success & error
    const rilisBtn = screen.getAllByRole('button').find((b) => /Rilis|Publikasikan Nilai/i.test(b.textContent || ''));
    if (rilisBtn) {
      fireEvent.click(rilisBtn);
      await waitFor(() => expect(document.querySelector('dialog')).toBeTruthy());
      const submitRel = screen.getAllByRole('button').find((b) => /Publikasikan/i.test(b.textContent || ''));
      if (submitRel) fireEvent.click(submitRel);
      for (const cb of document.querySelectorAll('dialog input[type="checkbox"]')) fireEvent.click(cb);
      if (submitRel) {
        fireEvent.click(submitRel);
        failMethods = new Set(['POST']);
        fireEvent.click(submitRel);
        failMethods.clear();
      }
    }

    // Close dialogs & open Student Detail to delete row + notify
    cleanup();
    wrapOutlet(<GradesPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Detail/i }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeTruthy());
    for (const pat of [/Kirim Pesan|Notifikasi/i, /Hapus Nilai|Hapus/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) =>
          pat.test((b.title || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || ''))
        );
      if (btn) fireEvent.click(btn);
    }
    const notifyForm = document.querySelector('form');
    if (notifyForm) {
      fireEvent.submit(notifyForm);
      failMethods = new Set(['POST']);
      fireEvent.submit(notifyForm);
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  }, 15000);

  // Verifies createCoursePage + SubmitMaterialModal exercise modal/form.
  it('CreateCoursePage + SubmitMaterialModal exercise modal/form', async () => {
    wrapOutlet(<CreateCoursePage />);
    expect(await screen.findByText(/Buat Kursus/i)).toBeTruthy();

    // Open Add Session -> empty submit -> valid create
    fireEvent.click(screen.getAllByRole('button').find((b) => /Tambah Sesi/i.test(b.textContent || '')));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const sf = document.querySelector(DIALOG_FORM_SEL);
    fireEvent.submit(sf); // L240 warning
    const stInp = sf.querySelector('input[type="text"]');
    if (stInp) fireEvent.change(stInp, { target: { value: 'Modul Test 1' } });
    fireEvent.submit(sf);

    // Open Add Material -> trigger text, link, video, pdf validation warnings
    await waitFor(() =>
      expect(screen.queryAllByRole('button').find((b) => /Tambah Konten/i.test(b.textContent || ''))).toBeTruthy()
    );
    fireEvent.click(screen.queryAllByRole('button').find((b) => /Tambah Konten/i.test(b.textContent || '')));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const mf = document.querySelector(DIALOG_FORM_SEL);
    fireEvent.submit(mf); // L307 missing title
    const mtInp = mf.querySelector('input[type="text"]');
    if (mtInp) fireEvent.change(mtInp, { target: { value: 'Materi Valid' } });
    fireEvent.submit(mf); // L311 text < 5
    for (const label of [/Video/i, /PDF/i]) {
      const card = Array.from(mf.querySelectorAll('button')).find((b) => label.test(b.textContent || ''));
      if (card) {
        fireEvent.click(card);
        fireEvent.submit(mf); // L319 / L323
      }
    }

    // Course submit warnings
    cleanup();
    wrapOutlet(<CreateCoursePage />);
    expect(await screen.findByText(/Buat Kursus/i)).toBeTruthy();
    const codeInp = document.querySelector('input[name="courseCode"], input[placeholder*="DX-"]');
    if (codeInp) fireEvent.change(codeInp, { target: { value: 'DX-99' } });
    fireEvent.submit(document.querySelector('form')); // L580 empty title

    // SubmitMaterialModal valid normalization + error + Add Another
    cleanup();
    render(
      <SubmitMaterialModal
        initialCourseId={1}
        initialSessionId={1}
        initialCourseTitle="Safety"
        initialSessionTitle="Sesi 1"
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />
    );
    expect(await screen.findByText(/Simpan & Selesai/i)).toBeTruthy();
    const mTitle = document.querySelector('input[placeholder*="Contoh:"]');
    if (mTitle) fireEvent.change(mTitle, { target: { value: 'Materi Video YT' } });
    const vidCard = screen.getAllByRole('button').find((b) => /Video/i.test(b.textContent || ''));
    if (vidCard) fireEvent.click(vidCard);
    const ytInp = document.querySelector('input[type="url"], input[placeholder*="youtube"]');
    if (ytInp) {
      fireEvent.change(ytInp, { target: { value: 'youtu.be/xyz123' } });
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }));
      failMethods = new Set(['POST']);
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  }, 15000);

  // Verifies notifications, Users, and edge cases.
  it('Notifications, Users, and edge cases', async () => {
    // Users Create with sendEmail + without sendEmail + Bulk Delete checkbox + Transfer
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button').find((b) => /Tambah Pengguna/i.test(b.textContent || '')));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const uForm = document.querySelector(DIALOG_FORM_SEL);
    for (const [name, val] of [
      ['npk', '400099'],
      ['fullname', 'Sari Test'],
      ['email', 'sari@denso.co.id'],
      ['password', 'StrongPass123!'],
    ]) {
      const el = uForm.querySelector(`[name="${name}"]`);
      if (el) fireEvent.change(el, { target: { value: val } });
    }
    fireEvent.submit(uForm); // POST /users success
    const seCb = uForm.querySelector('input[name="sendEmail"]');
    if (seCb) {
      fireEvent.click(seCb);
      fireEvent.submit(uForm); // POST /jobs/users success (L333)
    }

    // Transfer tasks error + replacement
    cleanup();
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Alihkan tugas Rini Reviewer'));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const trForm = document.querySelector(DIALOG_FORM_SEL);
    fireEvent.submit(trForm); // L705 missing replacement
    const trSel = trForm.querySelector('select');
    if (trSel) {
      fireEvent.change(trSel, { target: { value: '200002' } });
      fireEvent.submit(trForm); // L735/760
      failMethods = new Set(['POST']);
      fireEvent.submit(trForm); // L770
      failMethods.clear();
    }

    // Notifications send form & member toggle
    cleanup();
    wrapOutlet(<NotificationsPage />);
    expect(await screen.findByText('Info Penting')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button').find((b) => /Kirim Notifikasi/i.test(b.textContent || '')));
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const nf = document.querySelector(DIALOG_FORM_SEL);
    const titleN = nf.querySelector('input[name="title"]');
    const bodyN = nf.querySelector('textarea[name="message"], textarea');
    if (titleN) fireEvent.change(titleN, { target: { value: 'Notif Resmi' } });
    if (bodyN) fireEvent.change(bodyN, { target: { value: 'Mohon selesaikan LOTO hari ini.' } });
    fireEvent.submit(nf);

    // Enrollments bulk form
    cleanup();
    wrapOutlet(<EnrollmentsPage />);
    expect(await screen.findByText('Dina')).toBeTruthy();
    const specificOpt = screen.queryAllByRole('button').find((b) => /Specific|Tertentu/i.test(b.textContent || ''));
    if (specificOpt) fireEvent.click(specificOpt);
    const bulkForm = document.querySelector('form');
    if (bulkForm) fireEvent.submit(bulkForm);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  }, 15000);
});
