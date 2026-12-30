/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/styles/index.css', () => ({}));
jest.mock('../../src/utils/action-controls.js', () => ({}));
jest.mock('../../src/pwa/registerServiceWorker', () => ({
  registerPwaServiceWorker: jest.fn(),
}));
jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => true);
  fn.warning = jest.fn(async () => {});
  fn.error = jest.fn(async () => {});
  fn.success = jest.fn(async () => {});
  return { __esModule: true, default: fn };
});

const mockApi = jest.fn();
const mockInitializeApiBase = jest.fn(async () => {});
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  initializeApiBase: (...args) => mockInitializeApiBase(...args),
  authToken: {
    get: jest.fn(() => 'tok'),
    set: jest.fn(),
    clear: jest.fn(),
  },
}));

jest.mock('../../src/errors/ErrorPage', () => {
  const PropTypes = require('prop-types');
  const ErrorPageMock = ({ status }) => <div>Error-{status}</div>;
  const ErrorBoundaryMock = ({ children }) => <>{children}</>;
  ErrorPageMock.propTypes = { status: PropTypes.number };
  ErrorBoundaryMock.propTypes = { children: PropTypes.node };
  return {
    __esModule: true,
    default: ErrorPageMock,
    ErrorBoundary: ErrorBoundaryMock,
  };
});
jest.mock('../../src/features/auth/DX_LMS_M_Auth_Login', () => ({
  __esModule: true,
  default: ({ onLogin }) => (
    <div>
      <span>LoginPage</span>
      <button type="button" onClick={() => onLogin?.('100001', 'pass', true)}>
        DoLogin
      </button>
    </div>
  ),
}));
jest.mock('../../src/layouts/AppLayout', () => {
  const { Outlet } = require('react-router-dom');
  return {
    __esModule: true,
    default: ({ user, onLogout }) => (
      <div>
        <span>Layout:{user?.name}</span>
        <button type="button" onClick={onLogout}>
          Logout
        </button>
        <Outlet />
      </div>
    ),
  };
});
jest.mock('../../src/features/dashboard/DX_LMS_T_Dashboard', () => ({
  __esModule: true,
  default: () => <div>DashPage</div>,
}));
jest.mock('../../src/features/courses/DX_LMS_T_Courses', () => ({
  __esModule: true,
  default: () => <div>CoursesPage</div>,
}));
jest.mock('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal', () => ({
  __esModule: true,
  default: () => <div>ReviewerPortal</div>,
}));

import showAlert from '../../src/utils/alert';
import { authToken } from '../../src/api/client';
import { Application } from '../../src/main';

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

// Verifies application restores staff session and edge cases.
test('Application restores staff session and edge cases', async () => {
  localStorage.setItem('dls_staff_has_session', '1');
  mockApi.mockResolvedValue({
    user: {
      npk: '100001',
      name: 'Admin Utama',
      role: 'admin',
      canAccessStaffPortal: true,
      permissions: ['dashboard.view', 'courses.view'],
    },
  });

  render(
    <MemoryRouter initialEntries={['/']}>
      <Application />
    </MemoryRouter>
  );

  expect(await screen.findByText('Layout:Admin Utama')).toBeTruthy();

  // Cross-tab dls_session_expired warning + logout
  act(() => {
    window.dispatchEvent(new CustomEvent('dls_session_expired', { detail: { message: 'Token kedaluwarsa' } }));
  });
  await waitFor(() => expect(showAlert.warning).toHaveBeenCalled());
  expect(authToken.clear).toHaveBeenCalled();

  // Re-login & storage logout sync
  await act(async () => {
    mockApi.mockResolvedValueOnce({
      user: {
        npk: '100001',
        name: 'Admin Re',
        role: 'admin',
        canAccessStaffPortal: true,
        permissions: ['courses.view'],
      },
    });
    fireEvent.click(screen.getByText('DoLogin'));
  });
  expect(await screen.findByText('Layout:Admin Re')).toBeTruthy();

  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'dls_auth_sync_logout', newValue: '1' }));
  });
  expect(await screen.findByText('LoginPage')).toBeTruthy();
});

// Verifies application isolates /review routes and renders fallback without.
test('Application isolates /review routes and renders fallback without', async () => {
  render(
    <MemoryRouter initialEntries={['/review']}>
      <Application />
    </MemoryRouter>
  );
  expect(await screen.findByText('ReviewerPortal')).toBeTruthy();
  expect(mockApi).not.toHaveBeenCalled();
});
