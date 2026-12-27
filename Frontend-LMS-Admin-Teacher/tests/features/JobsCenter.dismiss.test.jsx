import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: () => 'tok-test',
}));

import JobsCenter from '../../src/components/JobsCenter';

describe('JobsCenter banner dismiss, error filter, and active job switch', () => {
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
  });

  // Toggles failure log filter, dismisses banner to next active job.
  test('toggles failure log filter, dismisses banner to next active job', async () => {
    let jobsList = [
      {
        job_id: 1,
        job_type: 'enrollment_bulk',
        status: 'completed_with_errors',
        processed_items: 2,
        total_items: 2,
        success_count: 1,
        failure_count: 1,
        created_at: new Date().toISOString(),
      },
      {
        job_id: 2,
        job_type: 'user_import',
        status: 'running',
        processed_items: 1,
        total_items: 3,
        created_at: new Date().toISOString(),
      },
    ];

    mockApi.mockImplementation(async (path, opts) => {
      if (path === '/jobs') return { jobs: jobsList };
      if (String(path).endsWith('/events')) {
        return {
          events: [
            { event_id: 10, item_no: 1, item_label: 'Item 1', item_status: 'success', message: 'Data demo: ok' },
            { event_id: 11, item_no: 2, item_label: 'Item 2', item_status: 'failed', message: 'Gagal validasi' },
          ],
        };
      }
      if (path === '/jobs/1' && opts?.method === 'DELETE') {
        jobsList = jobsList.filter((j) => j.job_id !== 1);
        return { ok: true };
      }
      if (path === '/jobs/completed' && opts?.method === 'DELETE') {
        jobsList = jobsList.filter((j) => j.status === 'running');
        return { deleted: 1 };
      }
      return { ok: true };
    });

    render(
      <MemoryRouter>
        <JobsCenter />
      </MemoryRouter>
    );

    // Switch from auto-selected active job #2 to completed_with_errors job #1 via dropdown
    fireEvent.click(await screen.findByTitle('Pilih antrean lain'));
    const job1Item = await screen.findByText(/#1/i);
    fireEvent.click(job1Item);

    // Filter failure events via "View Failures"
    const filterBtn = await screen.findByRole('button', { name: /Lihat Kendala/i });
    fireEvent.click(filterBtn);
    expect(screen.getByRole('button', { name: /Tampilkan Semua/i })).toBeTruthy();

    // Dismiss banner switches to remaining active job 2
    fireEvent.click(screen.getByTitle('Tutup banner antrean ini'));
    await waitFor(() => expect(localStorage.getItem('dls_active_job_id')).toBe('2'));

    // Open selector and delete completed job 1 -> calls DELETE /jobs/1
    fireEvent.click(screen.getByTitle('Pilih antrean lain'));
    const jobDelBtns = screen.getAllByTitle('Hapus riwayat antrean ini');
    await act(async () => {
      fireEvent.click(jobDelBtns[0]);
    });
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/jobs/1', { method: 'DELETE' }));
  });
});
