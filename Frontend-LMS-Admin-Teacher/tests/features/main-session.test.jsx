import { render, screen, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
const mockInitializeApiBase = jest.fn(async () => 'http://127.0.0.1:3001/api/v1');
const mockClear = jest.fn();

jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  initializeApiBase: (...args) => mockInitializeApiBase(...args),
  authToken: { clear: (...args) => mockClear(...args), get: jest.fn(() => null) },
}));

const mockWarn = jest.fn();
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: (...args) => mockWarn(...args),
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../src/pwa/registerServiceWorker', () => ({
  registerPwaServiceWorker: jest.fn(),
}));

jest.mock(
  '../../src/features/auth/DX_LMS_M_Auth_Login',
  () =>
    function MockLogin() {
      return <div>LoginScreen</div>;
    }
);

jest.mock('../../src/layouts/AppLayout', () => {
  const PropTypes = require('prop-types');
  function MockLayout({ user, onLogout }) {
    const { Outlet } = require('react-router-dom');
    return (
      <div>
        <span>Layout:{user?.npk}</span>
        <button type="button" onClick={onLogout}>
          Logout
        </button>
        <Outlet />
      </div>
    );
  }
  MockLayout.propTypes = { user: PropTypes.object, onLogout: PropTypes.func };
  return MockLayout;
});

jest.mock(
  '../../src/features/courses/DX_LMS_T_Courses',
  () =>
    function MockCourses() {
      return <div>CoursesScreen</div>;
    }
);
jest.mock(
  '../../src/features/dashboard/DX_LMS_T_Dashboard',
  () =>
    function MockDash() {
      return <div>DashScreen</div>;
    }
);
jest.mock(
  '../../src/features/reviewer/DX_LMS_M_Reviewer_Portal',
  () =>
    function MockRev() {
      return <div>ReviewerScreen</div>;
    }
);

import { Application } from '../../src/main';

describe('main Application session lifecycle and fallback routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  // Redirects limited-permission staff to first permitted route.
  test('redirects limited-permission staff to first permitted route', async () => {
    localStorage.setItem('dls_staff_has_session', '1');
    const teacherUser = {
      npk: 'T01',
      role: 'teacher',
      permissions: ['courses.view'],
    };

    let meCall = 0;
    mockApi.mockImplementation(async (path) => {
      if (path === '/auth/me') {
        meCall++;
        if (meCall === 1) return { user: teacherUser };
        throw new Error('401 Unauthorized sesi berakhir');
      }
      return { ok: true };
    });

    const spyNow = jest.spyOn(Date, 'now');
    let nowVal = 1_000_000;
    spyNow.mockImplementation(() => nowVal);

    try {
      render(
        <MemoryRouter initialEntries={['/']}>
          <Application />
        </MemoryRouter>
      );

      expect(await screen.findByText('Layout:T01')).toBeTruthy();
      expect(await screen.findByText('CoursesScreen')).toBeTruthy();

      // Advance >15s and trigger window focus to execute refreshSession (returns 401 -> forceLogout)
      nowVal += 20_000;
      await act(async () => {
        window.dispatchEvent(new Event('focus'));
      });

      await waitFor(() => expect(mockClear).toHaveBeenCalled());
      expect(screen.getByText('LoginScreen')).toBeTruthy();
    } finally {
      spyNow.mockRestore();
    }
  });

  // handles session_expired event and cross-tab storage logout.
  test('handles session_expired event and cross-tab storage logout', async () => {
    const adminUser = {
      npk: 'ADM01',
      role: 'admin',
      permissions: ['dashboard.view', 'courses.view'],
    };
    mockApi.mockResolvedValue({ user: adminUser });

    const { rerender } = render(
      <MemoryRouter initialEntries={['/']}>
        <Application />
      </MemoryRouter>
    );

    expect(await screen.findByText('Layout:ADM01')).toBeTruthy();

    await act(async () => {
      window.dispatchEvent(new CustomEvent('dls_session_expired', { detail: { message: 'Token kedaluwarsa' } }));
    });
    await waitFor(() => expect(mockWarn).toHaveBeenCalledWith('Sesi Berakhir', 'Token kedaluwarsa'));

    mockApi.mockResolvedValue({ user: adminUser });
    rerender(
      <MemoryRouter initialEntries={['/login']}>
        <Application />
      </MemoryRouter>
    );
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'dls_auth_sync_logout', newValue: '1' }));
    });
    expect(mockClear).toHaveBeenCalled();
  });

  // handles student portal rejection on /auth/me.
  test('handles student portal rejection on /auth/me', async () => {
    mockApi.mockResolvedValueOnce({ user: { npk: 'STU01', role: 'unknown_role', permissions: [] } });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Application />
      </MemoryRouter>
    );

    await waitFor(() => expect(mockClear).toHaveBeenCalled());
    expect(await screen.findByText('LoginScreen')).toBeTruthy();
  });
});
