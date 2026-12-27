import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  fetchApi: jest.fn(),
  API_BASE: 'http://127.0.0.1:3001/api/v1'
}));

const mockAlert = {
  warning: jest.fn(async () => ({})),
  error: jest.fn(async () => ({})),
  success: jest.fn(async () => ({})),
  confirm: jest.fn(async () => true)
};
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: mockAlert
}));

jest.mock('../../src/utils/compress-forum-image', () => ({
  compressImageToWebP: jest.fn(async (f) => new File(['webp-bytes'], 'cover.webp', { type: 'image/webp' }))
}));

jest.mock('../../src/features/courses/create-course/course-excel', () => ({
  downloadCourseTemplateXlsx: jest.fn(),
  parseCourseWorkbook: jest.fn((matrices) => (
    matrices[0][0][0] === 'ERR'
      ? { errors: ['Judul course wajib diisi'], draft: null }
      : {
          errors: [],
          draft: {
            title: 'Kursus Dari Excel',
            sessions: [{ key: 'imported-pretest', title: 'Pretest', category: 'pretest', status: 'published', materials: [], quiz: { questions: [{ text: 'Q1', points: 100 }] } }]
          }
        }
  ))
}));

jest.mock('../../src/features/quizzes/quiz-excel', () => ({
  readXlsxWorkbookMatrices: jest.fn(async (file) => (
    file.name === 'incomplete.xlsx'
      ? [[['A']]]
      : file.name === 'bad-data.xlsx'
        ? [[['ERR']], [], [], []]
        : [[['OK']], [], [], []]
  ))
}));

const CreateCoursePage = require('../../src/features/courses/CreateCoursePage').default;

function renderCreateCourse() {
  const user = {
    npk: '100001',
    role: 'admin',
    permissions: ['courses.create', 'courses.manage_cover', 'courses.assign_trainer', 'courses.manage_sessions']
  };
  function Layout() {
    return <Outlet context={user} />;
  }
  return render(
    <MemoryRouter initialEntries={['/courses/new']}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/courses/new" element={<CreateCoursePage />} />
          <Route path="/courses" element={<div>Courses List</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('CreateCoursePage cover selection and Excel workbook import', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockApi.mockImplementation(async (url) => {
      if (url.includes('next-code')) return { code: 'DX-NEW-01' };
      if (url.includes('reviewers')) return { reviewers: [{ employee_npk: '200001', fullname: 'Rev', email: 'rev@denso.co.id' }] };
      if (url.includes('org-units')) return { departments: [{ department_id: 1, name: 'IT', is_active: true }] };
      if (url.includes('trainers')) return { trainers: [{ employee_npk: '300001', fullname: 'Teacher', status: 'active' }] };
      return {};
    });
    URL.createObjectURL = jest.fn(() => 'blob:cover-preview');
    URL.revokeObjectURL = jest.fn();
  });

  // validates cover image format/size and edge cases.
  test('validates cover image format/size and edge cases', async () => {
    renderCreateCourse();
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/material-workflow/trainers'));

    const coverInput = document.querySelector('input[type="file"][accept*="image/"]');
    expect(coverInput).toBeTruthy();

    // Unsupported MIME type -> alert.error
    fireEvent.change(coverInput, { target: { files: [new File(['x'], 'doc.txt', { type: 'text/plain' })] } });
    expect(mockAlert.error).toHaveBeenCalledWith('Format Tidak Didukung', expect.any(String));

    // > 5MB -> alert.error
    const bigFile = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(bigFile, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(coverInput, { target: { files: [bigFile] } });
    expect(mockAlert.error).toHaveBeenCalledWith('Ukuran Terlalu Besar', expect.any(String));

    // Valid PNG -> compresses to WebP and shows preview + clear button
    const okFile = new File(['png'], 'cover.png', { type: 'image/png' });
    await act(async () => {
      fireEvent.change(coverInput, { target: { files: [okFile] } });
    });
    expect(await screen.findByAltText(/Sampul|Pratinjau/i)).toBeTruthy();
  });

  // handles non-xlsx, <4 sheet errors, and edge cases.
  test('handles non-xlsx, <4 sheet errors, and edge cases', async () => {
    renderCreateCourse();
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/material-workflow/trainers'));

    const xlsxInput = document.querySelector('input[type="file"][accept*=".xlsx"]');
    expect(xlsxInput).toBeTruthy();

    // Download template button works cleanly
    fireEvent.click(screen.getByRole('button', { name: /Unduh Template Excel/i }));

    // 1. Wrong extension
    await act(async () => {
      fireEvent.change(xlsxInput, { target: { files: [{ name: 'course.csv' }] } });
    });
    expect(screen.getByText(/Gunakan file template Excel \.xlsx/i)).toBeTruthy();

    // 2. Workbook with < 4 sheets
    await act(async () => {
      fireEvent.change(xlsxInput, { target: { files: [{ name: 'incomplete.xlsx' }] } });
    });
    expect(screen.getByText(/Workbook tidak lengkap/i)).toBeTruthy();

    // 3. Workbook validation errors
    await act(async () => {
      fireEvent.change(xlsxInput, { target: { files: [{ name: 'bad-data.xlsx' }] } });
    });
    expect(screen.getByText(/Judul course wajib diisi/i)).toBeTruthy();

    // 4. Valid workbook -> shows summary & apply button ("Load to Form")
    await act(async () => {
      fireEvent.change(xlsxInput, { target: { files: [{ name: 'valid.xlsx' }] } });
    });
    const applyBtn = await screen.findByRole('button', { name: /Muat ke Form/i });
    fireEvent.click(applyBtn);
    await waitFor(() => expect(screen.queryByRole('button', { name: /Muat ke Form/i })).toBeNull());
  });
});
