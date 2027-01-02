import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { downloadCourseTemplateXlsx, parseCourseWorkbook } from '../../src/features/courses/utils/course-excel';
import * as quizExcel from '../../src/features/quizzes/utils/quiz-excel';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { warning: jest.fn(), success: jest.fn(), error: jest.fn(), confirm: jest.fn(async () => true) },
}));

import CreateCoursePage from '../../src/features/courses/DX_LMS_T_Course_Create';

describe('course-excel template, workbook parser, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockApi.mockImplementation(async (path) => {
      if (path === '/org-units') return { departments: [{ name: 'IT' }], positions: [], plants: [] };
      if (path === '/courses/meta/trainers') return { trainers: [{ employee_npk: 'T01', fullname: 'Teacher 1' }] };
      if (path === '/users?role=reviewer') return { users: [] };
      return { ok: true };
    });
  });

  // Verifies downloads template xlsx and validates workbook structure.
  test('downloads template xlsx and validates workbook structure', async () => {
    let capturedBytes = null;
    const spyDl = jest.spyOn(quizExcel, 'downloadBytesAsXlsx').mockImplementation((bytes) => {
      capturedBytes = bytes;
    });
    try {
      downloadCourseTemplateXlsx({
        departments: [{ name: 'IT' }, { name: 'Produksi' }, 'all'],
        trainers: [
          { employee_npk: 'TRN-001', fullname: 'Budi Santoso' },
          { employee_npk: '300002', fullname: 'Raka Pratama' },
        ],
        nextCourseCode: 'DX-CRS-099',
      });
      expect(spyDl).toHaveBeenCalledWith(expect.any(Uint8Array), 'template-import-course-denso-lms.xlsx');
      expect(capturedBytes).toBeTruthy();

      const zipText = new TextDecoder('utf-8').decode(capturedBytes);
      expect(zipText).not.toContain('name="Referensi"');
      expect(zipText).toContain('name="_Pilihan"');
      expect(zipText).toContain('state="hidden"');
      expect(zipText).toContain('name="DivisionOptions"');
      expect(zipText).toContain('name="TrainerOptions"');
      expect(zipText).toContain('name="CourseCodeOptions"');
      expect(zipText).toContain('name="SesiJudulOptions"');
      expect(zipText).toContain('name="MaterialTypeOptions"');
      expect(zipText).toContain('TRN-001 - Budi Santoso');
      expect(zipText).toContain('DX-CRS-099');
      expect(zipText).toContain('FFDC2626');
      expect(zipText).not.toContain('Catatan:');
      expect(zipText).toContain("'_Pilihan'!$A$2:$A$4");
      expect(zipText).toContain("'Course'!$A$2:$A$51");
      expect(zipText).toContain("'Sesi'!$D$2:$D$51");

      const fakeFile = {
        arrayBuffer: async () =>
          capturedBytes.buffer.slice(capturedBytes.byteOffset, capturedBytes.byteOffset + capturedBytes.byteLength),
      };
      const matrices = await quizExcel.readXlsxWorkbookMatrices(fakeFile);
      expect(matrices).toHaveLength(5);
      // Every visible sheet has exactly 1 header row + 1 valid example row.
      expect(matrices[0]).toHaveLength(2);
      expect(matrices[1]).toHaveLength(2);
      expect(matrices[2]).toHaveLength(2);
      expect(matrices[3]).toHaveLength(2);

      // Full round-trip import passes with zero validation errors.
      const roundTrip = parseCourseWorkbook(matrices);
      expect(roundTrip.errors).toEqual([]);
      expect(roundTrip.draft.courseCode).toBe('DX-CRS-099');
      expect(roundTrip.draft.targetDivision).toBe('');
      expect(roundTrip.draft.trainerNpk).toBe('TRN-001');
      expect(roundTrip.draft.sessions).toHaveLength(1);
      expect(roundTrip.draft.sessions[0].materials).toHaveLength(1);
      expect(roundTrip.draft.sessions[0].quiz.questions).toHaveLength(1);
      expect(roundTrip.draft.sessions[0].quiz.questions[0].points).toBe(100);
    } finally {
      spyDl.mockRestore();
    }

    const validResult = parseCourseWorkbook([
      [
        ['KODE', 'JUDUL', 'KAT', 'DIV', 'TR', 'DESC', 'SCOPE', 'NPKS'],
        ['CRS-99', 'Safety Workbook', 'Wajib', 'all', 'T01', 'Desc', 'specific', 'STU01, STU02'],
      ],
      [
        ['URUT', 'KAT', 'JUDUL', 'STATUS', 'QAKTIF', 'QJUDUL', 'QDESC', 'KKM', 'MAXV', 'QSTAT'],
        [1, 'pretest', 'Pretest Awal', 'active', 'Ya', 'Pretest', '', 75, 3, 'published'],
        [2, 'modul', 'Modul 1', 'active', 'Tidak', 'Quiz 1', '', 75, 3, 'draft'],
      ],
      [
        ['SESI', 'URUT', 'JUDUL', 'TIPE', 'MIN', 'ISI'],
        ['Modul 1', 1, 'Pengenalan', 'text', 2, 'Isi teks lengkap materi.'],
      ],
      [
        ['SESI', 'TIPE', 'PERTANYAAN', 'SKOR', 'A', 'B', 'C', 'D', 'E', 'F', 'KUNCI', 'PEDOMAN'],
        ['Pretest Awal', 'pg', 'Soal PG?', 100, 'Opsi A', 'Opsi B', '', '', '', '', 'A', ''],
      ],
    ]);
    expect(validResult.errors).toEqual([]);
    expect(validResult.draft.courseCode).toBe('CRS-99');
    expect(validResult.draft.sessions).toHaveLength(2);
    expect(validResult.draft.sessions[1].materials).toHaveLength(1);

    const invalidResult = parseCourseWorkbook([
      [['H'], ['A', 'B', 'BadCat', '', '', '', 'badscope', '']],
      [['H'], [1, 'invalid_cat', 'S', 'bad', 'Tidak', '', '', 200, -1, 'published']],
      [['H'], ['Missing', 1, 'X', 'pdf', 1, 'x']],
      [['H'], ['Missing', 'pg', '?', 50, 'A', '', '', '', '', '', 'Z', '']],
    ]);
    expect(invalidResult.errors.length).toBeGreaterThan(3);

    // Multi-course workbook routes sessions, materials, and questions by KODE COURSE.
    const multiCourseResult = parseCourseWorkbook([
      [
        ['KODE COURSE *', 'JUDUL COURSE *', 'KATEGORI *', 'DIVISI TARGET', 'TEACHER', 'DESKRIPSI', 'SCOPE', 'NPKS'],
        ['CRS-A', 'Kursus Pertama', 'Wajib', 'IT', 'T01', 'Desc A', 'all', ''],
        ['CRS-B', 'Kursus Kedua', 'Pilihan', '', 'T01', 'Desc B', 'all', ''],
      ],
      [
        [
          'KODE COURSE *',
          'URUTAN *',
          'KATEGORI SESI *',
          'JUDUL SESI *',
          'STATUS',
          'QUIZ AKTIF',
          'JUDUL QUIZ',
          'DESC QUIZ',
          'KKM',
          'MAXV',
          'STATUS QUIZ',
        ],
        ['CRS-A', 1, 'modul', 'Modul A1', 'active', 'Ya', 'Quiz A1', '', 75, 3, 'published'],
        ['CRS-B', 1, 'modul', 'Modul B1', 'active', 'Ya', 'Quiz B1', '', 80, 3, 'published'],
      ],
      [
        ['KODE COURSE *', 'JUDUL SESI MODUL *', 'URUTAN', 'JUDUL MATERI', 'TIPE', 'MIN', 'ISI'],
        ['CRS-A', 'Modul A1', 1, 'Materi A1', 'text', 2, 'Isi materi kursus A.'],
        ['CRS-B', 'Modul B1', 1, 'Materi B1', 'link', 2, 'https://denso.local/b1'],
      ],
      [
        [
          'KODE COURSE *',
          'JUDUL SESI *',
          'TIPE SOAL',
          'PERTANYAAN',
          'SKOR',
          'A',
          'B',
          'C',
          'D',
          'E',
          'F',
          'KUNCI',
          'PEDOMAN',
        ],
        ['CRS-A', 'Modul A1', 'pg', 'Soal A?', 100, 'Ya', 'Tidak', '', '', '', '', 'A', ''],
        ['CRS-B', 'Modul B1', 'essay', 'Soal B?', 100, '', '', '', '', '', '', '', 'Pedoman B'],
      ],
    ]);
    expect(multiCourseResult.errors).toEqual([]);
    expect(multiCourseResult.courses).toHaveLength(2);
    expect(multiCourseResult.courses[0].courseCode).toBe('CRS-A');
    expect(multiCourseResult.courses[0].sessions[0].materials[0].title).toBe('Materi A1');
    expect(multiCourseResult.courses[1].courseCode).toBe('CRS-B');
    expect(multiCourseResult.courses[1].sessions[0].materials[0].title).toBe('Materi B1');
    expect(multiCourseResult.courses[1].sessions[0].quiz.questions[0].questionType).toBe('essay');
  });

  // renders Excel template/import controls in CreateCoursePage.
  test('renders Excel template/import controls in CreateCoursePage', async () => {
    const spyRead = jest.spyOn(quizExcel, 'readXlsxWorkbookMatrices').mockResolvedValueOnce([
      [
        ['KODE', 'JUDUL', 'KAT', 'DIV', 'TR', 'DESC', 'SCOPE', 'NPKS'],
        ['CRS-XLS', 'Course Import', 'Pilihan', '', 'T01', 'Desc', 'all', ''],
      ],
      [
        ['URUT', 'KAT', 'JUDUL', 'STATUS', 'QAKTIF', 'QJUDUL', 'QDESC', 'KKM', 'MAXV', 'QSTAT'],
        [1, 'modul', 'Modul X', 'active', 'Ya', 'Quiz X', '', 75, 3, 'published'],
      ],
      [
        ['SESI', 'URUT', 'JUDUL', 'TIPE', 'MIN', 'ISI'],
        ['Modul X', 1, 'Materi X', 'link', 1, 'https://denso.local/doc'],
      ],
      [
        ['SESI', 'TIPE', 'PERTANYAAN', 'SKOR', 'A', 'B', 'C', 'D', 'E', 'F', 'KUNCI', 'PEDOMAN'],
        ['Modul X', 'essay', 'Apa LOTO?', 100, '', '', '', '', '', '', '', 'Lockout Tagout'],
      ],
    ]);

    try {
      render(
        <MemoryRouter initialEntries={['/courses/new']}>
          <Routes>
            <Route element={<Outlet context={{ npk: 'ADM01', role: 'admin', permissions: ['courses.create'] }} />}>
              <Route path="/courses/new" element={<CreateCoursePage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      );

      expect(await screen.findByText('Import Excel')).toBeTruthy();
      const fileInput = document.querySelector('input[accept*=".xlsx"]');
      const xlsxFile = new File(['ZIP'], 'course.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      fireEvent.change(fileInput, { target: { files: [xlsxFile] } });

      expect(await screen.findByText(/Data siap dimuat/i)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Muat ke Form' }));
      expect(await screen.findByDisplayValue('CRS-XLS')).toBeTruthy();
    } finally {
      spyRead.mockRestore();
    }
  });
});
