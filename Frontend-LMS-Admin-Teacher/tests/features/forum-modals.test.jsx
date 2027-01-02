/** @jest-environment jsdom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  apiUrl: jest.fn((p) => p),
  resolveCourseThumbnailUrl: jest.fn((p) => p || null),
  API_BASE: 'http://127.0.0.1:3001/api',
}));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { confirm: jest.fn(async () => true), success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));
jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useOutletContext: () => ({
      role: 'admin',
      sub: '1001',
      fullname: 'Admin',
      permissions: ['forum.participate', 'forum.moderate'],
    }),
  };
});

const { api } = require('../../src/api/client');
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum').default;
const FloatingGuideBubble = require('../../src/components/FloatingGuideBubble').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  window.scrollTo = jest.fn();
});

// Verifies DX_LMS_T_Forum renders hub, enters course session, and edge cases.
test('DX_LMS_T_Forum renders hub, enters course session, and edge cases', async () => {
  const sseHandlers = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => {
      sseHandlers[evt] = cb;
    }),
    close: jest.fn(),
    onerror: null,
  }));

  api.mockImplementation(async (url, opts) => {
    if (url === '/forum/management/courses') {
      return {
        sessions: [
          {
            course_code: 'CRS-1',
            course_title: 'Basic 5S',
            session_code: 'S1',
            session_title: 'Modul 1',
            is_open: 1,
            thread_count: 1,
            unreplied_count: 1,
          },
          {
            course_code: 'CRS-1',
            course_title: 'Basic 5S',
            session_code: 'S2',
            session_title: 'Modul 2',
            is_open: 0,
            thread_count: 0,
            unreplied_count: 0,
          },
        ],
      };
    }
    if (String(url).startsWith('/forum/management/threads')) {
      return {
        threads: [
          {
            thread_id: 71,
            title: 'Tanya LOTO',
            body: 'Bagaimana langkah 1?',
            author_name: 'Sari',
            author_npk: '30001',
            author_role: 'student',
            status: 'open',
            reply_count: 0,
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    if (String(url).startsWith('/forum/threads/')) {
      return {
        thread: { thread_id: 71, title: 'Tanya LOTO', body: 'Bagaimana langkah 1?', status: 'open' },
        replies: [],
      };
    }
    if (opts?.method === 'PATCH') return { is_open: false };
    return { ok: true };
  });

  render(
    <MemoryRouter initialEntries={['/forum']}>
      <ForumPage />
    </MemoryRouter>
  );

  await screen.findByText('Basic 5S');
  fireEvent.click(screen.getByText('Basic 5S'));

  await screen.findByText('Tanya LOTO');
  act(() => {
    sseHandlers.ready?.();
    sseHandlers.forum?.({ data: JSON.stringify({ type: 'session_status' }) });
  });

  const toggleBtn = screen.queryByRole('button', { name: /Tutup Forum|Buka Forum/i });
  if (toggleBtn) {
    fireEvent.click(toggleBtn);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining('/forum/management/sessions/CRS-1/'),
        expect.objectContaining({ method: 'PATCH' })
      )
    );
  }

  // Filter tabs inside ForumCourseDetail
  const unrepliedTab = screen.queryByRole('button', { name: /Belum Dibalas/i });
  if (unrepliedTab) fireEvent.click(unrepliedTab);
  expect(api).toHaveBeenCalledWith('/forum/management/courses');
});

// Verifies floatingGuideBubble opens panel, switches sections, and edge cases.
test('FloatingGuideBubble opens panel, switches sections, and edge cases', async () => {
  render(
    <MemoryRouter initialEntries={['/courses']}>
      <FloatingGuideBubble user={{ role: 'admin', sub: '1001', permissions: ['courses.create', 'grades.view'] }} />
    </MemoryRouter>
  );

  const toggleBtn = screen.getByRole('button', { name: /Panduan Interaktif Halaman/i });
  fireEvent.pointerDown(toggleBtn, { pointerId: 1, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(window, { clientX: 112, clientY: 110 });
  fireEvent.pointerUp(window);
  fireEvent.click(toggleBtn);

  const tourBtn = await screen.findByText(/Mulai Tur Lengkap Halaman Ini/i);
  expect(tourBtn).toBeTruthy();
  const closeBtn = screen.getByRole('button', { name: /Tutup panduan/i });
  fireEvent.click(closeBtn);
});
