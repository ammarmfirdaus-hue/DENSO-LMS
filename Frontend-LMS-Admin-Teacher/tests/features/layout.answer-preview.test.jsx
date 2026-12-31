import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const { mock_apiMock, mock_fetchApiMock, mock_alertMock, sseInstances } = {
  mock_apiMock: jest.fn(async (url) => {
    const u = String(url);
    if (u.includes('/dashboard/menu-badges')) return { badges: { notifications: 2, courses: 1 } };
    if (u.includes('/notifications/unread-count')) return { unreadCount: 2 };
    if (u.includes('/notifications?limit=1')) {
      return {
        notifications: [
          {
            notification_id: 55,
            title: 'Pengumuman',
            message: 'Cek modul',
            category: 'system',
            priority: 'important',
            show_popup: true,
            is_read: 0,
          },
        ],
      };
    }
    if (u.includes('/auth/student-mode')) return Promise.reject(new Error('Student mode disabled'));
    return { ok: true, jobs: [] };
  }),
  mock_fetchApiMock: jest.fn(async () => ({ ok: false, status: 404, headers: { get: () => 'application/pdf' } })),
  mock_alertMock: {
    error: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    confirm: jest.fn(async () => true),
  },
  sseInstances: [],
};

jest.mock('../../src/api/client', () => ({
  api: mock_apiMock,
  fetchApi: mock_fetchApiMock,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  resolveNotificationImageUrl: (u) => u || null,
}));
jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: mock_alertMock }));
jest.mock('../../src/components/Sidebar', () => ({
  __esModule: true,
  default: () => require('react').createElement('aside', { 'data-testid': 'sidebar-stub' }),
}));
jest.mock('../../src/components/JobsCenter', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalFormPersistence', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalImagePreview', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/GlobalSearchEnhancer', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/MobileTableScrollHint', () => ({ __esModule: true, default: () => null }));
jest.mock('../../src/components/Footer', () => ({
  __esModule: true,
  default: () => require('react').createElement('footer'),
}));
jest.mock('../../src/utils/userGuide', () => ({
  canUseGuide: () => false,
  startInteractiveGuide: jest.fn(),
  startCourseDetailGuide: jest.fn(),
}));
jest.mock('../../src/services/browserNotifications', () => ({
  getBrowserNotificationPermission: () => 'granted',
  hasAskedBrowserNotificationPermission: () => true,
  requestBrowserNotificationPermission: jest.fn(async () => 'granted'),
  showBrowserNotification: jest.fn(() => {}),
  ensureWebPushSubscription: jest.fn(async () => {}),
}));

const AppLayout = require('../../src/layouts/AppLayout').default;
const StudentAnswerFilePreview =
  require('../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview').default;

describe('AppLayout SSE/popup/theme and StudentAnswerFilePreview edge paths', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sseInstances.length = 0;
    globalThis.EventSource = class MockEventSource {
      constructor(url) {
        this.url = url;
        this.listeners = {};
        sseInstances.push(this);
      }
      addEventListener(name, cb) {
        this.listeners[name] = cb;
      }
      close() {}
    };
  });

  afterEach(() => {
    cleanup();
  });

  // covers AppLayout SSE ready/notification/activity events and modal.
  it('covers AppLayout SSE ready/notification/activity events and modal', async () => {
    const user = {
      sub: '100001',
      npk: '100001',
      name: 'Hendra',
      role: 'admin',
      permissions: ['notifications.view', 'activity.view', 'courses.view'],
    };
    render(
      <MemoryRouter initialEntries={['/courses/new']}>
        <Routes>
          <Route
            element={
              <AppLayout user={user} setUser={jest.fn()} theme="light" toggleTheme={jest.fn()} onLogout={jest.fn()} />
            }
          >
            <Route path="/courses/new" element={<div>Buat Course Page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(sseInstances.length).toBeGreaterThanOrEqual(2));
    await act(async () => {
      sseInstances[0].listeners.ready?.();
      sseInstances[0].listeners.notification?.({ type: 'notification_created' });
      sseInstances[1]?.listeners?.message?.({ data: JSON.stringify({ action_type: 'login', actor_name: 'Admin' }) });
    });

    expect(await screen.findByText(/Pengumuman/)).toBeTruthy();
    const closePopupBtn = screen.getByRole('button', { name: /Tutup/i });
    fireEvent.click(closePopupBtn);
    expect(document.title).toContain('Buat Kursus Baru');
  });

  // covers StudentAnswerFilePreview empty state and fetch error.
  it('covers StudentAnswerFilePreview empty state and fetch error', async () => {
    const { rerender } = render(<StudentAnswerFilePreview answer={null} />);
    expect(screen.getByText(/Student belum mengunggah file jawaban/i)).toBeTruthy();

    rerender(
      <StudentAnswerFilePreview
        answer={{
          fileUrl: '/grades/answer-file/qa_1_2_0123456789abcdef.pdf',
          originalName: 'ans.pdf',
          mimeType: 'application/pdf',
        }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau Canvas/i }));
    fireEvent.click(screen.getByRole('button', { name: /Unduh/i }));
    await waitFor(() => expect(mock_fetchApiMock).toHaveBeenCalled());
  });
});
