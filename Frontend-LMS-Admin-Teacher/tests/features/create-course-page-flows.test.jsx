import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

const adminUser = {
  npk: '100001',
  name: 'Hendra Wijaya',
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

jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  authToken: () => null,
  storeApiBaseUrl: jest.fn(),
  api: jest.fn(async (url) => {
    if (url.startsWith('/org-units')) {
      return {
        departments: [{ department_id: 1, name: 'Produksi', is_active: true }],
        positions: [{ position_id: 1, department_id: 1, name: 'Operator', is_active: true }],
        plants: [{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }],
      };
    }
    if (url.startsWith('/courses')) {
      return {
        courses: [
          {
            course_id: 1,
            course_code: 'DX-01',
            title: 'Safety LOTO',
            category: 'Wajib',
            review_status: 'draft',
            session_count: 1,
            material_count: 1,
          },
        ],
        course: { course_id: 1, course_code: 'DX-01', title: 'Safety LOTO', category: 'Wajib', review_status: 'draft' },
        sessions: [{ session_id: 1, title: 'Modul 1', session_category: 'modul', status: 'active', materials: [] }],
      };
    }
    if (url.startsWith('/reviewers')) {
      return {
        reviewers: [
          {
            employee_npk: '200001',
            fullname: 'Rini',
            email: 'rini@denso-lms.co.id',
            status: 'active',
            active_reviews: 0,
          },
        ],
      };
    }
    if (url.startsWith('/users')) {
      return {
        users: [
          {
            employee_npk: '300001',
            fullname: 'Raka',
            email: 'raka@denso-lms.co.id',
            role: 'teacher',
            status: 'active',
            department: 'Produksi',
          },
          {
            employee_npk: '400001',
            fullname: 'Dina',
            email: 'dina@denso-lms.co.id',
            role: 'student',
            status: 'active',
            department: 'Produksi',
          },
        ],
      };
    }
    if (url.startsWith('/reviewer-portal')) {
      return {
        reviewer: { name: 'Rini', email: 'rini@denso-lms.co.id' },
        courses: [],
      };
    }
    return { items: [], users: [], courses: [], requests: [], notifications: [], sessions: [], threads: [] };
  }),
  fetchApi: jest.fn(async () => ({ ok: true, json: async () => ({}) })),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const CreateCoursePage = require('../../src/features/courses/DX_LMS_T_Course_Create.jsx').default;
const CreateUserPage = require('../../src/features/users/DX_LMS_M_User_Create.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor.jsx').default;
const QuestionFormModal = require('../../src/features/quizzes/components/QuestionFormModal.jsx').default;
const ReviewerPortal = require('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal.jsx').default;

function renderWithOutlet(element) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={adminUser} />}>
          <Route index element={element} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Course creation, material modal, quiz editors, and reviewer portal', () => {
  afterEach(() => {
    cleanup();
  });

  // renders CreateCoursePage and CreateUserPage.
  it('renders CreateCoursePage and CreateUserPage', async () => {
    renderWithOutlet(<CreateCoursePage />);
    renderWithOutlet(<CreateUserPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(50));
  });

  // renders SubmitMaterialModal when open.
  it('renders SubmitMaterialModal when open', async () => {
    render(
      <SubmitMaterialModal
        isOpen
        onClose={jest.fn()}
        onSubmitted={jest.fn()}
        courses={[{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }]}
        reviewers={[{ employee_npk: '200001', fullname: 'Rini' }]}
      />
    );
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
  });

  // renders PostTestEditor and QuestionFormModal.
  it('renders PostTestEditor and QuestionFormModal', async () => {
    const onChange = jest.fn();
    render(
      <PostTestEditor
        quiz={{
          title: 'Post Test',
          description: '',
          passingScore: 75,
          maxTabViolations: 3,
          status: 'published',
          questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
        }}
        onChange={onChange}
      />
    );
    render(
      <QuestionFormModal
        isOpen
        onClose={jest.fn()}
        onSave={jest.fn()}
        initialQuestion={{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }}
      />
    );
    await waitFor(() => expect(screen.getAllByText(/Post Test|Pertanyaan/i).length).toBeGreaterThan(0));
  });

  // renders ReviewerPortal.
  it('renders ReviewerPortal', async () => {
    render(
      <MemoryRouter initialEntries={['/reviewer']}>
        <Routes>
          <Route path="/reviewer" element={<ReviewerPortal />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
  });
});
