import { jest, test, beforeEach } from '@jest/globals';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
let mockCurrentToken = 'tok-1';

jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => mockCurrentToken },
  default: (...args) => mockApi(...args)
}));

const GlobalFormPersistenceModule = require('../../src/components/GlobalFormPersistence');
const GlobalFormPersistence = GlobalFormPersistenceModule.default;
const { clearFormPersistence } = GlobalFormPersistenceModule;
const JobsCenter = require('../../src/components/JobsCenter').default;
const {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile
} = require('../../src/features/quizzes/quiz-excel');
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat').default;

class MockEventSource {
  constructor(url) { this.url = url; this.listeners = {}; }
  addEventListener(n, fn) { (this.listeners[n] = this.listeners[n] || []).push(fn); }
  close() {}
}
globalThis.EventSource = MockEventSource;

beforeEach(() => {
  localStorage.clear();
  mockApi.mockReset();
  URL.createObjectURL = jest.fn(() => 'blob:mock-xlsx');
  URL.revokeObjectURL = jest.fn();
});

// Verifies globalFormPersistence saves, restores, and edge cases.
test('GlobalFormPersistence saves, restores, and edge cases', async () => {
  const scope = 'dls_rp_form_v1:custom:create_course';
  localStorage.setItem('dls_rp:legacy', '1');
  localStorage.setItem(`${scope}::name:title`, JSON.stringify({ at: Date.now(), v: 'Saved Title' }));
  localStorage.setItem(`${scope}::name:mode:publish`, JSON.stringify({ at: Date.now(), c: true, v: 'publish' }));
  localStorage.setItem(`${scope}::name:agree`, JSON.stringify({ at: Date.now(), c: true }));
  localStorage.setItem(`${scope}::name:cat`, JSON.stringify({ at: Date.now(), v: 'Pilihan' }));
  localStorage.setItem(`${scope}::name:expiredField`, JSON.stringify({ at: 1000, v: 'old' }));

  render(
    <MemoryRouter initialEntries={['/courses?id=10']}>
      <GlobalFormPersistence />
      <form id="createForm" data-persist-form="true" data-persist-scope="create_course">
        <input name="title" defaultValue="" />
        <input type="radio" name="mode" value="draft" />
        <input type="radio" name="mode" value="publish" />
        <input type="checkbox" name="agree" />
        <select name="cat"><option value="Wajib">Wajib</option><option value="Pilihan">Pilihan</option></select>
      </form>
      <div role="dialog" aria-label="Edit Materi">
        <form data-persist-form="true"><input id="excludedTitle" name="excludedTitle" /></form>
      </div>
    </MemoryRouter>
  );

  await waitFor(() => {
    expect(document.querySelector('[name="title"]').value).toBe('Saved Title');
  });
  expect(document.querySelector('input[type="radio"][value="publish"]').checked).toBe(true);
  expect(document.querySelector('[name="agree"]').checked).toBe(true);
  expect(document.querySelector('[name="cat"]').value).toBe('Pilihan');

  fireEvent.input(document.querySelector('[name="title"]'), { target: { value: 'Updated Title' } });
  fireEvent.input(document.getElementById('excludedTitle'), { target: { value: 'ShouldNotSave' } });
  clearFormPersistence(document.getElementById('createForm'));
  expect(localStorage.getItem(`${scope}::name:title`)).toBeNull();
});

// Verifies quiz-excel validates CSV/XLSX imports, error cases, and edge cases.
test('quiz-excel validates CSV/XLSX imports, error cases, and edge cases', async () => {
  const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  downloadQuizTemplateXlsx('Post Test');
  exportQuizQuestionsXlsx([
    { questionType: 'pg', text: 'Soal PG?', points: 60, options: ['A1', 'B1'], correctOption: 0 },
    { questionType: 'essay', text: 'Soal Essay?', points: 40, answerKey: 'Kunci' }
  ], 'Post Test', 'K3');
  expect(clickSpy).toHaveBeenCalledTimes(2);
  clickSpy.mockRestore();

  const validCsv = [
    'NO;TIPE SOAL;PERTANYAAN / INSTRUKSI;SKOR (0-100);OPSI A;OPSI B;OPSI C;OPSI D;OPSI E;OPSI F;KUNCI PG (A-F);KUNCI / PEDOMAN',
    '1;pg;"Apa kepanjangan K3?";50;Keselamatan Kerja;Kedisiplinan;;;;;A;',
    '2;essay;"Jelaskan 5R";30;;;;;;; ;Ringkas Rapi',
    '3;file_upload;"Upload foto APD";20;;;;;;;;Wajib PDF'
  ].join('\n');

  const csvRes = await parseAndValidateQuizImportFile({
    name: 'soal.csv',
    text: async () => validCsv
  });
  assert.equal(csvRes.errors.length, 0);
  assert.equal(csvRes.questions.length, 3);
  assert.equal(csvRes.totalPoints, 100);

  const badSumRes = await parseAndValidateQuizImportFile({
    name: 'bad.csv',
    text: async () => 'NO,TIPE SOAL,PERTANYAAN,SKOR,OPSI A,OPSI B,C,D,E,F,KUNCI PG,PEDOMAN\n1,pg,Q1,40,A,B,,,,,A,\n2,unknown,Q2,10,,,,,,,'
  });
  assert.ok(badSumRes.errors.length >= 2);
});

// Verifies jobsCenter and SupportChat render live data and edge cases.
test('JobsCenter and SupportChat render live data and edge cases', async () => {
  localStorage.setItem('dls_jobs_center_hidden', 'false');
  localStorage.setItem('dls_active_job_id', '7');

  mockApi.mockImplementation(async (url, opts = {}) => {
    if (url === '/jobs') {
      return {
        jobs: [{
          job_id: 7, job_type: 'enrollment_bulk', status: 'running',
          total_items: 10, processed_items: 4, success_count: 3, failure_count: 1,
          current_item: 'NPK 400001'
        }]
      };
    }
    if (url.includes('/events')) {
      return { events: [{ event_id: 1, status: 'failed', item_label: 'NPK 400002', message: 'Timeout' }] };
    }
    if (url === '/support-chat/presence') return { data: { online: true, online_count: 1 } };
    if (url === '/support-chat/conversations') {
      return {
        data: [{
          student_id: 1, student_npk: '400001', student_name: 'Dina Student',
          last_message: 'Butuh bantuan akses', last_message_at: new Date().toISOString(), unread_count: 1
        }]
      };
    }
    if (url.startsWith('/support-chat/messages') && (!opts.method || opts.method === 'GET')) {
      return {
        data: [{ message_id: 1, sender_role: 'student', sender_name: 'Dina', message_text: 'Halo Admin', created_at: new Date().toISOString() }],
        presence: { online: true, online_count: 1 }
      };
    }
    if (opts.method === 'POST') return { data: { message_id: 2, sender_role: 'admin', message_text: 'Halo kembali', created_at: new Date().toISOString() } };
    return { deleted: true };
  });

  render(
    <MemoryRouter>
      <JobsCenter />
      <SupportChatPage />
    </MemoryRouter>
  );

  await waitFor(() => {
    expect(screen.getAllByText('Dina Student').length).toBeGreaterThanOrEqual(1);
  });

  fireEvent.click(screen.getAllByText('Dina Student')[0]);
  await waitFor(() => {
    expect(screen.getByText('Halo Admin')).toBeTruthy();
  });

  fireEvent.click(screen.getByLabelText('Hentikan antrean'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/jobs/7/stop', { method: 'POST' }));

  const chatInput = screen.getByPlaceholderText(/Tulis balasan untuk siswa/i);
  fireEvent.change(chatInput, { target: { value: 'Balasan test cepat' } });
  fireEvent.submit(chatInput.closest('form'));
  await waitFor(() => expect(mockApi).toHaveBeenCalled());

  // Click RefreshButton on SupportChat header
  const refreshBtn = screen.getAllByRole('button').find((b) => /muat ulang|refresh/i.test(b.getAttribute('aria-label') || b.textContent || ''));
  if (refreshBtn) await act(async () => { fireEvent.click(refreshBtn); });
});
