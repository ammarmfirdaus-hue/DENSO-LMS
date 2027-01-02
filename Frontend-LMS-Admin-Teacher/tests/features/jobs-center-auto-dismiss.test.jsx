import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { mergeJobSnapshot, normalizeJobProgress } from '../../src/components/jobs-center/utils/jobsCenterUtils';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  authToken: { get: () => 'test-token' },
}));

const { api } = require('../../src/api/client');
const JobsCenter = require('../../src/components/JobsCenter').default;

describe('JobsCenter 1-minute auto-dismiss and monotonic progress validation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    localStorage.clear();
    globalThis.EventSource = class MockEventSource {
      constructor() {
        this.listeners = {};
      }
      addEventListener(k, fn) {
        this.listeners[k] = fn;
      }
      close() {}
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('auto-dismisses completely 1 minute after last job finishes and reopens for new jobs', async () => {
    const nowIso = new Date().toISOString();
    let jobsState = [
      {
        job_id: 1,
        job_type: 'users',
        status: 'completed',
        total_items: 1,
        processed_items: 1,
        success_count: 1,
        failure_count: 0,
        current_item: null,
        finished_at: nowIso,
        updated_at: nowIso,
      },
    ];
    api.mockImplementation(async (url) => {
      if (url === '/jobs') return { jobs: jobsState };
      if (url.startsWith('/jobs/1/events')) {
        return {
          job: jobsState[0],
          events: [
            {
              event_id: 2,
              item_no: 1,
              item_label: 'E2E Test User (999001)',
              item_status: 'completed',
              message: 'Dinonaktifkan.',
            },
          ],
        };
      }
      if (url.startsWith('/jobs/2/events')) {
        return { job: jobsState[0], events: [] };
      }
      return {};
    });

    const { container } = render(<JobsCenter />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/Antrean #1/i)).toBeTruthy();
    expect(screen.getByText(/Otomatis hilang/i)).toBeTruthy();

    // Still visible after 50 seconds.
    await act(async () => {
      jest.advanceTimersByTime(50_000);
      await Promise.resolve();
    });
    expect(screen.getByText(/Antrean #1/i)).toBeTruthy();

    // Disappears completely (neither panel nor minimized pill) after 1 minute idle.
    await act(async () => {
      jest.advanceTimersByTime(11_000);
      await Promise.resolve();
    });
    expect(container.firstChild).toBeNull();

    // Reopens cleanly when a new job is enqueued.
    jobsState = [
      {
        job_id: 2,
        job_type: 'users',
        status: 'running',
        total_items: 5,
        processed_items: 1,
        success_count: 1,
        failure_count: 0,
        current_item: 'Andi (1001)',
        updated_at: new Date().toISOString(),
      },
      ...jobsState,
    ];
    await act(async () => {
      window.dispatchEvent(new CustomEvent('dls_job_created', { detail: { jobId: 2, total: 5, jobType: 'users' } }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/Antrean #2/i)).toBeTruthy();
    expect(screen.getByText(/1 dari 5 diproses/i)).toBeTruthy();
  });

  test('mergeJobSnapshot enforces monotonic counters and clamps processed <= total', () => {
    const newer = mergeJobSnapshot(
      { job_id: 7, status: 'running', total_items: 10, processed_items: 6, success_count: 5, failure_count: 1 },
      { job_id: 7, status: 'running', total_items: 10, processed_items: 3, success_count: 3, failure_count: 0 }
    );
    expect(normalizeJobProgress(newer)).toEqual({
      total: 10,
      processed: 6,
      success: 5,
      failure: 1,
      percent: 60,
    });

    const settledProtected = mergeJobSnapshot(
      {
        job_id: 7,
        status: 'completed',
        total_items: 10,
        processed_items: 10,
        success_count: 10,
        failure_count: 0,
        finished_at: '2026-12-27T00:00:00Z',
      },
      {
        job_id: 7,
        status: 'running',
        total_items: 10,
        processed_items: 9,
        success_count: 9,
        failure_count: 0,
        finished_at: '2026-12-27T00:00:00Z',
      }
    );
    expect(settledProtected.status).toBe('completed');
    expect(settledProtected.processed_items).toBe(10);
  });
});
