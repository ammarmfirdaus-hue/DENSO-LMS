import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { downloadCourseTemplateXlsx, parseCourseWorkbook } from '../../src/features/courses/create-course/course-excel';
import * as quizExcel from '../../src/features/quizzes/quiz-excel';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { warning: jest.fn(), success: jest.fn(), error: jest.fn(), confirm: jest.fn(async () => true) },
}));

import CreateCoursePage from '../../src/features/courses/CreateCoursePage';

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
  test('downloads template xlsx and validates workbook structure', () => {
    const spyDl = jest.spyOn(quizExcel, 'downloadBytesAsXlsx').mockImplementation(() => {});
    try {
      downloadCourseTemplateXlsx({ departments: ['IT', 'all'], trainers: ['T01'] });
      expect(spyDl).toHaveBeenCalledWith(expect.any(Uint8Array), 'template-import-course-denso-lms.xlsx');
    } finally {
      spyDl.mockRestore();
    }

    const validResult = parseCourseWorkbook([
      [['KODE', 'JUDUL', 'KAT', 'DIV', 'TR', 'DESC', 'SCOPE', 'NPKS'], ['CRS-99', 'Safety Workbook', 'Wajib', 'all', 'T01', 'Desc', 'specific', 'STU01, STU02']],
      [['URUT', 'KAT', 'JUDUL', 'STATUS', 'QAKTIF', 'QJUDUL', 'QDESC', 'KKM', 'MAXV', 'QSTAT'], [1, 'pretest', 'Pretest Awal', 'active', 'Ya', 'Pretest', '', 75, 3, 'published'], [2, 'modul', 'Modul 1', 'active', 'Tidak', 'Quiz 1', '', 75, 3, 'draft']],
      [['SESI', 'URUT', 'JUDUL', 'TIPE', 'MIN', 'ISI'], ['Modul 1', 1, 'Pengenalan', 'text', 2, 'Isi teks lengkap materi.']],
      [['SESI', 'TIPE', 'PERTANYAAN', 'SKOR', 'A', 'B', 'C', 'D', 'E', 'F', 'KUNCI', 'PEDOMAN'], ['Pretest Awal', 'pg', 'Soal PG?', 100, 'Opsi A', 'Opsi B', '', '', '', '', 'A', '']],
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
  });

  // renders Excel template/import controls in CreateCoursePage.
  test('renders Excel template/import controls in CreateCoursePage', async () => {
    const spyRead = jest.spyOn(quizExcel, 'readXlsxWorkbookMatrices').mockResolvedValueOnce([
      [['KODE', 'JUDUL', 'KAT', 'DIV', 'TR', 'DESC', 'SCOPE', 'NPKS'], ['CRS-XLS', 'Course Import', 'Pilihan', '', 'T01', 'Desc', 'all', '']],
      [['URUT', 'KAT', 'JUDUL', 'STATUS', 'QAKTIF', 'QJUDUL', 'QDESC', 'KKM', 'MAXV', 'QSTAT'], [1, 'modul', 'Modul X', 'active', 'Ya', 'Quiz X', '', 75, 3, 'published']],
      [['SESI', 'URUT', 'JUDUL', 'TIPE', 'MIN', 'ISI'], ['Modul X', 1, 'Materi X', 'link', 1, 'https://denso.local/doc']],
      [['SESI', 'TIPE', 'PERTANYAAN', 'SKOR', 'A', 'B', 'C', 'D', 'E', 'F', 'KUNCI', 'PEDOMAN'], ['Modul X', 'essay', 'Apa LOTO?', 100, '', '', '', '', '', '', '', 'Lockout Tagout']],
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

      await waitFor(() => expect(screen.getByText('Import Excel')).toBeTruthy());
      const fileInput = document.querySelector('input[accept*=".xlsx"]');
      const xlsxFile = new File(['ZIP'], 'course.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
      });

      await waitFor(() => expect(screen.getByText(/Data siap dimuat/i)).toBeTruthy());
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Muat ke Form' }));
      });
      await waitFor(() => expect(screen.getByDisplayValue('CRS-XLS')).toBeTruthy());
    } finally {
      spyRead.mockRestore();
    }
  });
});

