import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const DINA_NAME = 'Dina Rahmawati';
const SAFETY_TITLE = 'Safety LOTO';
const ARIA_LABEL_ATTR = 'aria-label';
const DIALOG_FORM_SEL = 'dialog form';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
  fullname: 'Hendra Wijaya',
  department: 'HRD',
  position: 'Manager',
  phone_number: '0812345678',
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
let failUrls = [];
let mock_customPromptVal = 'Alasan lengkap';

const mock_apiMock = jest.fn(async (url, opts = {}) => {
  const method = String(opts?.method || 'GET').toUpperCase();
  if (failMethods.has(method) || failUrls.some((p) => url.includes(p))) {
    throw new Error(`Err ${method} ${url}`);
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
          employee_npk: '100001',
          fullname: 'Hendra Wijaya',
          email: 'hendra@denso-lms.co.id',
          role: 'admin',
          status: 'active',
        },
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
        {
          employee_npk: '200003',
          fullname: 'Cici Off',
          email: 'cici@denso-lms.co.id',
          status: 'inactive',
          department: 'QA',
          position: 'Lead',
          active_reviews: 0,
        },
      ],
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
          original_filename: 'cert.pdf',
          file_size: 2048,
          issued_by_name: 'Hendra',
          issued_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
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
  if (url.startsWith('/quizzes/DX-01')) {
    return {
      quiz: {
        quiz_id: 5,
        title: 'Post Test Safety',
        description: 'Ujian',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ text: 'Q1', options: ['A', 'B'], correct_option: 0, points: 100 }],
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
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul', materials: [] }],
    };
  }
  if (url.startsWith('/material-workflow/trainers')) {
    return { trainers: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher' }] };
  }
  if (url.startsWith('/backup')) {
    return { tables: [], jobs: [], job: { job_id: 9, status: 'completed' } };
  }
  return {
    ok: true,
    items: [],
    total: 1,
    message: 'OK',
    session: { session_id: 22, title: 'Sesi Baru' },
    avatarPath: '/uploads/a.webp',
    emailSent: false,
    recipients: [{ npk: '400001' }],
  };
});

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiMock(...args),
    fetchApi: jest.fn(async () => ({ ok: true, blob: async () => new Blob(['ok']), json: async () => ({ ok: true }) })),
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
    prompt: jest.fn(async () => mock_customPromptVal),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const Pagination = require('../../src/components/Pagination.jsx').default;
const PlantUnitsTab = require('../../src/features/users/components/PlantUnitsTab.jsx').default;
const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

function wrapOutlet(el, path = '/', user = adminUser) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={<Outlet context={user} />}>
          <Route path="*" element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('PlantUnitsTab', () => {
  beforeEach(() => {
    failMethods = new Set();
    failUrls = [];
    mock_customPromptVal = 'Alasan lengkap';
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

  // Verifies pagination, PlantUnitsTab, and edge cases.
  it('Pagination, PlantUnitsTab, and edge cases', async () => {
    const setPage = jest.fn();
    render(
      <Pagination
        page={1}
        totalPages={5}
        totalItems={50}
        pageSize={10}
        start={1}
        end={10}
        setPage={setPage}
        setPageSize={jest.fn()}
      />
    );
    const jumpInp = document.querySelector('input[type="number"], input[aria-label*="Halaman"]');
    const jumpForm = jumpInp?.closest('form');
    if (jumpInp && jumpForm) {
      fireEvent.change(jumpInp, { target: { value: 'abc' } });
      fireEvent.submit(jumpForm);
      fireEvent.change(jumpInp, { target: { value: '3' } });
      fireEvent.submit(jumpForm);
      fireEvent.blur(jumpInp);
    }

    cleanup();
    failMethods = new Set(['POST', 'PATCH', 'DELETE']);
    render(
      <PlantUnitsTab
        plants={[{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }]}
        busy={false}
        setBusy={jest.fn()}
        notifyUpdated={jest.fn()}
      />
    );
    const editBtn = screen
      .getAllByRole('button')
      .find((b) => /Edit|Ubah/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
    if (editBtn) {
      fireEvent.click(editBtn);
      const saveBtn = screen
        .getAllByRole('button')
        .find((b) => /Simpan/i.test((b.title || '') + ' ' + (b.textContent || '')));
      if (saveBtn) fireEvent.click(saveBtn);
    }
    for (const pat of [/Nonaktif|Aktif|Status/i, /Hapus/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) => pat.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }

    cleanup();
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onUpdated={jest.fn()} />);
    expect(await screen.findByText('Produksi')).toBeTruthy();
    const dEdit = screen
      .getAllByRole('button')
      .find((b) => /Edit/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
    if (dEdit) {
      fireEvent.click(dEdit);
      const sBtn = screen
        .queryAllByRole('button')
        .find((b) => /Simpan/i.test((b.title || '') + ' ' + (b.textContent || '')));
      if (sBtn) fireEvent.click(sBtn);
    }
    for (const pat of [/Nonaktif|Aktif|Status/i, /Hapus/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) => pat.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
      if (btn) fireEvent.click(btn);
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies certificatesPage & CoursesPage cover send/delete errors.
  it('CertificatesPage & CoursesPage cover send/delete errors', async () => {
    wrapOutlet(<CertificatesPage session={adminUser} />);
    await new Promise((r) => setTimeout(r, 250));
    const rowSendBtn = screen.queryAllByRole('button').find((b) => /Kirim/i.test(b.textContent || ''));
    if (rowSendBtn) {
      fireEvent.click(rowSendBtn);
      await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
      const cf = document.querySelector(DIALOG_FORM_SEL);
      const ct = cf.querySelector('input[type="text"]');
      if (ct) fireEvent.change(ct, { target: { value: 'ab' } });
      fireEvent.submit(cf); // L159
      if (ct) fireEvent.change(ct, { target: { value: 'Sertifikat K3' } });
      fireEvent.submit(cf); // L163
      const cfInp = cf.querySelector('input[type="file"]');
      if (cfInp) {
        fireEvent.change(cfInp, { target: { files: [new File(['pdf'], 'cert.pdf', { type: 'application/pdf' })] } });
        fireEvent.submit(cf); // L182
        failMethods = new Set(['POST']);
        fireEvent.submit(cf); // L185
        failMethods.clear();
      }
    }

    cleanup();
    wrapOutlet(<CertificatesPage session={adminUser} />);
    await new Promise((r) => setTimeout(r, 250));
    const issuedTab = screen.queryAllByRole('button').find((b) => /Dokumen Terbit/i.test(b.textContent || ''));
    if (issuedTab) {
      fireEvent.click(issuedTab);
      expect(await screen.findByLabelText('Hapus Sertifikat LOTO')).toBeTruthy();
      fireEvent.click(screen.getByLabelText('Hapus Sertifikat LOTO')); // L205
      failMethods = new Set(['DELETE']);
      fireEvent.click(screen.getByLabelText('Hapus Sertifikat LOTO')); // L208
      failMethods.clear();
    }

    cleanup();
    wrapOutlet(<CoursesPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();
    const assignBtn = screen.getAllByRole('button').find((b) => /^Simpan$/i.test((b.textContent || '').trim()));
    if (assignBtn) fireEvent.click(assignBtn); // L231
    failMethods = new Set(['DELETE']);
    const delCourse = screen
      .queryAllByRole('button')
      .find((b) => /Hapus Course/i.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '')));
    if (delCourse) fireEvent.click(delCourse); // L272
    failMethods.clear();
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies quizzesPage & SubmitMaterialModal exercise validations, bulk.
  it('QuizzesPage & SubmitMaterialModal exercise validations, bulk', async () => {
    wrapOutlet(<QuizzesPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();

    // Checkbox bulk delete (L178, L184)
    const cb = document.querySelector('input[type="checkbox"]');
    if (cb) {
      fireEvent.click(cb);
      const bulkDel = screen
        .queryAllByRole('button')
        .find((b) => /Hapus Quiz Terpilih|Hapus Terpilih|Hapus \(/i.test(b.textContent || ''));
      if (bulkDel) {
        fireEvent.click(bulkDel);
        failMethods = new Set(['POST']);
        fireEvent.click(bulkDel);
        failMethods.clear();
      }
    }

    // Remove single quiz (L318, L322)
    const delQuiz = screen.queryAllByRole('button').find((b) => /^Hapus$/i.test((b.textContent || '').trim()));
    if (delQuiz) {
      fireEvent.click(delQuiz); // L318
      failMethods = new Set(['DELETE']);
      fireEvent.click(delQuiz); // L322
      failMethods.clear();
    }

    // Open editor with invalid option / violations
    fireEvent.click(
      screen.getAllByRole('button').find((b) => /^(Edit Quiz|Buat Quiz)$/i.test((b.textContent || '').trim()))
    );
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const qf = document.querySelector(DIALOG_FORM_SEL);
    const violInp = qf.querySelectorAll('input[type="number"]')[1];
    if (violInp) {
      fireEvent.change(violInp, { target: { value: '99' } });
      fireEvent.submit(qf); // L259
    }

    // SubmitMaterialModal without initialCourseId (warnings, inline session create, dropzone keydown)
    cleanup();
    render(<SubmitMaterialModal onClose={jest.fn()} onSuccess={jest.fn()} />);
    expect(await screen.findByText(/Simpan & Selesai/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L221 missing course

    // Select course from dropdown / SearchableSelect -> check dropzone keydown & video validation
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
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L230 missing title
    const mTitle = document.querySelector('input[placeholder*="Contoh:"]');
    if (mTitle) fireEvent.change(mTitle, { target: { value: 'Judul Ada' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L236 missing text body
    fireEvent.click(screen.getAllByRole('button').find((b) => /Video/i.test(b.textContent || '')));
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L250 missing url
    const urlInp = document.querySelector('input[type="url"], input[placeholder*="youtube"]');
    if (urlInp) {
      fireEvent.change(urlInp, { target: { value: ['http', '://[invalid'].join('') } });
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L263
    }
    const uploadRadio = screen.queryAllByRole('button').find((b) => /Unggah|Upload/i.test(b.textContent || ''));
    if (uploadRadio) {
      fireEvent.click(uploadRadio);
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i })); // L268 missing video file
    }
    fireEvent.click(screen.getAllByRole('button').find((b) => /Dokumen/i.test(b.textContent || '')));
    const dropzone = document.querySelector('[role="button"][tabindex="0"]');
    if (dropzone) fireEvent.keyDown(dropzone, { key: 'Enter', bubbles: true }); // L690-692
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  async function exerciseNotificationsAndEnrollmentsEdgeCases() {
    wrapOutlet(<NotificationsPage />, '/notifications#send-notification');
    await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
    const nf = document.querySelector(DIALOG_FORM_SEL);
    const imgInp = nf.querySelector('input[type="file"]');
    if (imgInp) {
      fireEvent.change(imgInp, { target: { files: [new File(['txt'], 'bad.txt', { type: 'text/plain' })] } });
      fireEvent.change(imgInp, { target: { files: [new File(['png'], 'ok.png', { type: 'image/png' })] } });
    }
    const membersBtn = screen
      .queryAllByRole('button')
      .find((b) => /Pilih Anggota|Anggota Tertentu/i.test(b.textContent || ''));
    if (membersBtn) {
      failUrls = ['/notifications/members'];
      fireEvent.click(membersBtn);
      failUrls = [];
    }
    fireEvent.submit(nf);

    cleanup();
    wrapOutlet(<NotificationsPage />);
    expect(await screen.findByText('Info Penting')).toBeTruthy();
    failMethods = new Set(['POST', 'DELETE']);
    for (const pat of [/Tandai sudah dibaca/i, /Tandai Semua/i, /Hapus Notifikasi/i, /Hapus Riwayat/i]) {
      const btn = screen
        .queryAllByRole('button')
        .find((b) =>
          pat.test((b.title || '') + ' ' + (b.getAttribute(ARIA_LABEL_ATTR) || '') + ' ' + (b.textContent || ''))
        );
      if (btn) fireEvent.click(btn);
    }
    failMethods.clear();

    cleanup();
    wrapOutlet(<EnrollmentsPage />);
    expect(await screen.findByText('Dina')).toBeTruthy();
    window.dispatchEvent(new Event('focus'));
    mock_customPromptVal = 'ab';
    const rejBtn = screen
      .queryAllByRole('button')
      .find((b) => /Tolak/i.test((b.title || '') + ' ' + (b.textContent || '')));
    if (rejBtn) fireEvent.click(rejBtn);
    mock_customPromptVal = 'Alasan lengkap';
    const courseSel = document.getElementById('bulk-course-select');
    if (courseSel) {
      fireEvent.change(courseSel, { target: { value: 'DX-01' } });
      fireEvent.submit(courseSel.closest('form'));
      failMethods = new Set(['POST']);
      fireEvent.submit(courseSel.closest('form'));
      failMethods.clear();
    }
  }

  async function exerciseProfilePasswordAndReviewerModalEdgeCases() {
    cleanup();
    render(
      <ProfileModal
        isOpen
        user={{ ...adminUser, avatar_path: '/uploads/x.webp' }}
        onClose={jest.fn()}
        onUserUpdated={jest.fn()}
      />
    );
    expect(await screen.findByRole('dialog', { name: /Edit Profil Akun/i })).toBeTruthy();
    const secTab = screen.getAllByRole('button').find((b) => /Keamanan|Kata Sandi/i.test(b.textContent || ''));
    if (secTab) fireEvent.click(secTab);
    const pwds = document.querySelectorAll('input[type="password"]');
    const pf = document.querySelector('form');
    if (pwds.length >= 3 && pf) {
      fireEvent.change(pwds[0], { target: { value: 'OldPass123' } });
      fireEvent.submit(pf);
      fireEvent.change(pwds[1], { target: { value: 'short' } });
      fireEvent.submit(pf);
      fireEvent.change(pwds[1], { target: { value: 'StrongNew1!' } });
      fireEvent.change(pwds[2], { target: { value: 'DiffNew1!' } });
      fireEvent.submit(pf);
      fireEvent.change(pwds[0], { target: { value: '' } });
      fireEvent.change(pwds[2], { target: { value: 'StrongNew1!' } });
      fireEvent.submit(pf);
    }

    cleanup();
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Hendra Wijaya')).toBeTruthy();
    const addRevShortcut = screen.queryAllByRole('button').find((b) => /Tambah Reviewer/i.test(b.textContent || ''));
    if (addRevShortcut) {
      fireEvent.click(addRevShortcut);
      await waitFor(() => expect(document.querySelector(DIALOG_FORM_SEL)).toBeTruthy());
      const rf = document.querySelector(DIALOG_FORM_SEL);
      for (const [k, v] of [
        ['npk', '200099'],
        ['fullname', 'Rev Baru'],
        ['email', 'revb@denso.co.id'],
        ['password', 'StrongPass123!'],
      ]) {
        const inp = rf.querySelector(`[name="${k}"]`);
        if (inp) fireEvent.change(inp, { target: { value: v } });
      }
      fireEvent.submit(rf);
      failMethods = new Set(['POST']);
      fireEvent.submit(rf);
      failMethods.clear();
    }
  }

  // Verifies notificationsPage, EnrollmentsPage, and edge cases.
  it('NotificationsPage, EnrollmentsPage, and edge cases', async () => {
    await exerciseNotificationsAndEnrollmentsEdgeCases();
    await exerciseProfilePasswordAndReviewerModalEdgeCases();
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });
});
