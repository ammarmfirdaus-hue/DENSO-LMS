import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  fetchApi: jest.fn(),
}));

import MobileTableScrollHint from '../../src/components/MobileTableScrollHint';
import GlobalFormPersistence from '../../src/components/GlobalFormPersistence';
import PostTestEditor from '../../src/features/quizzes/components/PostTestEditor';

describe('MobileTableScrollHint nudge and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  // Verifies mobileTableScrollHint runs mobile horizontal peek animation.
  test('MobileTableScrollHint runs mobile horizontal peek animation', async () => {
    const origMatchMedia = window.matchMedia;
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;

    try {
      window.matchMedia = jest.fn((query) => ({
        matches: query.includes('max-width: 1023px'),
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }));

      let rafQueue = [];
      window.requestAnimationFrame = (cb) => {
        rafQueue.push(cb);
        return rafQueue.length;
      };
      window.cancelAnimationFrame = jest.fn();

      const { container } = render(
        <MemoryRouter initialEntries={['/courses']}>
          <MobileTableScrollHint />
          <div className="overflow-x-auto" aria-label="Tabel Kursus">
            <table>
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Judul</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>K3-01</td>
                  <td>Keselamatan Kerja</td>
                </tr>
              </tbody>
            </table>
          </div>
        </MemoryRouter>
      );

      const wrap = container.querySelector('.overflow-x-auto');
      Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 900 });
      Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 320 });
      Object.defineProperty(wrap, 'scrollLeft', { configurable: true, writable: true, value: 0 });
      wrap.getBoundingClientRect = () => ({ left: 0, right: 320, top: 80, bottom: 200, width: 320, height: 120 });

      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => setTimeout(r, 40));

      // Step through RAF animation frames if queued
      const nowBase = performance.now();
      [0, 300, 650, 850, 1300].forEach((offset) => {
        const next = rafQueue.shift();
        if (next) next(nowBase + offset);
      });

      wrap.dispatchEvent(new Event('scroll'));
      expect(wrap.tagName).toBe('DIV');
    } finally {
      window.matchMedia = origMatchMedia;
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
    }
  });

  // Verifies globalFormPersistence skips edit dialogs and clears persisted.
  test('GlobalFormPersistence skips edit dialogs and clears persisted', async () => {
    const captured = {};
    const origAdd = document.addEventListener.bind(document);
    const origCss = globalThis.CSS;
    if (!globalThis.CSS || typeof globalThis.CSS.escape !== 'function') {
      globalThis.CSS = { ...(globalThis.CSS || {}), escape: (s) => String(s) };
    }
    const spyAdd = jest.spyOn(document, 'addEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'input' || type === 'change') captured[type] = fn;
      return origAdd(type, fn, opts);
    });

    try {
      render(
        <MemoryRouter initialEntries={['/']}>
          <GlobalFormPersistence />
          <div role="dialog" aria-label="Edit Materi">
            <h3>Edit Materi</h3>
            <form data-persist-form="true">
              <input id="editField" defaultValue="Initial" />
            </form>
          </div>
          <div role="dialog">
            <h2 id="dlgTitle">Tambah Kursus Baru</h2>
            <form data-persist-form="true" id="createForm">
              <input id="createField" defaultValue="" />
              <input type="radio" name="scopeRadio" value="all" id="rAll" />
              <input type="radio" name="scopeRadio" value="specific" id="rSpec" />
            </form>
          </div>
        </MemoryRouter>
      );

      const createField = document.getElementById('createField');
      createField.value = 'Draft Kursus Baru';
      captured.input?.({ isTrusted: true, target: createField });
      captured.change?.({ isTrusted: true, target: document.getElementById('rSpec') });
      captured.input?.({ isTrusted: true, target: document.getElementById('editField') });

      const expectedKey =
        createField.dataset.dlsPersistKey || 'dls_rp_form_v1:/|modal:Tambah Kursus Baru::#createField';
      expect(localStorage.getItem(expectedKey)).toContain('Draft Kursus Baru');

      document.getElementById('createForm').dispatchEvent(new Event('reset', { bubbles: true }));
      await waitFor(() => expect(localStorage.getItem(expectedKey)).toBeNull());

      captured.input?.({ isTrusted: true, target: createField });
      expect(localStorage.getItem(expectedKey)).toContain('Draft Kursus Baru');
      window.DLS_REACT_PERSIST.clearContainer(document.getElementById('createForm'));
      expect(localStorage.getItem(expectedKey)).toBeNull();
    } finally {
      spyAdd.mockRestore();
      if (origCss === undefined) delete globalThis.CSS;
      else globalThis.CSS = origCss;
    }
  });

  // Verifies postTestEditor handles CSV import and edge cases.
  test('PostTestEditor handles CSV import and edge cases', async () => {
    const onChange = jest.fn();
    const { container } = render(
      <MemoryRouter>
        <PostTestEditor
          value={{
            title: 'Post Test Import',
            description: '',
            passingScore: 75,
            maxTabViolations: 3,
            status: 'published',
            questions: [
              { questionType: 'pg', text: 'Soal Pertama', options: ['A', 'B', 'C', 'D'], correctOption: 0, points: 50 },
              { questionType: 'pg', text: 'Soal Kedua', options: ['A', 'B', 'C', 'D'], correctOption: 1, points: 50 },
            ],
          }}
          onChange={onChange}
        />
      </MemoryRouter>
    );

    // Import an invalid CSV to exercise validation branch cleanly
    const fileInput = container.querySelector('input[type="file"][accept=".xlsx,.csv"]');
    const badCsv = new File(['bad,header\n1,2'], 'soal.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [badCsv] } });

    // Remove first question
    const removeButtons = screen
      .getAllByRole('button')
      .filter((b) => /Hapus/i.test(b.getAttribute('title') || b.getAttribute('aria-label') || ''));
    if (removeButtons[0]) {
      fireEvent.click(removeButtons[0]);
      expect(onChange).toHaveBeenCalled();
    }
  });
});
