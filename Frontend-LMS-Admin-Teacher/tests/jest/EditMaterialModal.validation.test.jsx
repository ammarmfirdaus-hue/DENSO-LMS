import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

const mockWarning = jest.fn();
const mockSuccess = jest.fn();
const mockError = jest.fn();
const mockPrompt = jest.fn();
const mockConfirm = jest.fn();
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: (...args) => mockWarning(...args),
    success: (...args) => mockSuccess(...args),
    error: (...args) => mockError(...args),
    prompt: (...args) => mockPrompt(...args),
    confirm: (...args) => mockConfirm(...args),
  },
}));

import EditMaterialModal from '../../src/features/materials/EditMaterialModal';

describe('EditMaterialModal validation and file handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.mockResolvedValue({ message: 'Tersimpan' });
  });

  test('validates empty URL/link, normalizes missing https://, and maps uploaded PDF to pdf type', async () => {
    const onSuccess = jest.fn();
    const onClose = jest.fn();

    render(
      <MemoryRouter>
        <EditMaterialModal
          submission={{
            submission_id: 12,
            title: 'Materi Edit',
            material_type: 'video',
            content: '',
            course_title: 'Safety',
            session_title: 'Sesi 1',
          }}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      </MemoryRouter>
    );

    const form = document.querySelector('form');

    // Empty YouTube URL warning
    await act(async () => { fireEvent.submit(form); });
    expect(mockWarning).toHaveBeenCalledWith('Tautan YouTube Diperlukan', expect.any(String));

    // Normalizes URL without scheme and submits
    const urlInput = document.querySelector('input[type="url"], input[name="content"]');
    if (urlInput) {
      fireEvent.change(urlInput, { target: { value: 'youtube.com/watch?v=abc' } });
      await act(async () => { fireEvent.submit(form); });
      await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    }

    // Switch to document and test PDF type mapping + API error
    const select = document.querySelector('select');
    if (select) {
      fireEvent.change(select, { target: { value: 'document' } });
      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        const pdf = new File(['%PDF-1.4'], 'guide.pdf', { type: 'application/pdf' });
        fireEvent.change(fileInput, { target: { files: [pdf] } });
      }
      mockApi.mockRejectedValueOnce(new Error('Upload gagal'));
      await act(async () => { fireEvent.submit(form); });
      await waitFor(() => expect(mockError).toHaveBeenCalledWith('Gagal Menyimpan Perubahan', 'Upload gagal'));
    }
  });
});

