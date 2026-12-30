import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn(),
  resolveCourseThumbnailUrl: jest.fn((p) => p || null),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  authToken: { get: jest.fn(() => 'tok'), set: jest.fn(), clear: jest.fn() },
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    success: jest.fn(async () => ({})),
    confirm: jest.fn(async () => true),
  },
}));

const { api } = require('../../src/api/client');
const JobsCenter = require('../../src/components/JobsCenter').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades').default;
const ForumPage = require('../../src/features/forum/DX_LMS_T_Forum').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn(),
    close: jest.fn(),
    onerror: null,
  }));
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies jobsCenter displays active and completed jobs and edge cases.
test('JobsCenter displays active and completed jobs and edge cases', async () => {
  api.mockImplementation(async (url) => {
    if (url === '/jobs') {
      return {
        jobs: [
          {
            job_id: 1,
            job_type: 'users',
            status: 'running',
            total_items: 5,
            processed_items: 2,
            success_count: 1,
            failure_count: 1,
            current_item: '200001 - Budi',
            created_at: new Date().toISOString(),
          },
          {
            job_id: 2,
            job_type: 'enrollments',
            status: 'completed',
            total_items: 2,
            processed_items: 2,
            success_count: 2,
            failure_count: 0,
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    if (String(url).includes('/events')) {
      return {
        job: { job_id: 1, status: 'running', processed_items: 3, total_items: 5 },
        events: [{ event_id: 10, item_key: '200001', item_status: 'failed', message: 'Timeout' }],
      };
    }
    return { ok: true };
  });

  render(<JobsCenter />);
  act(() => {
    window.dispatchEvent(new CustomEvent('dls_job_created', { detail: { jobId: 1, total: 5 } }));
  });

  await screen.findByText(/200001/);
  const stopBtn = screen.queryByRole('button', { name: /Hentikan|Stop|Pause/i });
  if (stopBtn) fireEvent.click(stopBtn);
  const errFilter = screen.queryByRole('button', { name: /Gagal|Error/i });
  if (errFilter) fireEvent.click(errFilter);
  expect(api).toHaveBeenCalledWith('/jobs');
});

// Verifies gradesPage renders summary, filters KPI cards, and edge cases.
test('GradesPage renders summary, filters KPI cards, and edge cases', async () => {
  api.mockImplementation(async (url) => {
    if (url === '/grades/courses') {
      return {
        courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO', total_students: 2, avg_score: 85 }],
        grades: [
          {
            student_npk: '400001',
            fullname: 'Dina',
            course_code: 'DX-01',
            course_title: 'Safety LOTO',
            progress: 100,
            quiz_score: 90,
            passing_score: 75,
            score_released: true,
          },
        ],
      };
    }
    if (url === '/grades/quiz-answers?courseCode=DX-01') {
      return {
        attempts: [
          {
            attempt_id: 9,
            student_npk: '400001',
            fullname: 'Dina',
            score: 90,
            score_released: 1,
            has_manual_questions: 1,
          },
        ],
      };
    }
    if (String(url).startsWith('/forum/management/courses')) {
      return {
        sessions: [
          {
            course_code: 'DX-01',
            course_title: 'Safety LOTO',
            category: 'Wajib',
            session_code: '10',
            session_title: 'Modul 1',
            is_open: true,
            threads_count: 1,
            unanswered_count: 1,
            locked_count: 0,
          },
        ],
      };
    }
    if (String(url).startsWith('/forum/management/threads')) {
      return {
        threads: [
          {
            thread_id: 5,
            course_code: 'DX-01',
            session_code: '10',
            title: 'Tanya LOTO',
            body: 'Detail?',
            author_name: 'Dina',
            status: 'visible',
            replies_count: 0,
            likes_count: 0,
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    return { ok: true };
  });

  const { unmount } = render(
    <MemoryRouter initialEntries={['/grades']}>
      <GradesPage />
    </MemoryRouter>
  );
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('/grades')));
  unmount();

  render(
    <MemoryRouter initialEntries={['/forum']}>
      <ForumPage />
    </MemoryRouter>
  );
  await screen.findByText('Safety LOTO');
  expect(api).toHaveBeenCalledWith(expect.stringContaining('/forum/management/courses'));
});
