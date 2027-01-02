import { StrictMode } from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom';

const { mock_apiMock } = { mock_apiMock: jest.fn() };

jest.mock('../../src/api/client', () => ({
  api: mock_apiMock,
  fetchApi: jest.fn(),
  storeApiBaseUrl: jest.fn(),
  API_BASE: '/api/v1',
  resolveCourseThumbnailUrl: (u) => u || '',
}));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

const PageHeader = require('../../src/components/PageHeader').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum').default;
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat').default;
const ApiSettingsPage = require('../../src/features/settings/DX_LMS_M_Settings_Api').default;

describe('RefreshButton, PageHeader, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    globalThis.EventSource = class {
      addEventListener() {}
      close() {}
    };
    window.scrollTo = jest.fn();
  });
  afterEach(() => cleanup());

  // Verifies refreshButton and PageHeader spin during async promise and restore.
  it('RefreshButton and PageHeader spin during async promise and restore', async () => {
    let resolveFn;
    const onRefresh = jest.fn(
      () =>
        new Promise((r) => {
          resolveFn = r;
        })
    );
    render(
      <StrictMode>
        <PageHeader title="Test" onRefresh={onRefresh} />
      </StrictMode>
    );
    const btn = screen.getByRole('button', { name: /Muat Ulang/i });
    fireEvent.click(btn);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(btn.disabled).toBe(true);
    expect(btn.querySelector('svg').getAttribute('class')).toContain('animate-spin');
    resolveFn();
    await waitFor(() => expect(btn.disabled).toBe(false));
    expect(btn.querySelector('svg').getAttribute('class')).not.toContain('animate-spin');
  });

  // Verifies forumPage, SupportChatPage, and edge cases.
  it('ForumPage, SupportChatPage, and edge cases', async () => {
    mock_apiMock.mockImplementation(async (url) => {
      if (url === '/forum/management/courses') return { sessions: [] };
      if (url === '/support-chat/conversations')
        return { data: [{ student_id: 8, student_name: 'Rina', unread_count: 1 }] };
      if (url.startsWith('/support-chat/messages')) return { data: [], presence: { online: true, online_count: 1 } };
      if (url === '/settings/api')
        return { apiBaseUrl: 'http://127.0.0.1:3001/api/v1', studentSync: { running: true, configured: true } };
      return {};
    });

    const user = {
      sub: '100001',
      role: 'admin',
      permissions: ['forum.view', 'forum.participate', 'forum.moderate', 'settings.api'],
    };
    const { unmount } = render(
      <MemoryRouter initialEntries={['/forum']}>
        <Routes>
          <Route element={<Outlet context={user} />}>
            <Route path="/forum" element={<ForumPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/forum/management/courses'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Muat Ulang/i }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    await waitFor(() =>
      expect(mock_apiMock.mock.calls.filter(([u]) => u === '/forum/management/courses').length).toBeGreaterThanOrEqual(
        2
      )
    );
    unmount();

    const s2 = render(<SupportChatPage />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/support-chat/conversations'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Muat Ulang/i }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    await waitFor(() =>
      expect(
        mock_apiMock.mock.calls.filter(([u]) => u === '/support-chat/conversations').length
      ).toBeGreaterThanOrEqual(2)
    );
    s2.unmount();

    render(<ApiSettingsPage />);
    await waitFor(() => expect(mock_apiMock).toHaveBeenCalledWith('/settings/api'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Muat Ulang/i }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    await waitFor(() =>
      expect(mock_apiMock.mock.calls.filter(([u]) => u === '/settings/api').length).toBeGreaterThanOrEqual(2)
    );
  });
});
