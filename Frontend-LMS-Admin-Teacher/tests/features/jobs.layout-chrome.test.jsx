import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const { mock_apiMock, mock_alertMock, mock_xlsxMock } = {
  mock_apiMock: jest.fn(async (url) => {
    const u = String(url);
    if (u === '/jobs') {
      return {
        jobs: [
          {
            job_id: 21,
            job_type: 'bulk_enrollment',
            status: 'stopped',
            processed_items: 1,
            total_items: 3,
            current_item: 'Raka',
          },
          { job_id: 22, job_type: 'backup', status: 'completed', processed_items: 1, total_items: 1 },
        ],
      };
    }
    if (u === '/jobs/21' || u === '/jobs/22') {
      return {
        job: { job_id: 21, job_type: 'bulk_enrollment', status: 'stopped', processed_items: 1, total_items: 3 },
        events: [{ event_id: 1, item_no: 1, item_status: 'failed', item_label: '400001', message: 'Err' }],
      };
    }
    if (u === '/dashboard/menu-badges') return { badges: { notifications: 0 } };
    if (u === '/notifications/unread-count') return { unreadCount: 0 };
    if (u.includes('/notifications?limit=1'))
      return {
        notifications: [{ notification_id: 10, title: 'Toast', message: 'New', show_popup: false, is_read: 0 }],
      };
    if (u === '/auth/student-mode') return Promise.reject(new Error('Student portal down'));
    return { ok: true, jobs: [] };
  }),
  mock_alertMock: {
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    confirm: jest.fn(async () => true),
  },
  mock_xlsxMock: jest.fn(),
};

jest.mock('../../src/api/client', () => ({
  api: mock_apiMock,
  fetchApi: jest.fn(),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  resolveNotificationImageUrl: (u) => u || null,
}));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/utils/xlsx-export', () => ({
  downloadStyledXlsx: mock_xlsxMock,
  formatNpkAndName: (n, f) => `${n} / ${f}`,
}));
jest.mock('../../src/utils/userGuide', () => ({
  canUseGuide: () => false,
  startInteractiveGuide: jest.fn(),
  startCourseDetailGuide: jest.fn(),
}));
jest.mock('../../src/services/browserNotifications', () => ({
  getBrowserNotificationPermission: () => 'default',
  hasAskedBrowserNotificationPermission: () => false,
  requestBrowserNotificationPermission: jest.fn(async () => 'granted'),
  showBrowserNotification: jest.fn(() => {}),
  ensureWebPushSubscription: jest.fn(() => {}),
}));
jest.mock('../../src/components/Sidebar', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalFormPersistence', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalImagePreview', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalSearchEnhancer', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/MobileTableScrollHint', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/Footer', () => ({ __esModule: true, default: () => null }));

const JobsCenter = require('../../src/components/JobsCenter').default;
const AppLayout = require('../../src/layouts/AppLayout').default;

describe('JobsCenter resume/delete/clear & AppLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  // covers JobsCenter resume, selector switch, and edge cases.
  it('covers JobsCenter resume, selector switch, and edge cases', async () => {
    window.localStorage.setItem('dls_active_job_id', '21');
    window.localStorage.setItem('dls_jobs_center_hidden', 'true');
    render(<JobsCenter />);
    expect(await screen.findByText(/Antrean #21/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Tampilkan antrean 21/i));
    expect(await screen.findByLabelText(/Lanjutkan antrean/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Antrean #21/i }));
    fireEvent.click(screen.getByLabelText(/Lanjutkan antrean/i));
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/jobs/21/resume', expect.any(Object)));

    const clearBtn = screen.queryByRole('button', { name: /Bersihkan/i });
    if (clearBtn) fireEvent.click(clearBtn);
    expect(screen.getByText(/Antrean #21/)).toBeTruthy();
  });

  // covers AppLayout profile update event and edge cases.
  it('covers AppLayout profile update event and edge cases', async () => {
    const sseInstances = [];
    globalThis.EventSource = class MockES {
      constructor() {
        this.listeners = {};
        sseInstances.push(this);
      }
      addEventListener(k, fn) {
        this.listeners[k] = fn;
      }
      close() {}
    };
    const setUser = jest.fn();
    const user = { sub: '100001', npk: '100001', name: 'Hendra', role: 'admin', permissions: ['notifications.view'] };

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            element={
              <AppLayout user={user} setUser={setUser} theme="dark" toggleTheme={jest.fn()} onLogout={jest.fn()} />
            }
          >
            <Route path="/" element={<div>Home</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(sseInstances.length).toBeGreaterThanOrEqual(1));
    await act(async () => {
      window.dispatchEvent(new window.CustomEvent('dls_profile_updated', { detail: { name: 'Hendra Rev' } }));
      sseInstances[0].listeners.notification?.({ type: 'notification_created' });
      window.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    });
    expect(mock_apiMock).toHaveBeenCalled();
  });
});
