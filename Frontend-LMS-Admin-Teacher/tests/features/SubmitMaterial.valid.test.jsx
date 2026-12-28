import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
}));

const mockWarning = jest.fn();
const mockSuccess = jest.fn();
const mockError = jest.fn();
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: (...args) => mockWarning(...args),
    success: (...args) => mockSuccess(...args),
    error: (...args) => mockError(...args),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('../../src/components/TinyEditor', () => {
  const PropTypes = require('prop-types');
  function MockEditor({ value, onChange }) {
    return <textarea aria-label="Editor materi" value={value} onChange={(e) => onChange(e.target.value)} />;
  }
  MockEditor.propTypes = { value: PropTypes.string, onChange: PropTypes.func };
  return MockEditor;
});

import SubmitMaterialModal from '../../src/features/materials/SubmitMaterialModal';

describe('SubmitMaterialModal validation and submission', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockApi.mockImplementation(async (path, opts) => {
      if (path === '/courses') {
        return { courses: [{ course_id: 10, course_code: 'CRS-10', title: 'Course Safety' }] };
      }
      if (path === '/courses/10/detail') {
        return { sessions: [{ session_id: 5, title: 'Sesi Awal' }] };
      }
      if (path === '/courses/10/sessions' && opts?.method === 'POST') {
        return { session_id: 9 };
      }
      return { ok: true };
    });
  });

  // validates fields and submits text, video URL, and PDF document.
  test('validates fields and submits text, video URL, and PDF document', async () => {
    const onClose = jest.fn();
    const onSuccess = jest.fn();

    render(
      <MemoryRouter>
        <SubmitMaterialModal
          initialCourseId={10}
          initialSessionId={5}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/courses/10/detail'));

    const titleInput = screen.getByLabelText(/Judul Materi Pembelajaran/i);
    fireEvent.change(titleInput, { target: { value: 'Materi Uji Baru' } });

    // Empty text content triggers warning
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    expect(mockWarning).toHaveBeenCalledWith('Isi Materi Diperlukan', expect.any(String));

    // Switch to Video mode -> invalid empty URL -> normalized URL submit with "Save & Add Another"
    fireEvent.click(screen.getByRole('button', { name: /Video/i }));
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }));
    await waitFor(() => expect(mockWarning).toHaveBeenCalledWith('URL Video Diperlukan', expect.any(String)));
    await waitFor(() => expect(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }).disabled).toBe(false));

    const urlInput = document.querySelector('input[type="url"], input[placeholder*="youtube" i], input[placeholder*="https" i]');
    if (urlInput) {
      fireEvent.change(urlInput, { target: { value: 'youtube.com/watch?v=dQw4w9WgXcQ' } });
      fireEvent.click(screen.getByRole('button', { name: /Simpan & Tambah Lagi/i }));
      await waitFor(() => expect(mockSuccess).toHaveBeenCalled());
    }

    // Switch to Document mode -> empty file warning -> PDF file resolves type='pdf'
    fireEvent.click(screen.getByText('Dokumen').closest('button'));
    fireEvent.change(screen.getByLabelText(/Judul Materi Pembelajaran/i), { target: { value: 'Panduan Safety PDF' } });
    await waitFor(() => expect(screen.getByRole('button', { name: /Simpan & Selesai/i }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    await waitFor(() => expect(mockWarning).toHaveBeenCalledWith('File Dokumen Diperlukan', expect.any(String)));
    await waitFor(() => expect(screen.getByRole('button', { name: /Simpan & Selesai/i }).disabled).toBe(false));

    const fileInput = document.querySelector('input[type="file"]');
    const pdfFile = new File(['%PDF-1.4'], 'panduan.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Selesai/i }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  // handles session fetch error cleanly.
  test('handles session fetch error cleanly', async () => {
    mockApi.mockImplementation(async (path) => {
      if (path === '/courses') return { courses: [{ course_id: 10, course_code: 'CRS-10', title: 'Course Safety' }] };
      throw new Error('Session network error');
    });

    render(
      <MemoryRouter>
        <SubmitMaterialModal initialCourseId={10} onClose={jest.fn()} onSuccess={jest.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => expect(mockError).toHaveBeenCalledWith('Gagal Memuat Sesi', 'Session network error'));
  });
});
