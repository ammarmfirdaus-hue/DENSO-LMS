/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TextEncoder, TextDecoder } from 'node:util';
import { zlibSync } from 'node:zlib';

if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
if (!globalThis.TextDecoder) globalThis.TextDecoder = TextDecoder;

jest.mock('../../src/api/client', () => ({ api: jest.fn(), apiUrl: jest.fn((p) => p) }));
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { confirm: jest.fn(async () => true), success: jest.fn(), error: jest.fn(), warning: jest.fn() }
}));

const { api } = require('../../src/api/client');
const quizExcel = require('../../src/features/quizzes/quiz-excel');
const StudentQuizAnswersModal = require('../../src/features/grades/StudentQuizAnswersModal').default;
const showAlert = require('../../src/utils/alert').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

// Verifies quiz-excel parses valid/invalid CSV and edge cases.
test('quiz-excel parses valid/invalid CSV and edge cases', async () => {
  // Invalid extension
  await expect(quizExcel.parseAndValidateQuizImportFile({ name: 'bad.txt' })).rejects.toThrow();

  // Semicolon CSV with pg/essay/file_upload summing to 100
  const csvOk = [
    'NO;TIPE SOAL;PERTANYAAN / INSTRUKSI;SKOR (0-100);OPSI A;OPSI B;OPSI C;OPSI D;OPSI E;OPSI F;KUNCI PG (A-F);KUNCI / PEDOMAN',
    '1;pg;"Pertanyaan ""satu""";50;Benar;;Cadangan;;;A;',
    '2;esai;Jelaskan 5S;25;;;;;;;Pedoman',
    '3;file_upload;Unggah bukti;25;;;;;;;;'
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
    '6,pg,Total bukan seratus,20,A,B,,,,,B'
  ].join('\n');
  const badRes = await quizExcel.parseAndValidateQuizImportFile({ name: 'bad.csv', text: async () => csvBad });
  expect(badRes.errors.length).toBeGreaterThanOrEqual(5);

  // Real minimal ZIP/XLSX with sharedStrings + inlineStr + number cells
  const crc32 = (buf) => {
    let c = ~0;
    for (const b of buf) { c ^= b; for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); }
    return (~c) >>> 0;
  };
  const buildZip = (files) => {
    const locals = []; const centrals = []; let offset = 0;
    for (const [name, content] of Object.entries(files)) {
      const nBuf = Buffer.from(name, 'utf8');
      const dBuf = Buffer.from(content, 'utf8');
      const crc = crc32(dBuf);
      const l = Buffer.alloc(30 + nBuf.length);
      l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0, 8);
      l.writeUInt32LE(crc, 14); l.writeUInt32LE(dBuf.length, 18); l.writeUInt32LE(dBuf.length, 22);
      l.writeUInt16LE(nBuf.length, 26); nBuf.copy(l, 30);
      locals.push(l, dBuf);

      const c = Buffer.alloc(46 + nBuf.length);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
      c.writeUInt32LE(crc, 16); c.writeUInt32LE(dBuf.length, 20); c.writeUInt32LE(dBuf.length, 24);
      c.writeUInt16LE(nBuf.length, 28); c.writeUInt32LE(offset, 42); nBuf.copy(c, 46);
      centrals.push(c);
      offset += l.length + dBuf.length;
    }
    const cdSize = centrals.reduce((s, b) => s + b.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8);
    eocd.writeUInt16LE(Object.keys(files).length, 10); eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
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
    arrayBuffer: async () => zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength)
  });
  expect(xlsxRes.questions).toHaveLength(1);
  expect(xlsxRes.totalPoints).toBe(100);
});

// Verifies studentQuizAnswersModal loads multiple attempts and edge cases.
test('StudentQuizAnswersModal loads multiple attempts and edge cases', async () => {
  localStorage.setItem('dls_draft_grade_attempt_201', JSON.stringify({ feedback: 'Draft lama', results: { '12': true } }));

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
            { question_id: 11, question_type: 'pg', question_text: 'PG Q', options: ['A', 'B'], correct_option: 0, student_answer: { type: 'pg', selectedIndex: 0 }, points: 50, is_correct: true },
            { question_id: 12, question_type: 'essay', question_text: 'Essay Q', student_answer: { type: 'essay', text: 'Uraian' }, points: 50, is_correct: null }
          ]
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
          questions: []
        }
      ]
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
  await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('/quiz-attempts/201'), expect.objectContaining({ method: 'PATCH' })));

  fireEvent.click(screen.getByText(/Pretest: Pretest/));
  expect(showAlert.success).toHaveBeenCalled();
});
