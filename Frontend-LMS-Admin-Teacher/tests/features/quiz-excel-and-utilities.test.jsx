import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Button from '../../src/components/Button';
import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile,
} from '../../src/features/quizzes/utils/quiz-excel';
const { sanitizeHtml } = require('../../src/utils/sanitizeHtml');

describe('quiz-excel export, template generation, and edge cases', () => {
  const origCreateUrl = globalThis.URL.createObjectURL;
  const origRevokeUrl = globalThis.URL.revokeObjectURL;

  beforeEach(() => {
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-xlsx');
    globalThis.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    globalThis.URL.createObjectURL = origCreateUrl;
    globalThis.URL.revokeObjectURL = origRevokeUrl;
    jest.restoreAllMocks();
  });

  // Verifies generates quiz template and exports existing questions into xlsx.
  it('generates quiz template and exports existing questions into xlsx', () => {
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadQuizTemplateXlsx('Pretest');
    exportQuizQuestionsXlsx(
      [
        {
          questionType: 'pg',
          text: 'Apa itu 5S?',
          points: 60,
          options: ['Sort', 'Shine', 'Standardize'],
          correctOption: 1,
        },
        { questionType: 'essay', text: 'Jelaskan K3', points: 40, answerKey: 'Safety first' },
      ],
      'Post Test',
      'Evaluasi Safety'
    );
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(globalThis.URL.createObjectURL).toHaveBeenCalledTimes(2);
  });

  // Parses semicolon/comma CSV files and edge cases.
  it('parses semicolon/comma CSV files and edge cases', async () => {
    const csvOk = [
      'NO;TIPE SOAL;PERTANYAAN / INSTRUKSI;SKOR (0-100);OPSI A;OPSI B;OPSI C;OPSI D;OPSI E;OPSI F;KUNCI PG (A-F);KUNCI / PEDOMAN',
      '1;pg;"Pertanyaan, dengan koma";50;Benar;;Salah;;;;C;',
      '2;essay;Jelaskan fungsi LOTO;30;;;;;;; ;Wajib dikunci',
      '3;file_upload;Unggah laporan audit;20;;;;;;;;Format PDF',
    ].join('\n');
    const fileOk = {
      name: 'soal.csv',
      async text() {
        return `\uFEFF${csvOk}`;
      },
    };
    const parsedOk = await parseAndValidateQuizImportFile(fileOk);
    expect(parsedOk.errors).toEqual([]);
    expect(parsedOk.totalPoints).toBe(100);
    expect(parsedOk.questions).toHaveLength(3);
    expect(parsedOk.questions[0].correctOption).toBe(1);

    const csvBad = [
      'NO,TIPE SOAL,PERTANYAAN / INSTRUKSI,SKOR (0-100),OPSI A,OPSI B,KUNCI PG (A-F)',
      '1,unknown,Teks?,50,A,B,A',
      '2,pg,X,50,OnlyOne,,B',
      '3,essay,Hanya 50 poin,50,,,',
    ].join('\n');
    const fileBad = {
      name: 'bad.csv',
      async text() {
        return csvBad;
      },
    };
    const parsedBad = await parseAndValidateQuizImportFile(fileBad);
    expect(parsedBad.errors.length).toBeGreaterThanOrEqual(3);

    await expect(parseAndValidateQuizImportFile(null)).rejects.toThrow();
    await expect(parseAndValidateQuizImportFile({ name: 'bad.txt' })).rejects.toThrow();
  });

  // Verifies reads uncompressed ZIP OOXML sheets cleanly via.
  it('reads uncompressed ZIP OOXML sheets cleanly via', async () => {
    // Capture exact blob bytes produced by exportQuizQuestionsXlsx (makeZip builds valid STORED ZIP entries!).
    let capturedBlob = null;
    globalThis.URL.createObjectURL = jest.fn((blob) => {
      capturedBlob = blob;
      return 'blob:x';
    });
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadQuizTemplateXlsx('Modul');
    expect(capturedBlob).toBeTruthy();

    const parsedXlsx = await parseAndValidateQuizImportFile({
      name: 'template.xlsx',
      async arrayBuffer() {
        return capturedBlob.arrayBuffer();
      },
    });
    expect(parsedXlsx.errors).toEqual([]);
    expect(parsedXlsx.totalPoints).toBe(100);
    expect(parsedXlsx.questions).toHaveLength(3);
  });
});

describe('sanitizeHtml and action-controls DOM decoration', () => {
  // Strips dangerous XSS vectors, unwraps unknown tags, and edge cases.
  it('strips dangerous XSS vectors, unwraps unknown tags, and edge cases', () => {
    const dirty =
      '<!-- x --><p class="lead">Halo <strong>DENSO</strong><script>alert(1)</script><iframe src="https://x"></iframe>' +
      '<svg></svg><form><input></form><custom>keep</custom>' +
      '<a href="https://denso.co.id" target="_blank" onclick="steal()">Link</a>' +
      '<a href="javascript:evil()">Bad</a>' +
      '<img src="data:image/webp;base64,AAAA" onerror="evil()" alt="Pic" /></p>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).toContain('keep');
    expect(sanitizeHtml('   ')).toBe('');
  });

  // Verifies auto-decorates plain action controls and groups icon buttons via.
  it('auto-decorates plain action controls and groups icon buttons via', async () => {
    document.body.innerHTML = `
      <table><tr><td>
        <button id="editRowBtn" type="button" style="background-color: transparent;"><svg></svg>Edit</button>
        <button id="delRowBtn" type="button" style="background-color: transparent;">Hapus</button>
        <button id="viewRowBtn" type="button" style="background-color: transparent;">Lihat</button>
      </td></tr></table>
      <div id="gridGroup">
        <button type="button">Satu Info</button>
        <button type="button">Dua Info</button>
        <button type="button">Tiga Info</button>
        <button type="button">Empat Info</button>
      </div>
    `;
    // jsdom omits innerText; mirror textContent so decorateAction reads visible button labels.
    document.querySelectorAll('button').forEach((btn) => {
      Object.defineProperty(btn, 'innerText', { value: btn.textContent.trim(), configurable: true });
    });
    await import('../../src/utils/action-controls.js');
    expect(document.getElementById('editRowBtn').classList.contains('dls-action-icon-only')).toBe(true);
    expect(document.getElementById('delRowBtn').classList.contains('dls-action-solid-danger')).toBe(true);
    expect(document.getElementById('gridGroup').classList.contains('dls-action-grid-2x2')).toBe(true);
  });

  // Verifies centered spinner, fetch correlation, form submit lock, pageshow reset, and Button loading overlay.
  it('applies centered spinner and rate-limit lock on process/fetch/submit buttons', async () => {
    let resolveFetch;
    const origFetch = globalThis.fetch;
    const mockFetch = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    globalThis.fetch = mockFetch;
    try {
      jest.resetModules();
      document.body.innerHTML = `
        <aside id="dlsAdminSidebar" data-dls-spin-ignore="true">
          <nav>
            <a id="sidebarNavLink" href="/grades" class="dls-btn">Keluar dari Akun</a>
            <button id="sidebarEditBtn" type="button">Edit Profil &amp; Password</button>
          </nav>
        </aside>
        <form id="demoForm">
          <button id="submitProcessBtn" type="submit">Simpan Data</button>
          <button id="closeModalBtn" type="button">Batal</button>
        </form>
        <button id="fetchActionBtn" type="button">Ekspor Data</button>
      `;
      document.querySelectorAll('button, a').forEach((el) => {
        Object.defineProperty(el, 'innerText', { value: el.textContent.trim(), configurable: true });
      });
      await import('../../src/utils/action-controls.js');

      const sidebarNavLink = document.getElementById('sidebarNavLink');
      const sidebarEditBtn = document.getElementById('sidebarEditBtn');
      sidebarNavLink.addEventListener('click', (e) => {
        e.preventDefault();
        void window.fetch('/api/grades');
      });
      sidebarNavLink.click();
      sidebarEditBtn.click();
      expect(sidebarNavLink.classList.contains('dls-btn-processing')).toBe(false);
      expect(sidebarNavLink.getAttribute('aria-busy')).toBeNull();
      expect(sidebarEditBtn.classList.contains('dls-btn-processing')).toBe(false);
      expect(sidebarEditBtn.disabled).toBe(false);

      const fetchBtn = document.getElementById('fetchActionBtn');
      const closeBtn = document.getElementById('closeModalBtn');
      fetchBtn.addEventListener('click', () => {
        void window.fetch('/api/test');
      });
      closeBtn.click();
      expect(closeBtn.classList.contains('dls-btn-processing')).toBe(false);

      const fetchCallsBeforeAction = mockFetch.mock.calls.length;
      fetchBtn.click();
      expect(fetchBtn.classList.contains('dls-btn-processing')).toBe(true);
      expect(fetchBtn.getAttribute('aria-busy')).toBe('true');
      expect(fetchBtn.disabled).toBe(true);
      expect(fetchBtn.querySelector('.dls-btn-spinner-wrap .dls-btn-spinner')).toBeTruthy();

      // Spam click during active request is ignored
      fetchBtn.click();
      expect(mockFetch).toHaveBeenCalledTimes(fetchCallsBeforeAction + 1);

      resolveFetch({ ok: true });
      await new Promise((r) => setTimeout(r, 340));
      expect(fetchBtn.classList.contains('dls-btn-processing')).toBe(false);
      expect(fetchBtn.disabled).toBe(false);

      // Form submit lock clears cleanly on pageshow
      const submitBtn = document.getElementById('submitProcessBtn');
      const form = document.getElementById('demoForm');
      const submitEvt = new Event('submit', { bubbles: true, cancelable: false });
      Object.defineProperty(submitEvt, 'submitter', { value: submitBtn });
      form.dispatchEvent(submitEvt);
      expect(submitBtn.classList.contains('dls-btn-processing')).toBe(true);
      window.dispatchEvent(new Event('pageshow'));
      expect(submitBtn.classList.contains('dls-btn-processing')).toBe(false);

      // Button component centered spinner overlay
      let finishBtnPromise;
      render(
        React.createElement(
          Button,
          {
            onClick: () =>
              new Promise((r) => {
                finishBtnPromise = r;
              }),
          },
          'Kirim Data'
        )
      );
      const reactBtn = screen.getByRole('button', { name: /Kirim Data/i });
      fireEvent.click(reactBtn);
      expect(reactBtn.disabled).toBe(true);
      expect(reactBtn.getAttribute('aria-busy')).toBe('true');
      expect(reactBtn.querySelector('.dls-btn-spinner-wrap svg')).toBeTruthy();
      expect(reactBtn.querySelector('.dls-btn-content')?.className).toContain('opacity-0');
      finishBtnPromise();
      await waitFor(() => expect(reactBtn.disabled).toBe(false));

      // Button without loading prop still receives centered spinner on sync fetch and cleans up
      document.body.insertAdjacentHTML(
        'beforeend',
        `
        <button id="dlsFireAndForgetBtn" type="button" class="dls-btn" style="color: rgb(255, 255, 255);">Simpan Draf</button>
        <button id="managedReactBtn" type="button" data-dls-spin-managed="true" style="color: rgb(255, 255, 255);"><span>Masuk</span></button>
        <button id="clearAbsoluteBtn" type="button" class="absolute" aria-label="Reset pencarian">X</button>
      `
      );
      const fireBtn = document.getElementById('dlsFireAndForgetBtn');
      const managedBtn = document.getElementById('managedReactBtn');
      const clearBtn = document.getElementById('clearAbsoluteBtn');
      Object.defineProperty(fireBtn, 'innerText', { value: 'Simpan Draf', configurable: true });
      Object.defineProperty(managedBtn, 'innerText', { value: 'Masuk', configurable: true });
      Object.defineProperty(clearBtn, 'innerText', { value: 'X', configurable: true });

      fireBtn.addEventListener('click', () => {
        void window.fetch('/api/fire');
      });
      managedBtn.addEventListener('click', () => {
        void window.fetch('/api/managed');
      });
      clearBtn.addEventListener('click', () => {
        void window.fetch('/api/clear');
      });

      fireBtn.click();
      await Promise.resolve();
      expect(fireBtn.classList.contains('dls-btn-processing')).toBe(true);
      expect(fireBtn.style.getPropertyValue('--dls-spinner-color')).toBe('rgb(255, 255, 255)');
      expect(fireBtn.querySelector(':scope > .dls-btn-spinner-wrap[data-dls-injected-spinner="true"]')).toBeTruthy();
      resolveFetch({ ok: true });
      await new Promise((r) => setTimeout(r, 340));
      expect(fireBtn.classList.contains('dls-btn-processing')).toBe(false);
      expect(fireBtn.querySelector(':scope > .dls-btn-spinner-wrap')).toBeNull();

      managedBtn.click();
      expect(managedBtn.classList.contains('dls-btn-processing')).toBe(false);
      expect(managedBtn.querySelector(':scope > .dls-btn-spinner-wrap')).toBeNull();
      resolveFetch({ ok: true });

      clearBtn.click();
      expect(clearBtn.classList.contains('dls-btn-processing')).toBe(false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
