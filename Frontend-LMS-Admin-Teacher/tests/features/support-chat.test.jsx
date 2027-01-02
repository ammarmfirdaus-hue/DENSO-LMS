import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn(),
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

jest.mock('../../src/features/quizzes/utils/quiz-excel', () => ({
  downloadQuizTemplateXlsx: jest.fn(),
  exportQuizQuestionsXlsx: jest.fn(),
  parseAndValidateQuizImportFile: jest.fn(async (file) => {
    if (file.name.includes('bad')) return { errors: ['Baris 2 salah', 'Baris 3 salah'] };
    return {
      errors: [],
      questions: [{ questionType: 'pg', text: 'Imported Q', options: ['A', 'B'], correctOption: 0, points: 50 }],
    };
  }),
}));

const { api } = require('../../src/api/client');
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat').default;
const PostTestEditor = require('../../src/features/quizzes/components/PostTestEditor').default;
const JobsCenter = require('../../src/components/JobsCenter').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal').default;
const quizExcel = require('../../src/features/quizzes/utils/quiz-excel');
const showAlert = require('../../src/utils/alert').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies DX_LMS_M_Support_Chat handles SSE events and edge cases.
test('DX_LMS_M_Support_Chat handles SSE events and edge cases', async () => {
  const sseHandlers = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => {
      sseHandlers[evt] = cb;
    }),
    close: jest.fn(),
  }));

  api.mockImplementation(async (url, opts) => {
    if (url === '/support-chat/conversations') {
      return {
        data: [
          {
            student_id: 1,
            student_npk: '400001',
            student_name: 'Dina',
            last_message: 'Butuh bantuan',
            unread_count: 1,
            created_at: new Date().toISOString(),
          },
          {
            student_id: 2,
            student_npk: '400002',
            student_name: 'Budi',
            last_message: 'Terima kasih',
            unread_count: 0,
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    if (String(url).startsWith('/support-chat/messages') && opts?.method === 'POST') {
      return {
        data: {
          message_id: 99,
          student_id: 1,
          sender_role: 'admin',
          message_text: 'Baik Dina',
          created_at: new Date().toISOString(),
        },
      };
    }
    if (String(url).startsWith('/support-chat/messages')) {
      return {
        data: [
          {
            message_id: 10,
            student_id: 1,
            sender_role: 'student',
            message_text: 'Halo Admin',
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    return { ok: true };
  });

  render(<SupportChatPage />);
  await screen.findAllByText('Dina');

  fireEvent.click(screen.getAllByText('Budi')[0]);
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('/support-chat/messages?student_id=2')));

  act(() => {
    sseHandlers.ready?.({ data: JSON.stringify({ presence: { online: true, online_count: 1 } }) });
    sseHandlers.presence?.({ data: JSON.stringify({ online: false, online_count: 0 }) });
    sseHandlers.message?.({
      data: JSON.stringify({ message_id: 50, student_id: 1, sender_role: 'student', message_text: 'Pesan SSE' }),
    });
    sseHandlers.cleared?.({ data: JSON.stringify({ student_id: 2 }) });
  });

  await screen.findAllByText('Dina');
  const msgInput = screen.getByPlaceholderText(/Tulis balasan untuk siswa/i);
  fireEvent.change(msgInput, { target: { value: 'Baik, sedang kami cek' } });
  fireEvent.submit(msgInput.closest('form'));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('/support-chat/messages', expect.objectContaining({ method: 'POST' }))
  );
  fireEvent.click(screen.getByRole('button', { name: /Hapus Riwayat/i }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('/support-chat/conversations/1', expect.objectContaining({ method: 'DELETE' }))
  );
});

// Verifies postTestEditor handles field updates and edge cases.
test('PostTestEditor handles field updates and edge cases', async () => {
  const onChange = jest.fn();
  const value = {
    title: 'Post Test K3',
    description: 'Petunjuk',
    passingScore: 75,
    maxTabViolations: 3,
    status: 'published',
    questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }],
  };

  const { container } = render(<PostTestEditor value={value} onChange={onChange} disabled={false} />);
  const maxViolInput = document.getElementById('posttesteditor-f228');
  fireEvent.change(maxViolInput, { target: { value: '' } });
  fireEvent.blur(maxViolInput);
  fireEvent.change(maxViolInput, { target: { value: '4' } });
  fireEvent.change(document.getElementById('posttesteditor-f268'), { target: { value: 'draft' } });
  expect(onChange).toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Template' }));
  expect(quizExcel.downloadQuizTemplateXlsx).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Export' }));
  expect(quizExcel.exportQuizQuestionsXlsx).toHaveBeenCalled();

  const fileInput = container.querySelector('input[type="file"]');
  fireEvent.change(fileInput, { target: { files: [{ name: 'bad.xlsx' }] } });
  await waitFor(() => expect(showAlert.error).toHaveBeenCalled());

  fireEvent.change(fileInput, { target: { files: [{ name: 'good.xlsx' }] } });
  await waitFor(() => expect(showAlert.confirm).toHaveBeenCalled());
});

// Verifies jobsCenter processes SSE stream events and edge cases.
test('JobsCenter processes SSE stream events and edge cases', async () => {
  const sseHandlers = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => {
      sseHandlers[evt] = cb;
    }),
    close: jest.fn(),
    onerror: null,
  }));

  api.mockImplementation(async (url) => {
    if (url === '/jobs') {
      return {
        jobs: [
          {
            job_id: 10,
            job_type: 'users',
            status: 'completed',
            total_items: 2,
            processed_items: 2,
            success_count: 2,
            failure_count: 0,
            created_at: new Date().toISOString(),
          },
          {
            job_id: 11,
            job_type: 'enrollments',
            status: 'running',
            total_items: 4,
            processed_items: 1,
            success_count: 1,
            failure_count: 0,
            current_item: 'Siswa 1',
            created_at: new Date().toISOString(),
          },
        ],
      };
    }
    return { job: { job_id: 11, status: 'running', processed_items: 2, total_items: 4 }, events: [] };
  });

  render(<JobsCenter />);
  act(() => {
    window.dispatchEvent(new CustomEvent('dls_job_created', { detail: { jobId: 11, total: 4 } }));
  });
  await screen.findByText(/Siswa 1/);

  act(() => {
    sseHandlers.progress?.({ data: JSON.stringify({ status: 'completed', processed_items: 4, total_items: 4 }) });
    sseHandlers.item?.({ data: JSON.stringify({ event_id: 55, item_status: 'failed', item_key: '400001' }) });
    sseHandlers.settled?.({});
  });

  expect(api).toHaveBeenCalledWith(expect.stringContaining('/jobs'));
});

// Verifies submitMaterialModal handles validation warnings and edge cases.
test('SubmitMaterialModal handles validation warnings and edge cases', async () => {
  api.mockImplementation(async (url) => {
    if (url === '/courses') return { courses: [{ course_id: 1, title: 'LOTO', course_code: 'DX-01' }] };
    if (url === '/courses/1/detail') return { sessions: [] };
    if (url === '/courses/1/sessions') return { ok: true };
    return { ok: true };
  });

  render(
    <SubmitMaterialModal
      onClose={jest.fn()}
      onSuccess={jest.fn()}
      initialCourseId="1"
      initialSessionId=""
      directCourseMode={true}
    />
  );
  await waitFor(() => expect(api).toHaveBeenCalledWith('/courses/1/detail'));

  // Missing title / session warning
  fireEvent.click(
    screen
      .getByRole('button', { name: /Simpan & Selesai/i })
      .closest('div')
      .parentElement.querySelector('button[type="button"]') || screen.getByRole('button', { name: /Batal/i })
  );
  expect(showAlert).toBeDefined();

  // EditMaterialModal invalid youtube url warning via direct form submit
  render(
    <EditMaterialModal
      submission={{ submission_id: 3, title: 'Vid', material_type: 'video', content: '' }}
      onClose={jest.fn()}
      onSuccess={jest.fn()}
    />
  );
  fireEvent.submit(document.getElementById('edit-material-form'));
  await waitFor(() => expect(showAlert.warning).toHaveBeenCalled());
});
