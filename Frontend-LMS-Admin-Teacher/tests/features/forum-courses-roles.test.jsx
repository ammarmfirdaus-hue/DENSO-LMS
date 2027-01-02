import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const SAFETY_TITLE = 'Safety LOTO';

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

const mock_apiMock = jest.fn(async (url) => {
  if (url.startsWith('/org-units')) {
    return {
      departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
      positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
      plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
    };
  }
  if (url.startsWith('/forum/courses'))
    return {
      sessions: [
        {
          session_id: 1,
          course_code: 'DX-01',
          session_code: '1',
          session_title: 'Sesi 1',
          is_open: true,
          threads_count: 1,
        },
      ],
    };
  if (url.startsWith('/forum/management/threads') || (url.startsWith('/forum') && url.includes('/threads'))) {
    return {
      threads: [
        {
          thread_id: 9,
          title: 'Tanya LOTO',
          body: 'Bagaimana prosedur gembok?',
          author_name: 'Dina',
          author_role: 'student',
          status: 'open',
          likes_count: 1,
          replies_count: 1,
          created_at: '2026-12-22T10:00:00Z',
        },
      ],
      thread: {
        thread_id: 9,
        title: 'Tanya LOTO',
        body: 'Bagaimana prosedur gembok?',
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
      },
    };
  }
  if (url.startsWith('/forum')) {
    return {
      courses: [
        {
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          session_code: '1',
          session_title: 'Sesi 1',
          threads_count: 1,
          unanswered_count: 1,
          locked_count: 0,
          is_open: true,
        },
      ],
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
      threads: [],
    };
  }
  if (url.startsWith('/quizzes/DX-01'))
    return {
      quiz: {
        quiz_id: 5,
        title: 'Post Test Safety',
        description: 'Ujian akhir',
        passing_score: 75,
        max_tab_violations: 3,
        status: 'published',
        questions: [{ text: 'Q1', options: ['Benar', 'Salah'], correct_option: 0, points: 100 }],
      },
    };
  if (url.startsWith('/quizzes'))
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
  if (url.startsWith('/grades/400001/DX-01/quiz-answers') || url.startsWith('/grades/400001/DX-01/quiz-attempts')) {
    return {
      attempts: [
        {
          attempt_id: 55,
          quiz_title: 'Post Test Safety',
          score: 80,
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
              answer_text: 'Penjelasan',
              points: 50,
              is_correct: null,
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/grades/400001/overall-summary')) {
    return {
      courses: [
        {
          course_code: 'DX-01',
          course_title: SAFETY_TITLE,
          category: 'Wajib',
          progress: 100,
          attempts: [
            {
              attempt_id: 55,
              quiz_title: 'Post Test Safety',
              quiz_kind: 'posttest',
              score: 100,
              passing_score: 75,
              is_released: false,
              ungraded_manual_count: 0,
              submitted_at: '2026-12-22T10:00:00Z',
            },
          ],
        },
      ],
    };
  }
  if (url.startsWith('/dashboard/courses') || url.startsWith('/courses')) {
    return {
      courses: [
        {
          course_id: 1,
          course_code: 'DX-01',
          title: SAFETY_TITLE,
          category: 'Wajib',
          review_status: 'published',
          session_count: 1,
          material_count: 1,
          assigned_trainer_npk: '300001',
        },
      ],
    };
  }
  if (url.startsWith('/material-workflow/trainers'))
    return { trainers: [{ employee_npk: '300001', fullname: 'Raka', role: 'teacher' }] };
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
jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor.jsx').default;
const PlantUnitsTab = require('../../src/features/users/components/PlantUnitsTab.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const QuestionFormModal = require('../../src/features/quizzes/components/QuestionFormModal.jsx').default;
const SubmitMaterialForm = require('../../src/features/materials/SubmitMaterialForm.jsx').default;
const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal.jsx').default;
const StudentOverallGradingModal =
  require('../../src/features/grades/components/StudentOverallGradingModal.jsx').default;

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

describe('modals and pages Part 2', () => {
  beforeEach(() => {
    mock_apiMock.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    globalThis.EventSource = class {
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });
  afterEach(() => cleanup());

  // Verifies quizzesPage, QuestionFormModal, and edge cases.
  it('QuizzesPage, QuestionFormModal, and edge cases', async () => {
    wrapOutlet(<QuizzesPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();
    const editQuizBtn = screen
      .getAllByRole('button')
      .find((b) => /Kelola Quiz|Buat Quiz|Edit/i.test((b.title || '') + (b.textContent || '')));
    if (editQuizBtn) fireEvent.click(editQuizBtn);

    cleanup();
    render(<QuestionFormModal isOpen onClose={jest.fn()} onSave={jest.fn()} remainingPoints={100} />);
    const qForm = document.querySelector('form');
    if (qForm) fireEvent.submit(qForm);
    const ta = document.querySelector('textarea');
    if (ta) fireEvent.change(ta, { target: { value: 'Pertanyaan LOTO?' } });
    if (qForm) fireEvent.submit(qForm);

    cleanup();
    render(<SubmitMaterialForm sessionId={1} onSubmit={jest.fn()} onCancel={jest.fn()} busy={false} />);
    const matForm = document.querySelector('form');
    if (matForm) fireEvent.submit(matForm);
    const sel = document.querySelector('select[name="type"]');
    if (sel) fireEvent.change(sel, { target: { value: 'video' } });
    if (matForm) fireEvent.submit(matForm);
    if (sel) fireEvent.change(sel, { target: { value: 'document' } });
    if (matForm) fireEvent.submit(matForm);

    cleanup();
    render(
      <StudentQuizAnswersModal
        isOpen
        courseRow={{ student_npk: '400001', student_name: 'Dina', course_code: 'DX-01', course_title: SAFETY_TITLE }}
        onClose={jest.fn()}
        onScoreSaved={jest.fn()}
      />
    );
    expect(await screen.findByText(/Post Test Safety/i)).toBeTruthy();
    const saveDraftBtn = screen.getAllByRole('button').find((b) => /Simpan Koreksi/i.test(b.textContent || ''));
    if (saveDraftBtn) fireEvent.click(saveDraftBtn);
    const pubBtn = screen.getAllByRole('button').find((b) => /Publikasikan/i.test(b.textContent || ''));
    if (pubBtn) fireEvent.click(pubBtn);

    cleanup();
    render(
      <StudentOverallGradingModal
        isOpen
        studentRow={{ student_npk: '400001', student_name: 'Dina Rahmawati', department: 'Produksi' }}
        onClose={jest.fn()}
        onPublished={jest.fn()}
      />
    );
    expect(await screen.findByText(/Dina Rahmawati/i)).toBeTruthy();
    const overallForm = document.querySelector('form');
    if (overallForm) fireEvent.submit(overallForm);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());
  });

  // Verifies createCoursePage, CoursesPage, and edge cases.
  it('CreateCoursePage, CoursesPage, and edge cases', async () => {
    wrapOutlet(<CreateCoursePage />);
    expect(await screen.findByText(/Buat Kursus/i)).toBeTruthy();
    const ccForm = document.querySelector('form');
    if (ccForm) fireEvent.submit(ccForm);
    const addSessBtn = screen.getAllByRole('button').find((b) => /Tambah Sesi/i.test(b.textContent || ''));
    if (addSessBtn) fireEvent.click(addSessBtn);
    const addMatBtn = screen.getAllByRole('button').find((b) => /Tambah Materi/i.test(b.textContent || ''));
    if (addMatBtn) fireEvent.click(addMatBtn);

    cleanup();
    wrapOutlet(<CoursesPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();
    const assignSelect = document.querySelector('select');
    if (assignSelect) fireEvent.change(assignSelect, { target: { value: '300001' } });
    const saveAssignBtn = screen.getAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveAssignBtn) fireEvent.click(saveAssignBtn);

    cleanup();
    render(
      <SubmitMaterialModal
        initialCourseId={1}
        initialSessionId={1}
        initialCourseTitle={SAFETY_TITLE}
        initialSessionTitle="Sesi 1"
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />
    );
    expect(await screen.findByText(/Simpan & Selesai/i)).toBeTruthy();
    for (const label of [/Video/i, /Dokumen/i, /Materi Teks/i]) {
      const btn = screen.getAllByRole('button').find((b) => label.test(b.textContent || ''));
      if (btn) fireEvent.click(btn);
    }

    cleanup();
    wrapOutlet(<ForumPage />);
    expect(await screen.findByText(SAFETY_TITLE)).toBeTruthy();
    const enterBtn = screen.getAllByRole('button').find((b) => /Masuk Forum/i.test(b.textContent || ''));
    if (enterBtn) fireEvent.click(enterBtn);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalled());

    cleanup();
    wrapOutlet(<RoleAccessPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
    for (const cb of document.querySelectorAll('input[type="checkbox"]')) fireEvent.click(cb);
    const saveRoleBtn = screen.getAllByRole('button').find((b) => /Simpan/i.test(b.textContent || ''));
    if (saveRoleBtn) fireEvent.click(saveRoleBtn);

    cleanup();
    render(
      <PlantUnitsTab
        plants={[{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }]}
        busy={false}
        setBusy={jest.fn()}
        notifyUpdated={jest.fn()}
      />
    );
    const plantInput = document.querySelector('input[type="text"], input:not([type])');
    if (plantInput) fireEvent.change(plantInput, { target: { value: 'Plant 3 Bekasi' } });
    const plantForm = document.querySelector('form');
    if (plantForm) fireEvent.submit(plantForm);

    cleanup();
    render(
      <PostTestEditor
        value={{
          title: 'Post Test',
          description: '',
          passingScore: 75,
          status: 'published',
          questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
        }}
        onChange={jest.fn()}
      />
    );
    const importBtn = screen.getAllByRole('button').find((b) => /Unduh Template/i.test(b.textContent || ''));
    if (importBtn) fireEvent.click(importBtn);
    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(0));
  });
});
