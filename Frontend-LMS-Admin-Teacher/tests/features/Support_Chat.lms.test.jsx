import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

import DX_LMS_M_Support_Chat from '../../src/features/support-chat/DX_LMS_M_Support_Chat';

describe('DX_LMS_M_Support_Chat SSE, send, delete history, and refresh', () => {
  let sseListeners;
  let origEventSource;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sseListeners = {};
    origEventSource = window.EventSource;
    window.EventSource = class MockEventSource {
      addEventListener(type, fn) {
        sseListeners[type] = fn;
      }
      close() {}
    };

    mockApi.mockImplementation(async (path, opts) => {
      if (path === '/support-chat/conversations') {
        return {
          data: [
            {
              student_id: 5,
              student_npk: 'STU05',
              student_name: 'Student Lima',
              last_message: 'Halo Admin',
              unread_count: 1,
              last_message_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (String(path).startsWith('/support-chat/messages?')) {
        return {
          presence: { online: true, online_count: 2 },
          data: [
            {
              message_id: 1,
              student_id: 5,
              sender_role: 'student',
              sender_name: 'Student Lima',
              message_text: 'Halo Admin',
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (path === '/support-chat/messages' && opts?.method === 'POST') {
        return {
          data: {
            message_id: 2,
            student_id: 5,
            sender_role: 'admin',
            sender_name: 'Admin',
            message_text: 'Siap dibantu!',
            created_at: new Date().toISOString(),
          },
        };
      }
      return { ok: true };
    });
  });

  afterEach(() => {
    window.EventSource = origEventSource;
  });

  // Loads conversations & messages, sends reply, and edge cases.
  test('loads conversations & messages, sends reply, and edge cases', async () => {
    render(
      <MemoryRouter>
        <DX_LMS_M_Support_Chat />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getAllByText('Student Lima').length).toBeGreaterThan(0));

    // Send a reply
    const replyInput = screen.getByLabelText('Tulis balasan untuk siswa');
    fireEvent.change(replyInput, { target: { value: 'Siap dibantu!' } });
    fireEvent.submit(replyInput.closest('form'));
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith('/support-chat/messages', expect.objectContaining({ method: 'POST' }))
    );

    // Refresh button
    const refreshBtn = screen.queryByTitle(/Muat ulang/i);
    if (refreshBtn) fireEvent.click(refreshBtn);

    // Delete history button
    const deleteBtn = screen.getByRole('button', { name: /Hapus Riwayat/i });
    fireEvent.click(deleteBtn);
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith(
        '/support-chat/conversations/5',
        expect.objectContaining({ method: 'DELETE' })
      )
    );

    // Trigger SSE cleared event cleanly
    sseListeners.cleared?.({ data: JSON.stringify({ student_id: 99 }) });
  });
});
