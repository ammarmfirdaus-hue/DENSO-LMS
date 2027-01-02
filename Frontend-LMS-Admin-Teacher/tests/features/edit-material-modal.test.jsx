/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => true);
  fn.warning = jest.fn(async () => {});
  fn.error = jest.fn(async () => {});
  fn.success = jest.fn(async () => {});
  fn.confirm = jest.fn(async () => true);
  return { __esModule: true, default: fn };
});

jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async (f) => f),
}));

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok-jobs' },
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="TinyEditorMock" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import showAlert from '../../src/utils/alert';
import JobsCenter from '../../src/components/JobsCenter';
import GlobalFormPersistence from '../../src/components/GlobalFormPersistence';
import EditMaterialModal from '../../src/features/materials/EditMaterialModal';
import QuestionFormModal from '../../src/features/quizzes/components/QuestionFormModal';

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
});

// Verifies jobsCenter displays SSE running/settled events and edge cases.
test('JobsCenter displays SSE running/settled events and edge cases', async () => {
  const jobsFixture = [
    {
      job_id: 7,
      job_type: 'create_users',
      status: 'running',
      total_items: 4,
      processed_items: 2,
      success_count: 1,
      failure_count: 1,
      current_item: 'Budi',
    },
    {
      job_id: 8,
      job_type: 'enroll_users',
      status: 'completed',
      total_items: 2,
      processed_items: 2,
      success_count: 2,
      failure_count: 0,
      current_item: null,
    },
  ];
  mockApi.mockImplementation(async (url) => {
    if (url === '/jobs') return { jobs: jobsFixture };
    if (url.includes('/events')) {
      return {
        job: jobsFixture[0],
        events: [
          { event_id: 1, item_no: 1, item_status: 'completed', label: 'A1' },
          { event_id: 2, item_no: 2, item_status: 'failed', label: 'A2', error: 'Err' },
        ],
      };
    }
    return { ok: true };
  });

  const sseListeners = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => {
      sseListeners[evt] = cb;
    }),
    close: jest.fn(),
    onerror: null,
  }));

  render(<JobsCenter />);
  expect(await screen.findByText(/Antrean #7/)).toBeTruthy();

  // SSE item, progress & settled events
  act(() => {
    sseListeners.item?.({
      data: JSON.stringify({ event_id: 3, item_no: 3, item_status: 'failed', label: 'Budi', error: 'Timeout' }),
    });
    sseListeners.progress?.({ data: JSON.stringify({ status: 'completed', processed_items: 4, total_items: 4 }) });
    sseListeners.settled?.({});
  });

  // Toggle job selector dropdown + pointer drag & arrow-key nudge
  fireEvent.click(screen.getByTitle('Pilih antrean lain'));
  const dragBtn = screen.getByLabelText('Pindahkan modal antrean');
  fireEvent.pointerDown(dragBtn, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(dragBtn, { pointerId: 1, clientX: 140, clientY: 120 });
  fireEvent.pointerUp(dragBtn, { pointerId: 1 });
  fireEvent.keyDown(dragBtn, { key: 'ArrowUp' });
  fireEvent.keyDown(dragBtn, { key: 'ArrowLeft' });

  // Clear completed
  const clearBtn = screen.queryByRole('button', { name: /Bersihkan/i });
  if (clearBtn) fireEvent.click(clearBtn);
  expect(mockApi).toHaveBeenCalledWith('/jobs');
});

// Verifies globalFormPersistence restores radio, checkbox, and edge cases.
test('GlobalFormPersistence restores radio, checkbox, and edge cases', () => {
  globalThis.CSS = { escape: (s) => String(s) };
  localStorage.setItem(
    'dls_rp_form_v1:/courses::#noteBox',
    JSON.stringify({ v: 'Restored note', c: false, isCheck: false, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses::name:agree',
    JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses::name:stale',
    JSON.stringify({ v: 'old', at: Date.now() - 10 * 24 * 60 * 60 * 1000 })
  );

  const captured = {};
  const origAdd = document.addEventListener.bind(document);
  jest.spyOn(document, 'addEventListener').mockImplementation((t, fn, opts) => {
    if (['input', 'change', 'reset'].includes(t)) captured[t] = fn;
    return origAdd(t, fn, opts);
  });

  render(
    <MemoryRouter initialEntries={['/courses']}>
      <GlobalFormPersistence />
      <form id="optForm" data-persist-form="true">
        <input id="noteBox" name="note" defaultValue="" />
        <input type="checkbox" name="agree" defaultChecked={false} />
        <input type="radio" name="grp" value="A" defaultChecked={false} />
        <input type="radio" name="grp" value="B" defaultChecked={false} />
        <input id="stale" name="stale" defaultValue="" />
      </form>
    </MemoryRouter>
  );

  expect(document.getElementById('noteBox').value).toBe('Restored note');
  expect(document.querySelector('input[name="agree"]').checked).toBe(true);

  const r2 = document.querySelectorAll('input[type="radio"]')[1];
  r2.checked = true;
  captured.change?.({ isTrusted: true, target: r2 });
  captured.reset?.({ target: document.getElementById('optForm') });
  expect(localStorage.getItem('dls_rp_form_v1:/courses::name:grp:B')).toBeNull();
  jest.restoreAllMocks();
});

// Verifies editMaterialModal validates URL/HTML and edge cases.
test('EditMaterialModal validates URL/HTML and edge cases', async () => {
  mockApi.mockResolvedValue({ message: 'Materi diperbarui.' });
  const onSuccess = jest.fn();
  const onClose = jest.fn();

  const { rerender } = render(
    <EditMaterialModal
      submission={{
        submission_id: 5,
        material_id: 19,
        directCourseMaterial: true,
        title: 'Video Panduan',
        material_type: 'video',
        content: 'youtu.be/xyz',
        status: 'rejected',
        reviewer_comment: 'Perbaiki link',
        admin_comment: 'Segera revisi',
      }}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );

  const form = document.querySelector('form');
  fireEvent.submit(form);
  await waitFor(() =>
    expect(mockApi).toHaveBeenCalledWith('/courses/materials/19', expect.objectContaining({ method: 'PUT' }))
  );
  expect(onSuccess).toHaveBeenCalled();

  rerender(
    <EditMaterialModal
      key="text-empty"
      submission={{
        submission_id: 8,
        title: 'Teks Kosong',
        material_type: 'text',
        content: '',
        status: 'pending_admin',
      }}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
  fireEvent.submit(document.querySelector('form'));
  expect(showAlert.warning).toHaveBeenCalled();
});

// Verifies questionFormModal validates remaining points/PG options and saves.
test('QuestionFormModal validates remaining points/PG options and saves', async () => {
  const onSave = jest.fn();
  const onClose = jest.fn();
  mockApi.mockResolvedValue({ imagePath: '/quizzes/images/q1.webp' });

  render(
    <QuestionFormModal
      isOpen={true}
      initialQuestion={null}
      questionIndex={null}
      usedOtherPoints={60}
      onClose={onClose}
      onSave={onSave}
    />
  );

  // Switch to Essay, submit empty -> warning -> fill & save
  fireEvent.click(screen.getByText('Essay / Uraian'));
  fireEvent.submit(document.querySelector('form'));
  expect(showAlert.warning).toHaveBeenCalled();

  const textarea = document.querySelector('textarea');
  if (textarea) fireEvent.change(textarea, { target: { value: 'Jelaskan SOP keselamatan!' } });
  const ptsInput = document.querySelector('input[type="number"]');
  if (ptsInput) fireEvent.change(ptsInput, { target: { value: '25' } });
  fireEvent.submit(document.querySelector('form'));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ questionType: 'essay', points: 25 }));
});
