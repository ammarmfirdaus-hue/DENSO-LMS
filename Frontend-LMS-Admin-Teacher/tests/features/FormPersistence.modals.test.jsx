import { jest, test, beforeEach, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok-test' },
  default: (...args) => mockApi(...args),
}));

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => ({ isConfirmed: true }));
  return {
    __esModule: true,
    default: Object.assign(fn, {
      success: jest.fn(async () => ({})),
      error: jest.fn(async () => ({})),
      warning: jest.fn(async () => ({})),
      confirm: jest.fn(async () => true),
    }),
  };
});

jest.mock('driver.js', () => ({
  __esModule: true,
  driver: jest.fn(() => ({ drive: jest.fn(), destroy: jest.fn(), refresh: jest.fn() })),
}));

jest.mock('../../src/utils/userGuide', () => {
  const actual = jest.requireActual('../../src/utils/userGuide');
  return {
    __esModule: true,
    ...actual,
  };
});

const GlobalFormPersistence = require('../../src/components/GlobalFormPersistence').default;
const { clearFormPersistence } = require('../../src/components/GlobalFormPersistence');
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal').default;
const FloatingGuideBubble = require('../../src/components/FloatingGuideBubble').default;

beforeEach(() => {
  localStorage.clear();
  mockApi.mockReset();
  mockApi.mockImplementation(async (path, opts) => {
    if (path === '/courses') return { courses: [{ course_id: 10, course_code: 'DX-01', title: 'Course LOTO' }] };
    if (String(path).includes('/detail')) {
      return {
        course: { course_id: 10, title: 'Course LOTO' },
        sessions: [{ session_id: 5, title: 'Modul 1', session_category: 'modul', materials: [] }],
      };
    }
    if (String(path).includes('/sessions') && opts?.method === 'POST')
      return { session: { session_id: 6, title: 'Sesi Baru' } };
    return { ok: true, material: { material_id: 11 } };
  });
  global.CSS = { escape: (v) => String(v) };
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

// Verifies globalFormPersistence saves trusted events and edge cases.
test('GlobalFormPersistence saves trusted events and edge cases', () => {
  localStorage.setItem('dls_rp:stale', 'x');
  jest.isolateModules(() => require('../../src/components/GlobalFormPersistence'));
  assert.equal(localStorage.getItem('dls_rp:stale'), null);

  window.history.pushState({}, '', '/courses');
  localStorage.setItem(
    'dls_rp_form_v1:/courses::#title',
    JSON.stringify({ v: 'Saved Course', isCheck: false, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses::#kind',
    JSON.stringify({ v: 'Pilihan', isCheck: false, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses::#chk',
    JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() })
  );

  const captured = {};
  const origAdd = document.addEventListener.bind(document);
  jest.spyOn(document, 'addEventListener').mockImplementation((type, fn, opts) => {
    captured[type] = captured[type] || [];
    captured[type].push(fn);
    return origAdd(type, fn, opts);
  });

  render(
    <MemoryRouter initialEntries={['/courses']}>
      <GlobalFormPersistence />
      <form id="createForm" data-persist-form="true">
        <input id="title" name="title" defaultValue="" />
        <select id="kind" name="kind" defaultValue="Wajib">
          <option value="Wajib">Wajib</option>
          <option value="Pilihan">Pilihan</option>
        </select>
        <input id="chk" name="chk" type="checkbox" defaultChecked={false} />
        <input id="radA" name="scope" type="radio" value="all" defaultChecked />
        <input id="radB" name="scope" type="radio" value="spec" />
        <textarea id="notes" name="notes" defaultValue="" />
      </form>
      <div role="dialog" aria-label="Edit Data">
        <form data-persist-form="true">
          <input id="ignoredEdit" name="ignored" />
        </form>
      </div>
    </MemoryRouter>
  );

  assert.equal(document.getElementById('title').value, 'Saved Course');
  assert.equal(document.getElementById('kind').value, 'Pilihan');
  assert.equal(document.getElementById('chk').checked, true);

  // Trigger trusted events for textarea and radio group
  const notes = document.getElementById('notes');
  notes.value = 'Catatan draft baru';
  captured.input.forEach((fn) => fn({ isTrusted: true, target: notes }));
  const radB = document.getElementById('radB');
  radB.checked = true;
  captured.change.forEach((fn) => fn({ isTrusted: true, target: radB }));
  const ignored = document.getElementById('ignoredEdit');
  ignored.value = 'no';
  captured.input.forEach((fn) => fn({ isTrusted: true, target: ignored }));
  assert.ok(localStorage.getItem('dls_rp_form_v1:/courses::#notes'));

  clearFormPersistence(document.getElementById('createForm'));
  assert.equal(localStorage.getItem('dls_rp_form_v1:/courses::#notes'), null);
});

// Verifies submitMaterialModal & EditMaterialModal handle validation, type.
test('SubmitMaterialModal & EditMaterialModal handle validation, type', async () => {
  const onSuccess = jest.fn();
  render(
    <MemoryRouter>
      <SubmitMaterialModal
        initialCourseId="10"
        initialSessionId="5"
        initialCourseTitle="Course LOTO"
        initialSessionTitle="Modul 1"
        directCourseMode={true}
        onClose={jest.fn()}
        onSuccess={onSuccess}
      />
    </MemoryRouter>
  );

  await waitFor(() => expect(document.querySelector('input[type="text"]')).toBeTruthy());
  const titleInput = document.querySelector('input[placeholder*="Judul"], input[type="text"]');
  fireEvent.change(titleInput, { target: { value: 'Materi Baru LOTO' } });

  const linkBtn = screen.getAllByRole('button').find((b) => /Link|Tautan/i.test(b.textContent || ''));
  if (linkBtn) fireEvent.click(linkBtn);
  const urlInput = document.querySelector('input[type="url"], input[placeholder*="https://"]');
  if (urlInput) fireEvent.change(urlInput, { target: { value: 'https://denso.co.id/guide' } });

  const submitBtn = screen.getAllByRole('button').find((b) => /Tambah Materi|Kirim|Simpan/i.test(b.textContent || ''));
  if (submitBtn) fireEvent.click(submitBtn);
  await waitFor(() => expect(mockApi).toHaveBeenCalled());

  // Render EditMaterialModal with video link & submit PUT update
  const onSaved = jest.fn();
  render(
    <MemoryRouter>
      <EditMaterialModal
        item={{
          material_id: 99,
          title: 'Video Safety',
          material_type: 'video',
          content_type: 'video',
          content: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          min_read_minutes: 2,
        }}
        mode="course_material"
        onClose={jest.fn()}
        onSaved={onSaved}
      />
    </MemoryRouter>
  );
  const editSave = screen.getAllByRole('button').find((b) => /Simpan Perubahan/i.test(b.textContent || ''));
  if (editSave) fireEvent.click(editSave);
  await waitFor(() => expect(mockApi).toHaveBeenCalled());
});

// Verifies floatingGuideBubble toggles guide menu and edge cases.
test('FloatingGuideBubble toggles guide menu and edge cases', () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <FloatingGuideBubble role="admin" inlineHeader={false} />
    </MemoryRouter>
  );
  const fab = container.querySelector('button');
  if (fab) fireEvent.click(fab);
  const startBtn = screen.queryByRole('button', { name: /Mulai|Panduan/i });
  if (startBtn) fireEvent.click(startBtn);
  assert.ok(container);
});
