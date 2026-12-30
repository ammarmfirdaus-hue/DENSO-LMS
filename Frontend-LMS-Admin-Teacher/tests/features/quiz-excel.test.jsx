/** @jest-environment jsdom */
// Consolidated quiz-excel, GlobalFormPersistence, JobsCenter, SupportChat, and StudentQuizAnswersModal tests.
import { jest, test, expect, describe, beforeEach } from '@jest/globals';
import assert from 'node:assert/strict';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TextEncoder, TextDecoder } from 'node:util';

if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
if (!globalThis.TextDecoder) globalThis.TextDecoder = TextDecoder;

const mockApi = jest.fn();
const mockCurrentToken = 'tok-1';

jest.mock('../../src/api/client', () => ({
  __esModule: true,
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: mockApi,
  apiUrl: jest.fn((p) => p),
  authToken: { get: () => mockCurrentToken },
  default: mockApi,
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    confirm: jest.fn(async () => true),
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
  },
}));

const { api } = require('../../src/api/client');
const showAlert = require('../../src/utils/alert').default;
const GlobalFormPersistenceModule = require('../../src/components/GlobalFormPersistence');
const GlobalFormPersistence = GlobalFormPersistenceModule.default;
const { clearFormPersistence } = GlobalFormPersistenceModule;
const JobsCenter = require('../../src/components/JobsCenter').default;
const quizExcel = require('../../src/features/quizzes/utils/quiz-excel');
const { downloadQuizTemplateXlsx, exportQuizQuestionsXlsx, parseAndValidateQuizImportFile } = quizExcel;
const SupportChatPage = require('../../src/features/support-chat/DX_LMS_M_Support_Chat').default;
const StudentQuizAnswersModal = require('../../src/features/grades/components/StudentQuizAnswersModal').default;

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.mockReset();
  localStorage.clear();
  URL.createObjectURL = jest.fn(() => 'blob:mock-xlsx');
  URL.revokeObjectURL = jest.fn();
});

describe('quiz-excel and related tools (part 1)', () => {
  class MockEventSource {
    constructor(url) {
      this.url = url;
      this.listeners = {};
    }
    addEventListener(n, fn) {
      if (!this.listeners[n]) this.listeners[n] = [];
      this.listeners[n].push(fn);
    }
    close() {}
  }
  globalThis.EventSource = MockEventSource;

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
          <select name="cat">
            <option value="Wajib">Wajib</option>
            <option value="Pilihan">Pilihan</option>
          </select>
        </form>
        <div role="dialog" aria-label="Edit Materi">
          <form data-persist-form="true">
            <input id="excludedTitle" name="excludedTitle" />
          </form>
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
    exportQuizQuestionsXlsx(
      [
        { questionType: 'pg', text: 'Soal PG?', points: 60, options: ['A1', 'B1'], correctOption: 0 },
        { questionType: 'essay', text: 'Soal Essay?', points: 40, answerKey: 'Kunci' },
      ],
      'Post Test',
      'K3'
    );
    expect(clickSpy).toHaveBeenCalledTimes(2);
    clickSpy.mockRestore();

    const validCsv = [
      'NO;TIPE SOAL;PERTANYAAN / INSTRUKSI;SKOR (0-100);OPSI A;OPSI B;OPSI C;OPSI D;OPSI E;OPSI F;KUNCI PG (A-F);KUNCI / PEDOMAN',
      '1;pg;"Apa kepanjangan K3?";50;Keselamatan Kerja;Kedisiplinan;;;;;A;',
      '2;essay;"Jelaskan 5R";30;;;;;;; ;Ringkas Rapi',
      '3;file_upload;"Upload foto APD";20;;;;;;;;Wajib PDF',
    ].join('\n');

    const csvRes = await parseAndValidateQuizImportFile({
      name: 'soal.csv',
      text: async () => validCsv,
    });
    assert.equal(csvRes.errors.length, 0);
    assert.equal(csvRes.questions.length, 3);
    assert.equal(csvRes.totalPoints, 100);

    const badSumRes = await parseAndValidateQuizImportFile({
      name: 'bad.csv',
      text: async () =>
        'NO,TIPE SOAL,PERTANYAAN,SKOR,OPSI A,OPSI B,C,D,E,F,KUNCI PG,PEDOMAN\n1,pg,Q1,40,A,B,,,,,A,\n2,unknown,Q2,10,,,,,,,',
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
          jobs: [
            {
              job_id: 7,
              job_type: 'enrollment_bulk',
              status: 'running',
              total_items: 10,
              processed_items: 4,
              success_count: 3,
              failure_count: 1,
              current_item: 'NPK 400001',
            },
          ],
        };
      }
      if (url.includes('/events')) {
        return { events: [{ event_id: 1, status: 'failed', item_label: 'NPK 400002', message: 'Timeout' }] };
      }
      if (url === '/support-chat/presence') return { data: { online: true, online_count: 1 } };
      if (url === '/support-chat/conversations') {
        return {
          data: [
            {
              student_id: 1,
              student_npk: '400001',
              student_name: 'Dina Student',
              last_message: 'Butuh bantuan akses',
              last_message_at: new Date().toISOString(),
              unread_count: 1,
            },
          ],
        };
      }
      if (url.startsWith('/support-chat/messages') && (!opts.method || opts.method === 'GET')) {
        return {
          data: [
            {
              message_id: 1,
              sender_role: 'student',
              sender_name: 'Dina',
              message_text: 'Halo Admin',
              created_at: new Date().toISOString(),
            },
          ],
          presence: { online: true, online_count: 1 },
        };
      }
      if (opts.method === 'POST')
        return {
          data: {
            message_id: 2,
            sender_role: 'admin',
            message_text: 'Halo kembali',
            created_at: new Date().toISOString(),
          },
        };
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
    const refreshBtn = screen
      .getAllByRole('button')
      .find((b) => /muat ulang|refresh/i.test(b.getAttribute('aria-label') || b.textContent || ''));
    if (refreshBtn) fireEvent.click(refreshBtn);
  });
});

describe('quiz-excel and StudentQuizAnswersModal (part 2)', () => {
  // Verifies quiz-excel parses valid/invalid CSV and edge cases.
  test('quiz-excel parses valid/invalid CSV and edge cases', async () => {
    // Invalid extension
    await expect(quizExcel.parseAndValidateQuizImportFile({ name: 'bad.txt' })).rejects.toThrow();

    // Semicolon CSV with pg/essay/file_upload summing to 100
    const csvOk = [
      'NO;TIPE SOAL;PERTANYAAN / INSTRUKSI;SKOR (0-100);OPSI A;OPSI B;OPSI C;OPSI D;OPSI E;OPSI F;KUNCI PG (A-F);KUNCI / PEDOMAN',
      '1;pg;"Pertanyaan ""satu""";50;Benar;;Cadangan;;;A;',
      '2;esai;Jelaskan 5S;25;;;;;;;Pedoman',
      '3;file_upload;Unggah bukti;25;;;;;;;;',
    ].join('\n');
    const okRes = await quizExcel.parseAndValidateQuizImportFile({ name: 'quiz.csv', text: async () => csvOk });
    expect(okRes.errors).toEqual([]);
    expect(okRes.questions).toHaveLength(3);
    expect(okRes.totalPoints).toBe(100);

    // CSV with multiple row errors & non-100 sum
    const csvBad = [
      'NO,TIPE SOAL,PERTANYAAN / INSTRUKSI,SKOR (0-100),OPSI A,OPSI B,OPSI C,OPSI D,OPSI E,OPSI F,KUNCI PG (A-F)',
      '1,unknown,Valid,10,A,B,,,,,A',
      '2,pg,X,10,A,B,,,,,A',
      '3,pg,Pertanyaan skor invalid,999,A,B,,,,,A',
      '4,pg,Kurang opsi,10,Satu,,,,,,A',
      '5,pg,Kunci salah,20,A,B,,,,,F',
      '6,pg,Total bukan seratus,20,A,B,,,,,B',
    ].join('\n');
    const badRes = await quizExcel.parseAndValidateQuizImportFile({ name: 'bad.csv', text: async () => csvBad });
    expect(badRes.errors.length).toBeGreaterThanOrEqual(5);

    // Real minimal ZIP/XLSX with sharedStrings + inlineStr + number cells
    const crc32 = (buf) => {
      let c = ~0;
      for (const b of buf) {
        c ^= b;
        for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
      return ~c >>> 0;
    };
    const buildZip = (files) => {
      const locals = [];
      const centrals = [];
      let offset = 0;
      for (const [name, content] of Object.entries(files)) {
        const nBuf = Buffer.from(name, 'utf8');
        const dBuf = Buffer.from(content, 'utf8');
        const crc = crc32(dBuf);
        const l = Buffer.alloc(30 + nBuf.length);
        l.writeUInt32LE(0x04034b50, 0);
        l.writeUInt16LE(20, 4);
        l.writeUInt16LE(0, 8);
        l.writeUInt32LE(crc, 14);
        l.writeUInt32LE(dBuf.length, 18);
        l.writeUInt32LE(dBuf.length, 22);
        l.writeUInt16LE(nBuf.length, 26);
        nBuf.copy(l, 30);
        locals.push(l, dBuf);

        const c = Buffer.alloc(46 + nBuf.length);
        c.writeUInt32LE(0x02014b50, 0);
        c.writeUInt16LE(20, 4);
        c.writeUInt16LE(20, 6);
        c.writeUInt32LE(crc, 16);
        c.writeUInt32LE(dBuf.length, 20);
        c.writeUInt32LE(dBuf.length, 24);
        c.writeUInt16LE(nBuf.length, 28);
        c.writeUInt32LE(offset, 42);
        nBuf.copy(c, 46);
        centrals.push(c);
        offset += l.length + dBuf.length;
      }
      const cdSize = centrals.reduce((s, b) => s + b.length, 0);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(Object.keys(files).length, 8);
      eocd.writeUInt16LE(Object.keys(files).length, 10);
      eocd.writeUInt32LE(cdSize, 12);
      eocd.writeUInt32LE(offset, 16);
      return Buffer.concat([...locals, ...centrals, eocd]);
    };
    const ssXml = '<sst><si><t>pg</t></si><si><t>Pertanyaan XLSX</t></si></sst>';
    const shXml = `<worksheet><sheetData>
    <row r="1"><c r="B1" t="inlineStr"><is><t>Tipe Soal</t></is></c><c r="C1" t="inlineStr"><is><t>Pertanyaan</t></is></c></row>
    <row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c><c r="D2"><v>100</v></c><c r="E2" t="inlineStr"><is><t>Ya</t></is></c><c r="F2" t="inlineStr"><is><t>Tidak</t></is></c><c r="K2" t="inlineStr"><is><t>A</t></is></c></row>
  </sheetData></worksheet>`;
    const zipBuf = buildZip({ 'xl/sharedStrings.xml': ssXml, 'xl/worksheets/sheet1.xml': shXml });
    const xlsxRes = await quizExcel.parseAndValidateQuizImportFile({
      name: 'import.xlsx',
      arrayBuffer: async () => zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength),
    });
    expect(xlsxRes.questions).toHaveLength(1);
    expect(xlsxRes.totalPoints).toBe(100);
  });

  // Verifies studentQuizAnswersModal loads multiple attempts and edge cases.
  test('StudentQuizAnswersModal loads multiple attempts and edge cases', async () => {
    localStorage.setItem(
      'dls_draft_grade_attempt_201',
      JSON.stringify({ feedback: 'Draft lama', results: { 12: true } })
    );

    api.mockImplementation(async (_url, opts) => {
      if (opts?.method === 'PATCH') return { ok: true };
      return {
        student: { npk: '30001', fullname: 'Sari' },
        course: { course_code: 'CRS-1' },
        attempts: [
          {
            attempt_id: 201,
            quiz_id: 1,
            quiz_title: 'Post Test 1',
            session_category: 'post_test',
            quiz_type: 'post_test',
            score: 50,
            passing_score: 75,
            is_auto_submit: true,
            violation_count: 3,
            max_tab_violations: 3,
            grader_feedback: 'Awal',
            submitted_at: new Date().toISOString(),
            questions: [
              {
                question_id: 11,
                question_type: 'pg',
                question_text: 'PG Q',
                options: ['A', 'B'],
                correct_option: 0,
                student_answer: { type: 'pg', selectedIndex: 0 },
                points: 50,
                is_correct: true,
              },
              {
                question_id: 12,
                question_type: 'essay',
                question_text: 'Essay Q',
                student_answer: { type: 'essay', text: 'Uraian' },
                points: 50,
                is_correct: null,
              },
            ],
          },
          {
            attempt_id: 202,
            quiz_id: 2,
            quiz_title: 'Pretest',
            session_category: 'pretest',
            quiz_type: 'pretest',
            score: 100,
            passing_score: 70,
            submitted_at: new Date().toISOString(),
            questions: [],
          },
        ],
      };
    });

    const onSaved = jest.fn();
    render(
      <StudentQuizAnswersModal
        courseRow={{ student_npk: '30001', student_name: 'Sari', course_code: 'CRS-1', course_title: 'Safety' }}
        canEditGrades
        onClose={jest.fn()}
        onScoreSaved={onSaved}
      />
    );

    await screen.findByText(/Post Test: Post Test 1/);

    // Save draft then switch attempts then release
    const saveDraftBtn = screen.getByRole('button', { name: /Simpan Koreksi|Simpan Draft/i });
    fireEvent.click(saveDraftBtn);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining('/quiz-attempts/201'),
        expect.objectContaining({ method: 'PATCH' })
      )
    );

    fireEvent.click(screen.getByText(/Pretest: Pretest/));
    expect(showAlert.success).toHaveBeenCalled();
  });
});
