import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: () => 'tok-test',
}));

import JobsCenter from '../../src/components/JobsCenter';

describe('JobsCenter selector, delete, and clear actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('dls_jobs_center_hidden', 'false');
    localStorage.setItem('dls_active_job_id', '1');

    window.EventSource = class MockES {
      constructor() { setTimeout(() => {}, 0); }
      addEventListener() {}
      close() {}
    };

    mockApi.mockImplementation(async (path, opts) => {
      if (path === '/jobs') {
        return {
          jobs: [
            {
              job_id: 1,
              job_type: 'enrollment_bulk',
              status: 'running',
              processed_items: 1,
              total_items: 3,
              created_at: new Date().toISOString(),
            },
            {
              job_id: 2,
              job_type: 'user_import',
              status: 'completed',
              processed_items: 5,
              total_items: 5,
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (String(path).startsWith('/jobs/1/events')) return { events: [] };
      if (path === '/jobs/2' && opts?.method === 'DELETE') return { ok: true };
      if (path === '/jobs/completed' && opts?.method === 'DELETE') return { deleted: 1 };
      return { ok: true };
    });
  });

  // Deletes a single finished job and clears completed jobs from.
  test('deletes a single finished job and clears completed jobs from', async () => {
    render(
      <MemoryRouter>
        <JobsCenter />
      </MemoryRouter>
    );

    const toggleBtn = await screen.findByTitle('Pilih antrean lain');
    await act(async () => {
      fireEvent.click(toggleBtn);
    });

    const delBtn = screen.getByTitle('Hapus riwayat antrean ini');
    await act(async () => {
      fireEvent.click(delBtn);
    });
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/jobs/2', { method: 'DELETE' }));

    const clearBtn = screen.getByTitle('Hapus semua antrean yang sudah selesai');
    await act(async () => {
      fireEvent.click(clearBtn);
    });
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/jobs/completed', { method: 'DELETE' }));
  });
});
