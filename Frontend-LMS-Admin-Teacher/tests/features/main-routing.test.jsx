import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  authToken: { clear: jest.fn(), set: jest.fn(), get: jest.fn(() => '') },
  initializeApiBase: jest.fn(async () => 'http://127.0.0.1:3001/api/v1'),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { warning: jest.fn(async () => ({})), error: jest.fn(async () => ({})), success: jest.fn(async () => ({})) },
}));

jest.mock('../../src/pwa/registerServiceWorker', () => ({
  registerPwaServiceWorker: jest.fn(),
}));

jest.mock('../../src/layouts/AppLayout', () => {
  const PropTypes = require('prop-types');
  const { Outlet } = require('react-router-dom');
  function MockAppLayout({ user, onLogout }) {
    return (
      <div>
        <span data-testid="layout-user">{user?.npk}</span>
        <button onClick={onLogout}>LogoutBtn</button>
        <Outlet />
      </div>
    );
  }
  MockAppLayout.propTypes = { user: PropTypes.object, onLogout: PropTypes.func };
  return MockAppLayout;
});

jest.mock(
  '../../src/features/dashboard/DX_LMS_T_Dashboard',
  () =>
    function DashboardStub() {
      return <div>DashboardStub</div>;
    }
);
jest.mock(
  '../../src/features/courses/DX_LMS_T_Courses',
  () =>
    function CoursesStub() {
      return <div>CoursesStub</div>;
    }
);
jest.mock(
  '../../src/features/reviewer/DX_LMS_M_Reviewer_Portal',
  () =>
    function ReviewerPortalStub() {
      return <div>ReviewerPortalStub</div>;
    }
);
jest.mock(
  '../../src/features/certificates/DX_LMS_T_Certificates',
  () =>
    function CertificatesStub() {
      return <div>CertificatesStub</div>;
    }
);
jest.mock(
  '../../src/features/support-chat/DX_LMS_M_Support_Chat',
  () =>
    function SupportChatStub() {
      return <div>SupportChatStub</div>;
    }
);

const { api, authToken } = require('../../src/api/client');
const { Application } = require('../../src/main');
const { I18nProvider } = require('../../src/context/i18n');

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies application renders reviewer route directly and handles.
test('Application renders reviewer route directly and handles', async () => {
  const { unmount } = render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/review/tok123']}>
        <Application />
      </MemoryRouter>
    </I18nProvider>
  );
  const revStub = await screen.findByText('ReviewerPortalStub');
  expect(revStub).toBeTruthy();
  unmount();

  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Application />
      </MemoryRouter>
    </I18nProvider>
  );
  expect(await screen.findByRole('button', { name: /Masuk/i })).toBeTruthy();
});

// Verifies application restores admin session and edge cases.
test('Application restores admin session and edge cases', async () => {
  localStorage.setItem('dls_staff_has_session', '1');
  api.mockImplementation(async (url) => {
    if (url === '/auth/me') {
      return {
        user: {
          npk: '100001',
          role: 'admin',
          can_access_staff_portal: true,
          permissions: ['dashboard.view', 'courses.view'],
        },
      };
    }
    return { ok: true };
  });

  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/unknown-404']}>
        <Application />
      </MemoryRouter>
    </I18nProvider>
  );

  await screen.findByTestId('layout-user');
  expect(screen.getByText(/Halaman Tidak Ditemukan/i)).toBeTruthy();

  act(() => {
    window.dispatchEvent(new CustomEvent('dls_session_expired', { detail: { message: 'Token expired' } }));
  });
  await waitFor(() => expect(authToken.clear).toHaveBeenCalled());
  await screen.findByRole('button', { name: /Masuk/i });
});

// Verifies application routes teacher without dashboard permission.
test('Application routes teacher without dashboard permission', async () => {
  localStorage.setItem('dls_staff_has_session', '1');
  api.mockResolvedValue({
    user: {
      npk: '200001',
      role: 'teacher',
      can_access_staff_portal: true,
      permissions: ['courses.view'],
    },
  });

  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/']}>
        <Application />
      </MemoryRouter>
    </I18nProvider>
  );

  await screen.findByText('CoursesStub');
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'dls_auth_sync_logout', newValue: '1' }));
  });
  expect(await screen.findByRole('button', { name: /Masuk/i })).toBeTruthy();
});
