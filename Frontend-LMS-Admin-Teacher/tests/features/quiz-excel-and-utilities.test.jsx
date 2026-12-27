import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile
} from '../../src/features/quizzes/quiz-excel';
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
        { questionType: 'pg', text: 'Apa itu 5S?', points: 60, options: ['Sort', 'Shine', 'Standardize'], correctOption: 1 },
        { questionType: 'essay', text: 'Jelaskan K3', points: 40, answerKey: 'Safety first' }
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
      '3;file_upload;Unggah laporan audit;20;;;;;;;;Format PDF'
    ].join('\n');
    const fileOk = { name: 'soal.csv', async text() { return `\uFEFF${csvOk}`; } };
    const parsedOk = await parseAndValidateQuizImportFile(fileOk);
    expect(parsedOk.errors).toEqual([]);
    expect(parsedOk.totalPoints).toBe(100);
    expect(parsedOk.questions).toHaveLength(3);
    expect(parsedOk.questions[0].correctOption).toBe(1);

    const csvBad = [
      'NO,TIPE SOAL,PERTANYAAN / INSTRUKSI,SKOR (0-100),OPSI A,OPSI B,KUNCI PG (A-F)',
      '1,unknown,Teks?,50,A,B,A',
      '2,pg,X,50,OnlyOne,,B',
      '3,essay,Hanya 50 poin,50,,,'
    ].join('\n');
    const fileBad = { name: 'bad.csv', async text() { return csvBad; } };
    const parsedBad = await parseAndValidateQuizImportFile(fileBad);
    expect(parsedBad.errors.length).toBeGreaterThanOrEqual(3);

    await expect(parseAndValidateQuizImportFile(null)).rejects.toThrow();
    await expect(parseAndValidateQuizImportFile({ name: 'bad.txt' })).rejects.toThrow();
  });

  // Verifies reads uncompressed ZIP OOXML sheets cleanly via.
  it('reads uncompressed ZIP OOXML sheets cleanly via', async () => {
    // Capture exact blob bytes produced by exportQuizQuestionsXlsx (makeZip builds valid STORED ZIP entries!).
    let capturedBlob = null;
    globalThis.URL.createObjectURL = jest.fn((blob) => { capturedBlob = blob; return 'blob:x'; });
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadQuizTemplateXlsx('Modul');
    expect(capturedBlob).toBeTruthy();

    const parsedXlsx = await parseAndValidateQuizImportFile({
      name: 'template.xlsx',
      async arrayBuffer() { return capturedBlob.arrayBuffer(); }
    });
    expect(parsedXlsx.errors).toEqual([]);
    expect(parsedXlsx.totalPoints).toBe(100);
    expect(parsedXlsx.questions).toHaveLength(3);
  });
});

describe('sanitizeHtml and action-controls DOM decoration', () => {
  // Strips dangerous XSS vectors, unwraps unknown tags, and edge cases.
  it('strips dangerous XSS vectors, unwraps unknown tags, and edge cases', () => {
    const dirty = '<!-- x --><p class="lead">Halo <strong>DENSO</strong><script>alert(1)</script><iframe src="https://x"></iframe>'
      + '<svg></svg><form><input></form><custom>keep</custom>'
      + '<a href="https://denso.co.id" target="_blank" onclick="steal()">Link</a>'
      + '<a href="javascript:evil()">Bad</a>'
      + '<img src="data:image/webp;base64,AAAA" onerror="evil()" alt="Pic" /></p>';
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
});
