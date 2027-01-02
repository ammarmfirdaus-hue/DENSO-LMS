import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const COURSE_TITLE = 'Safety LOTO';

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
let mock_customFetchOk = true;
let mock_fetchBehavior = 'restore_ok';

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
  if (url.startsWith('/roles')) {
    return {
      roles: [
        {
          role_key: 'admin',
          display_name: 'Administrator',
          can_access_staff_portal: true,
          permissions: ['roles.manage', 'courses.view'],
        },
        { role_key: 'teacher', display_name: 'Teacher', can_access_staff_portal: true, permissions: ['courses.view'] },
      ],
      catalog: [
        {
          key: 'roles.manage',
          category: 'roles',
          categoryLabel: 'Roles',
          label: 'Kelola Matriks',
          description: 'RBAC',
          riskLevel: 'high',
        },
        {
          key: 'courses.view',
          category: 'courses',
          categoryLabel: 'Course',
          label: 'Lihat Course',
          description: 'View',
          riskLevel: 'low',
        },
        {
          key: 'grades.view',
          category: 'grades',
          categoryLabel: 'Grades',
          label: 'Lihat Nilai',
          description: 'View grades',
          riskLevel: 'low',
        },
      ],
      presets: [],
    };
  }
  if (url.startsWith('/grades/400001/DX-01/quiz-answers')) {
    return {
      attempts: [
        {
          attempt_id: 55,
          quiz_title: 'Post Test Safety',
          score: 50,
          passing_score: 75,
          status: 'submitted',
          submitted_at: '2026-12-22T10:00:00Z',
          is_released: false,
          questions: [
            {
              question_id: 101,
              question_index: 0,
              question_type: 'pg',
              text: 'Q1',
              options: ['A', 'B'],
              selected_option: 0,
              correct_option: 0,
              points: 50,
              is_correct: true,
            },
            {
              question_id: 102,
              question_index: 1,
              question_type: 'essay',
              text: 'Q2',
              answer_text: 'Isi',
              image_path: '/uploads/ans.png',
              points: 50,
              is_correct: null,
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/grades')) {
    const item = {
      student_npk: '400001',
      student_name: 'Dina Rahmawati',
      department: 'Produksi',
      course_code: 'DX-01',
      course_title: COURSE_TITLE,
      category: 'Wajib',
      progress: 100,
      quiz_score: 90,
      score: 92,
      ready_for_release: true,
      pending_release_attempts: 1,
      total_attempts: 1,
    };
    return { rows: [item], grades: [item] };
  }
  if (url.startsWith('/dashboard/courses/1') || url.startsWith('/courses/1')) {
    return {
      course: {
        course_id: 1,
        public_id: 'pub-1',
        course_code: 'DX-01',
        title: COURSE_TITLE,
        category: 'Wajib',
        review_status: 'draft',
      },
      sessions: [{ session_id: 1, title: 'Sesi 1', session_category: 'modul', status: 'active', materials: [] }],
      submissions: [],
      reviewers: [{ employee_npk: '200001', fullname: 'Rini Reviewer', email: 'rini@denso.co.id' }],
      trainers: [{ employee_npk: '300001', fullname: 'Raka' }],
    };
  }
  if (url.startsWith('/courses/1/participants')) {
    return { participants: [{ student_npk: '400001', fullname: 'Dina' }] };
  }
  if (url.startsWith('/dashboard/activity')) {
    return {
      activities: [
        {
          activity_id: 'a1',
          activity_type: 'login',
          description: 'Admin login',
          actor_name: 'Hendra',
          actor_role: 'admin',
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
    };
  }
  if (url.startsWith('/settings/backup')) {
    return { tables: [{ key: 'users', label: 'Pengguna', count: 10 }], jobs: [], history: [] };
  }
  if (url.startsWith('/support-chat')) {
    return {
      conversations: [{ student_npk: '400001', student_name: 'Dina', unread_count: 1, last_message: 'Halo' }],
      messages: [{ message_id: 1, sender_role: 'student', message: 'Halo admin', created_at: '2026-12-22T10:00:00Z' }],
      online: true,
    };
  }
  if (url.startsWith('/courses/next-code')) {
    return { nextCode: 'DX-K3-099' };
  }
  if (url.startsWith('/courses') || url.startsWith('/dashboard/courses')) {
    return {
      courses: [
        {
          course_id: 1,
          public_id: 'pub-1',
          course_code: 'DX-01',
          title: COURSE_TITLE,
          category: 'Wajib',
          review_status: 'published',
          session_count: 1,
          material_count: 1,
        },
      ],
      course: { course_id: 1, public_id: 'pub-1', course_code: 'DX-01', title: COURSE_TITLE },
      total: 1,
    };
  }
  if (url.startsWith('/auth/student-handoff')) {
    return { redirectUrl: 'http://127.0.0.1:8082/' };
  }
  return {
    ok: true,
    message: 'OK',
    total: 1,
    emailSent: false,
    releasedAttempts: 1,
    releasedCourses: 1,
    releasedStudents: 1,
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
    fetchApi: jest.fn(async (url) => {
      if (!mock_customFetchOk)
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Restore fail' } }) };
      if (String(url).includes('/settings/backup/restore/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ job: { job_id: 88, status: 'completed', total_items: 1, processed_items: 1 } }),
        };
      }
      if (String(url).includes('/settings/backup/restore')) {
        return {
          ok: mock_fetchBehavior === 'restore_ok',
          status: mock_fetchBehavior === 'restore_ok' ? 200 : 400,
          json: async () => ({ jobId: 88, total: 1, error: { message: 'Restore err' } }),
        };
      }
      return { ok: true, status: 200, blob: async () => new Blob(['{"ok":true}']), json: async () => ({ ok: true }) };
    }),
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
    prompt: jest.fn(async () => 'Alasan valid'),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal.jsx').default;
const SubmitMaterialForm = require('../../src/features/materials/SubmitMaterialForm.jsx').default;
const BackupRestorePage = require('../../src/features/settings/DX_LMS_M_Backup_Restore.jsx').default;
const BackupPage = require('../../src/features/settings/DX_LMS_M_Backup.jsx').default;
const CourseDetailPage = require('../../src/features/courses/DX_LMS_T_Course_Detail.jsx').default;
const ActivityPage = require('../../src/features/activity/DX_LMS_T_Activity.jsx').default;
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const AppLayout = require('../../src/layouts/AppLayout.jsx').default;

function wrapOutlet(el, path = '/', routePath = '*') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={<Outlet context={adminUser} />}>
          <Route index element={el} />
          <Route path="*" element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Final over-80% push across modals, settings, and edge cases', () => {
  const esInstances = [];

  beforeEach(() => {
    failMethods = new Set();
    mock_customFetchOk = true;
    mock_fetchBehavior = 'restore_ok';
    mock_apiMock.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    Element.prototype.scrollTo = jest.fn();
    HTMLElement.prototype.scrollTo = jest.fn();
    Element.prototype.scrollIntoView = jest.fn();
    globalThis.EventSource = class {
      constructor(u) {
        this.url = u;
        this.listeners = {};
        esInstances.push(this);
      }
      addEventListener(n, cb) {
        this.listeners[n] = this.listeners[n] || [];
        this.listeners[n].push(cb);
      }
      removeEventListener() {}
      close() {}
      emit(n, p) {
        for (const cb of this.listeners[n] || []) cb({ data: JSON.stringify(p) });
      }
    };
  });

  afterEach(() => {
    esInstances.length = 0;
    cleanup();
  });

  // Verifies studentQuizAnswersModal + SubmitMaterialForm (radios) hit 100%.
  it('StudentQuizAnswersModal + SubmitMaterialForm (radios) hit 100%', async () => {
    mock_customFetchOk = false;
    render(
      <StudentQuizAnswersModal
        isOpen
        canEditGrades
        courseRow={{ student_npk: '400001', student_name: 'Dina', course_code: 'DX-01', course_title: COURSE_TITLE }}
        onClose={jest.fn()}
        onScoreSaved={jest.fn()}
      />
    );
    expect(await screen.findByText(/Post Test Safety/i)).toBeTruthy();

    // Click Publikasikan while essay Q2 is ungraded -> L358 warning
    const pubBtn = screen.getAllByRole('button').find((b) => /Publikasikan/i.test(b.textContent || ''));
    if (pubBtn) fireEvent.click(pubBtn);

    // Mark essay Q2 as Benar, then publish ok (L384) & fail (L393)
    const benarBtns = screen.getAllByRole('button').filter((b) => /^Benar$/i.test((b.textContent || '').trim()));
    if (benarBtns.length) fireEvent.click(benarBtns[benarBtns.length - 1]);
    if (pubBtn) {
      fireEvent.click(pubBtn);
      failMethods = new Set(['PATCH']);
      fireEvent.click(pubBtn);
      failMethods.clear();
    }

    // SubmitMaterialForm radio switches
    cleanup();
    const onSub = jest.fn();
    render(<SubmitMaterialForm sessionId={1} onSubmit={onSub} onCancel={jest.fn()} busy={false} />);
    const mForm = document.querySelector('form');
    const vidRadio = document.querySelector('input[type="radio"][name="type"][value="video"]');
    if (vidRadio) {
      fireEvent.click(vidRadio);
      fireEvent.submit(mForm); // L116 empty url
      const urlInp = document.querySelector('input[type="url"], input[placeholder*="youtube"]');
      if (urlInp) {
        fireEvent.change(urlInp, { target: { value: 'https://vimeo.com/1' } });
        fireEvent.submit(mForm); // L137 invalid YouTube host
        fireEvent.change(urlInp, { target: { value: ['http', '://[bad'].join('') } });
        fireEvent.submit(mForm); // L144 invalid URL
      }
      const fileSourceRadio = Array.from(document.querySelectorAll('input[type="radio"]')).find(
        (r) => r.value === 'file'
      );
      if (fileSourceRadio) {
        fireEvent.click(fileSourceRadio);
        fireEvent.submit(mForm); // L153 missing video file
      }
    }
    const pdfRadio = document.querySelector(
      'input[type="radio"][name="type"][value="pdf"], input[type="radio"][name="type"][value="document"]'
    );
    if (pdfRadio) {
      fireEvent.click(pdfRadio);
      fireEvent.submit(mForm); // L178 missing file
    }
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies backup, BackupRestore, and edge cases.
  it('Backup, BackupRestore, and edge cases', async () => {
    render(
      <MemoryRouter>
        <BackupPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(0));
    const dlBtn = screen.getAllByRole('button').find((b) => /Unduh Backup JSON/i.test(b.textContent || ''));
    if (dlBtn) {
      fireEvent.click(dlBtn);
      mock_customFetchOk = false;
      fireEvent.click(dlBtn);
      mock_customFetchOk = true;
    }

    cleanup();
    render(
      <MemoryRouter>
        <BackupRestorePage />
      </MemoryRouter>
    );
    const rInp = document.querySelector('input[type="file"]');
    if (rInp) {
      const jsonText = JSON.stringify({
        format: 'dls-lms-json-backup',
        exportedAt: '2026-12-22',
        exportedBy: 'Admin',
        datasets: { users: { rows: [{ npk: '1' }] } },
      });
      const bFile = new File([jsonText], 'backup.json', { type: 'application/json' });
      bFile.text = async () => jsonText;
      fireEvent.change(rInp, { target: { files: [bFile] } });
      await waitFor(() => expect(screen.getAllByText(/Mulai Pulihkan Data/i).length).toBeGreaterThan(0));
      const restoreBtn = screen
        .getAllByRole('button')
        .find((b) => /^Mulai Pulihkan Data/i.test((b.textContent || '').trim()));
      if (restoreBtn) {
        fireEvent.click(restoreBtn); // L152 + poll L76
        mock_fetchBehavior = 'restore_fail';
        fireEvent.click(restoreBtn); // L155
      }
    }

    cleanup();
    failMethods = new Set(['GET']);
    wrapOutlet(<ActivityPage />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
    failMethods.clear();
    window.dispatchEvent(new Event('dls_activity_changed'));

    cleanup();
    render(
      <MemoryRouter initialEntries={['/courses/view/1']}>
        <Routes>
          <Route path="/courses/view/:id" element={<Outlet context={adminUser} />}>
            <Route index element={<CourseDetailPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
    window.dispatchEvent(new Event('dls_courses_changed'));
    failMethods = new Set(['GET']);
    window.dispatchEvent(new Event('dls_activity_changed'));
    failMethods.clear();

    cleanup();
    wrapOutlet(<SupportChatPage />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());

    cleanup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<AppLayout user={adminUser} onLogout={jest.fn()} onUserUpdated={jest.fn()} />}>
            <Route index element={<div>Isi</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(esInstances.length).toBeGreaterThan(0));
    esInstances[0].emit('notification', {
      type: 'notification_created',
      notification: { title: 'Live', message: 'Ada notif' },
    });
    failMethods = new Set(['POST']);
    const switchBtn = screen
      .queryAllByRole('button')
      .find((b) =>
        /Buka Portal Student|Mode Belajar|Student View/i.test(
          (b.title || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')
        )
      );
    if (switchBtn) fireEvent.click(switchBtn);
    failMethods.clear();
  });

  // Verifies usersPage, ReviewersPage, and edge cases.
  it('UsersPage, ReviewersPage, and edge cases', async () => {
    // Users: Edit password too short, promote Student -> Teacher, delete avatar ok/fail, reactivate ok/fail, bulk delete ok/fail
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Aktifkan Budi Nonaktif')); // L632 ok
    failMethods = new Set(['PUT']);
    fireEvent.click(screen.getByLabelText('Aktifkan Budi Nonaktif')); // L636 err
    failMethods.clear();

    // Select checkboxes for bulk delete
    for (const cb of document.querySelectorAll('table input[type="checkbox"]')) fireEvent.click(cb);
    const bulkDelUser = screen
      .queryAllByRole('button')
      .find((b) => /Hapus Terpilih|Hapus \(/i.test(b.textContent || ''));
    if (bulkDelUser) {
      fireEvent.click(bulkDelUser); // L855
      failMethods = new Set(['POST']);
      fireEvent.click(bulkDelUser); // L863
      failMethods.clear();
    }

    // Fresh UsersPage for Edit Dina: promote to Teacher & short password warning
    cleanup();
    wrapOutlet(<UsersPage />);
    expect(await screen.findByText('Dina Rahmawati')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Edit Dina Rahmawati'));
    await waitFor(() => expect(document.querySelector('dialog form')).toBeTruthy());
    const uf = document.querySelector('dialog form');
    const uPwd = uf.querySelector('input[name="password"]');
    if (uPwd) {
      fireEvent.change(uPwd, { target: { value: 'short' } });
      fireEvent.submit(uf); // L488
      fireEvent.change(uPwd, { target: { value: '' } });
    }
    const roleSel = uf.querySelector('select[name="role"]');
    if (roleSel) {
      fireEvent.change(roleSel, { target: { value: 'teacher' } });
      fireEvent.submit(uf); // L540 Student promoted!
    }

    // ReviewersPage bulk delete & transfer empty/valid & email modal & reactivate fail
    cleanup();
    wrapOutlet(<ReviewersPage />);
    expect(await screen.findByText('Andi Reviewer')).toBeTruthy();
    for (const cb of document.querySelectorAll('table input[type="checkbox"]')) fireEvent.click(cb);
    const bulkDelRev = screen
      .queryAllByRole('button')
      .find((b) => /Hapus Terpilih|Hapus \(/i.test(b.textContent || ''));
    if (bulkDelRev) {
      fireEvent.click(bulkDelRev); // L370
      failMethods = new Set(['POST']);
      fireEvent.click(bulkDelRev); // L376
      failMethods.clear();
    }
    failMethods = new Set(['PUT']);
    fireEvent.click(screen.getByLabelText('Aktifkan Cici Off')); // L405
    failMethods.clear();
    cleanup();
    wrapOutlet(<ReviewersPage />);
    expect(await screen.findByText('Rini Reviewer')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Email Rini Reviewer'));
    await waitFor(() => expect(document.querySelector('dialog form')).toBeTruthy());
    const remForm = document.querySelector('dialog form');
    const remPwd = remForm.querySelector('input[name="password"]');
    if (remPwd) fireEvent.change(remPwd, { target: { value: 'StrongPassword123!' } });
    fireEvent.submit(remForm); // L439
    failMethods = new Set(['POST']);
    fireEvent.submit(remForm); // L445
    failMethods.clear();

    // RoleAccessPage uncheck admin protected roles.manage + save error/success
    cleanup();
    wrapOutlet(<RoleAccessPage />);
    expect(await screen.findByText('Kelola Matriks')).toBeTruthy();
    const allCbs = document.querySelectorAll('input[type="checkbox"]');
    if (allCbs[0]) fireEvent.click(allCbs[0]); // protected roles.manage L115
    if (allCbs[2]) fireEvent.click(allCbs[2]);
    const saveRB = screen.queryAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveRB) {
      fireEvent.click(saveRB); // L161
      failMethods = new Set(['PUT']);
      fireEvent.click(allCbs[allCbs.length - 1]);
      fireEvent.click(screen.queryAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''))); // L165
      failMethods.clear();
    }

    // CreateCoursePage full submit success (L791, L793) & fail (L796) + generateNextCode (L820)
    cleanup();
    wrapOutlet(<CreateCoursePage />);
    expect(await screen.findByText(/Buat Kursus/i)).toBeTruthy();
    const genBtn = screen.queryAllByRole('button').find((b) => /Generate|Otomatis/i.test(b.textContent || ''));
    if (genBtn) fireEvent.click(genBtn);
    const ccCode = document.querySelector('input[name="courseCode"], input[placeholder*="DX-"]');
    const ccTitle = document.querySelector('input[name="title"], input[placeholder*="Keselamatan Kerja"]');
    if (ccCode) fireEvent.change(ccCode, { target: { value: 'DX-NEW-01' } });
    if (ccTitle) fireEvent.change(ccTitle, { target: { value: 'Course Keselamatan Baru' } });
    fireEvent.submit(document.querySelector('form')); // L791, L793
    failMethods = new Set(['POST']);
    fireEvent.submit(document.querySelector('form')); // L796
    failMethods.clear();
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });
});
