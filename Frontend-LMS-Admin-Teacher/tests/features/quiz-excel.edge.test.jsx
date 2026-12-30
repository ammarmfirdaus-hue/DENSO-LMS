import {
  downloadQuizTemplateXlsx,
  exportQuizQuestionsXlsx,
  parseAndValidateQuizImportFile,
  readXlsxFileMatrix,
  readXlsxWorkbookMatrices,
} from '../../src/features/quizzes/utils/quiz-excel';

describe('quiz-excel edge validation, exports, and deflate handling', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    URL.createObjectURL = jest.fn(() => 'blob:mock-quiz');
    URL.revokeObjectURL = jest.fn();
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // Verifies downloads template/export workbooks and schedules URL cleanup.
  test('downloads template/export workbooks and schedules URL cleanup', () => {
    downloadQuizTemplateXlsx('Pretest');
    exportQuizQuestionsXlsx(
      [
        { questionType: 'pg', text: 'Soal 1', points: 50, options: ['A', 'B'], correctOption: 0 },
        { questionType: 'essay', text: 'Soal 2', points: 50, answerKey: 'Kunci' },
      ],
      'Post Test',
      'Evaluasi K3'
    );
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1600);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  // Rejects invalid ZIP buffers and unsupported compression when.
  test('rejects invalid ZIP buffers and unsupported compression when', async () => {
    const invalidBuf = new Uint8Array([1, 2, 3, 4]).buffer;
    await expect(readXlsxFileMatrix({ arrayBuffer: async () => invalidBuf })).rejects.toThrow(
      /ar(sip|chive|sif)|XLSX/i
    );
    await expect(readXlsxWorkbookMatrices({ arrayBuffer: async () => invalidBuf })).rejects.toThrow(/XLSX/i);

    await expect(parseAndValidateQuizImportFile({ name: 'bad.txt', text: async () => '' })).rejects.toThrow(
      /Format file harus/i
    );
  });

  // validates CSV error cases.
  test('validates CSV error cases', async () => {
    const hdr = 'No,Tipe Soal,Pertanyaan / Instruksi,Skor,Opsi A,Opsi B,Opsi C,Opsi D,Opsi E,Opsi F,Kunci PG,Catatan';

    const emptyRes = await parseAndValidateQuizImportFile({ name: 'empty.csv', text: async () => hdr });
    expect(emptyRes.errors[0]).toMatch(/tidak memiliki baris soal/i);

    const noValidRes = await parseAndValidateQuizImportFile({
      name: 'blank.csv',
      text: async () => `${hdr}\nTOTAL SKOR,,,,,,,,,\n,,,,`,
    });
    expect(noValidRes.errors[0]).toMatch(/Tidak ditemukan soal yang valid/i);

    const rowErrors = await parseAndValidateQuizImportFile({
      name: 'errs.csv',
      text: async () =>
        [
          hdr,
          '1,unknown,Pertanyaan invalid,10,,,,,,,,',
          '2,pg,X,10,A,B,,,,,A,',
          '3,pg,Skor salah,999,A,B,,,,,A,',
          '4,pg,Kurang opsi,10,Satu,,,,,,A,',
          '5,pg,Kunci kosong,10,A,B,,,,,D,',
        ].join('\n'),
    });
    expect(rowErrors.errors.length).toBeGreaterThanOrEqual(5);

    const sumMismatch = await parseAndValidateQuizImportFile({
      name: 'sum.csv',
      text: async () => `${hdr}\n1,essay,Uraian,40,,,,,,,\n`,
    });
    expect(sumMismatch.errors.some((e) => /Total skor wajib tepat 100/i.test(e))).toBe(true);
  });
});
