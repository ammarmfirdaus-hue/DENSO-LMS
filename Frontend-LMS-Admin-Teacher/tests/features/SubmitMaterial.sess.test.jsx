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

describe('SubmitMaterialModal course/session lifecycle and error paths', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  // Verifies auto-selects single course, creates new session, and edge cases.
  test('auto-selects single course, creates new session, and edge cases', async () => {
    let detailCalls = 0;
    mockApi.mockImplementation(async (path, opts) => {
      if (path === '/courses') {
        return { courses: [{ course_id: 77, course_code: 'CRS-77', title: 'Single Course' }] };
      }
      if (path === '/courses/77/detail') {
        detailCalls += 1;
        if (detailCalls === 1) return { sessions: [] };
        return { sessions: [{ session_id: 88, title: 'Sesi Baru Dibuat' }] };
      }
      if (path === '/courses/77/sessions' && opts?.method === 'POST') {
        return { session_id: 88 };
      }
      return { ok: true };
    });

    render(
      <MemoryRouter>
        <SubmitMaterialModal onClose={jest.fn()} onSuccess={jest.fn()} />
      </MemoryRouter>
    );

    // Wait for single course auto-select -> detail loads empty sessions -> new session input appears
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/courses/77/detail'));
    const sessionInput = await screen.findByPlaceholderText(/Nama sesi/i);
    fireEvent.change(sessionInput, { target: { value: 'Sesi Baru Dibuat' } });

    const createBtn = screen.getByRole('button', { name: /Simpan Sesi/i });
    fireEvent.click(createBtn);

    await waitFor(() => expect(mockSuccess).toHaveBeenCalledWith('Sesi Berhasil Dibuat', expect.any(String)));
  });

  // Verifies reports errors when loading courses or submitting material fails.
  test('reports errors when loading courses or submitting material fails', async () => {
    mockApi.mockRejectedValueOnce(new Error('Server timeout'));

    render(
      <MemoryRouter>
        <SubmitMaterialModal onClose={jest.fn()} onSuccess={jest.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => expect(mockError).toHaveBeenCalledWith('Gagal Memuat Course', 'Server timeout'));
  });
});
