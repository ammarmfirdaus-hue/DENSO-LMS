import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';

if (typeof globalThis.EventSource === 'undefined') {
  globalThis.EventSource = class {
    addEventListener() {}
    removeEventListener() {}
    close() {}
  };
}

const mock_adminUser = {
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
    if (url.startsWith('/jobs')) return { jobs: [], events: [] };
    if (url.startsWith('/roles')) {
      return {
        roles: [
          {
            role_key: 'admin',
            display_name: 'Administrator',
            can_access_staff_portal: true,
            permissions: mock_adminUser.permissions,
          },
          {
            role_key: 'teacher',
            display_name: 'Teacher',
            can_access_staff_portal: true,
            permissions: ['courses.view'],
          },
        ],
        catalog: [
          {
            key: 'courses.view',
            category: 'courses',
            categoryLabel: 'Course',
            label: 'Lihat Course',
            description: 'Desc',
            riskLevel: 'low',
          },
        ],
        presets: [],
      };
    }
    if (url.startsWith('/settings/api-base')) return { apiBaseUrl: 'http://127.0.0.1:3001/api/v1' };
    if (url.startsWith('/activity'))
      return {
        activities: [
          {
            activity_id: 'e-1',
            activity_type: 'Login',
            description: 'Admin login',
            actor_name: 'Hendra',
            actor_role: 'admin',
            created_at: '2026-12-22T10:00:00Z',
          },
        ],
      };
    if (url.startsWith('/certificates/eligible-students')) {
      return {
        items: [
          {
            student_id: 1,
            student_npk: '400001',
            student_name: 'Dina',
            department: 'Produksi',
            completed_courses_count: 1,
            certificates_count: 0,
            pending_courses_count: 1,
            courses: [],
          },
        ],
      };
    }
    if (url.startsWith('/certificates')) return { items: [] };
    if (url.startsWith('/courses'))
      return {
        courses: [
          {
            course_id: 1,
            course_code: 'DX-01',
            title: 'Safety',
            category: 'Wajib',
            review_status: 'published',
            session_count: 2,
            material_count: 3,
          },
        ],
      };
    if (url.startsWith('/enrollments')) return { requests: [], courses: [] };
    if (url.startsWith('/reviewers'))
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
    if (url.startsWith('/users'))
      return {
        users: [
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
    if (url.startsWith('/grades')) return { grades: [], courses: [], rows: [] };
    if (url.startsWith('/forum')) return { courses: [], sessions: [], threads: [] };
    if (url.startsWith('/quizzes')) return { courses: [], quizzes: [] };
    if (url.startsWith('/notifications')) return { notifications: [], recipients: [] };
    return { items: [], users: [], courses: [] };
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

const OrgUnitsModal = require('../../src/features/users/components/OrgUnitsModal.jsx').default;
const JobsCenter = require('../../src/components/JobsCenter.jsx').default;
const ProfileModal = require('../../src/components/ProfileModal.jsx').default;
const SettingsApiPage = require('../../src/features/settings/DX_LMS_M_Settings_Api.jsx').default;
const RoleAccessPage = require('../../src/features/roles/DX_LMS_M_Role_Access.jsx').default;
const ActivityPage = require('../../src/features/activity/DX_LMS_T_Activity.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;

function renderWithOutlet(element) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={mock_adminUser} />}>
          <Route index element={element} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Feature pages and modals smoke + interaction', () => {
  afterEach(() => {
    cleanup();
  });

  // renders OrgUnitsModal, JobsCenter, and ProfileModal cleanly.
  it('renders OrgUnitsModal, JobsCenter, and ProfileModal cleanly', async () => {
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onChanged={jest.fn()} />);
    render(<JobsCenter user={mock_adminUser} />);
    render(<ProfileModal isOpen user={mock_adminUser} onClose={jest.fn()} onSaved={jest.fn()} />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(20));
  });

  // renders Settings, RoleAccess, Activity, and Certificates pages.
  it('renders Settings, RoleAccess, Activity, and Certificates pages', async () => {
    renderWithOutlet(<SettingsApiPage />);
    renderWithOutlet(<RoleAccessPage />);
    renderWithOutlet(<ActivityPage />);
    renderWithOutlet(<CertificatesPage session={mock_adminUser} />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(40));
  });

  // renders Courses, Enrollments, Reviewers, Forum, and Quizzes pages.
  it('renders Courses, Enrollments, Reviewers, Forum, and Quizzes pages', async () => {
    renderWithOutlet(<CoursesPage />);
    renderWithOutlet(<EnrollmentsPage />);
    renderWithOutlet(<ReviewersPage />);
    renderWithOutlet(<ForumPage />);
    renderWithOutlet(<QuizzesPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(40));
  });

  // renders Notifications, Grades, and Users pages.
  it('renders Notifications, Grades, and Users pages', async () => {
    renderWithOutlet(<NotificationsPage />);
    renderWithOutlet(<GradesPage />);
    renderWithOutlet(<UsersPage />);
    await waitFor(() => expect(document.body.textContent.length).toBeGreaterThan(40));
  });
});
