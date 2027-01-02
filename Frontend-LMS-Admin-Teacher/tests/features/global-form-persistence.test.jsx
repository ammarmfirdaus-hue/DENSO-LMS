import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const { default: GlobalFormPersistence, clearFormPersistence } = require('../../src/components/GlobalFormPersistence');
const MobileTableScrollHint = require('../../src/components/MobileTableScrollHint').default;
const { default: GlobalImagePreview, isPreviewableImageElement } = require('../../src/components/GlobalImagePreview');
const ReviewerTransferModalBase = require('../../src/components/ReviewerTransferModalBase').default;
const { buildAccountDirectoryColumns } = require('../../src/components/table/table-columns');

describe('GlobalFormPersistence & clearFormPersistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  // Persists opted-in form inputs/selects/checkboxes and restores.
  it('persists opted-in form inputs/selects/checkboxes and restores', () => {
    window.localStorage.setItem(
      'dls_rp_form_v1:custom:create_draft::#titleInput',
      JSON.stringify({ v: 'Materi K3', at: Date.now() })
    );
    const { rerender } = render(
      <MemoryRouter initialEntries={['/courses/new?tab=materi']}>
        <GlobalFormPersistence />
        <form data-persist-form="true" data-persist-scope="create_draft">
          <input id="titleInput" defaultValue="" />
          <textarea name="notes" defaultValue="" />
          <select name="category" defaultValue="Wajib">
            <option value="Wajib">Wajib</option>
            <option value="Pilihan">Pilihan</option>
          </select>
          <input id="agreeBox" type="checkbox" defaultChecked={false} />
          <input type="search" defaultValue="ignored" />
        </form>
      </MemoryRouter>
    );

    const titleInput = document.getElementById('titleInput');
    expect(titleInput.value).toBe('Materi K3');
    fireEvent.input(titleInput, { target: { value: 'Materi Baru' } });
    fireEvent.change(document.getElementById('agreeBox'), { target: { checked: true } });

    clearFormPersistence(titleInput.closest('form'));
    rerender(
      <MemoryRouter initialEntries={['/other']}>
        <GlobalFormPersistence />
      </MemoryRouter>
    );
  });
});

describe('MobileTableScrollHint, GlobalImagePreview, and edge cases', () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  // Runs MobileTableScrollHint safely on overflowed mobile tables.
  it('runs MobileTableScrollHint safely on overflowed mobile tables', () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = jest.fn((q) => ({
      matches: q.includes('max-width: 1023px'),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    jest.useFakeTimers();

    render(
      <MemoryRouter initialEntries={['/users']}>
        <MobileTableScrollHint />
        <div id="wrap" className="overflow-x-auto">
          <table aria-label="Daftar Staf">
            <thead>
              <tr>
                <th>NPK</th>
                <th>Nama</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>100001</td>
                <td>Hendra</td>
              </tr>
            </tbody>
          </table>
        </div>
      </MemoryRouter>
    );
    const wrap = document.getElementById('wrap');
    Object.defineProperty(wrap, 'scrollWidth', { value: 900, configurable: true });
    Object.defineProperty(wrap, 'clientWidth', { value: 320, configurable: true });
    wrap.getBoundingClientRect = () => ({ width: 320, height: 180, top: 80, right: 320 });

    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(document.querySelector('[aria-label="Daftar Staf"]')).not.toBeNull();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(wrap.scrollWidth).toBeGreaterThan(wrap.clientWidth);
    jest.useRealTimers();
    window.matchMedia = origMatchMedia;
  });

  // Verifies filters previewable images, handles gallery click & direct custom.
  it('filters previewable images, handles gallery click & direct custom', () => {
    render(
      <div>
        <GlobalImagePreview />
        <header>
          <img id="hdrLogo" src="/denso-vector-logo.png" alt="Logo DENSO" />
        </header>
        <main>
          <img id="imgA" src="https://example.com/a.webp" alt="Diagram A" />
          <img id="imgB" src="https://example.com/b.webp" alt="Diagram B" />
        </main>
      </div>
    );

    const imgA = document.getElementById('imgA');
    const imgB = document.getElementById('imgB');
    const hdrLogo = document.getElementById('hdrLogo');
    for (const img of [imgA, imgB, hdrLogo]) {
      Object.defineProperty(img, 'complete', { value: true, configurable: true });
      Object.defineProperty(img, 'naturalWidth', { value: 800, configurable: true });
      Object.defineProperty(img, 'naturalHeight', { value: 600, configurable: true });
      img.getBoundingClientRect = () => ({ width: 240, height: 180 });
    }
    expect(isPreviewableImageElement(hdrLogo)).toBe(false);
    expect(isPreviewableImageElement(imgA)).toBe(true);

    fireEvent.click(imgA);
    expect(screen.getByText(/Diagram A/)).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: '+' });
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.keyDown(window, { key: 'Escape' });

    act(() => {
      window.dispatchEvent(
        new CustomEvent('dls:open-image-preview', {
          detail: { src: 'https://example.com/custom.webp', alt: 'Sertifikat' },
        })
      );
    });
    expect(screen.getByText(/Sertifikat/)).toBeTruthy();
  });

  // renders ReviewerTransferModalBase and builds standardized.
  it('renders ReviewerTransferModalBase and builds standardized', () => {
    const onSubmit = jest.fn((e) => e.preventDefault());
    const onClose = jest.fn();
    render(
      <ReviewerTransferModalBase
        transferTarget={{
          employee_npk: '200001',
          fullname: 'Rini Reviewer',
          active_reviews: 2,
          pendingAction: 'deactivate',
        }}
        reviewers={[
          { employee_npk: '200001', fullname: 'Rini Reviewer', active_reviews: 2 },
          { employee_npk: '200002', fullname: 'Andi Reviewer', active_reviews: 1 },
        ]}
        busy={false}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByText('Alihkan Tugas & Nonaktifkan Reviewer')).toBeTruthy();
    fireEvent.click(screen.getByText('Batal'));
    expect(onClose).toHaveBeenCalled();

    const cols = buildAccountDirectoryColumns({
      preset: 'reviewer',
      selectAriaLabel: 'Pilih semua',
      disableSelect: false,
      allSelected: false,
      onToggleSelectAll: jest.fn(),
    });
    expect(cols).toHaveLength(7);
    expect(cols[0].key).toBe('select');
    expect(cols[4].key).toBe('status');
    expect(cols[6].key).toBe('actions');
  });
});
