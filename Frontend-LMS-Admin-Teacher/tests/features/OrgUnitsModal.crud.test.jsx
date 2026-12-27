import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

const mockError = jest.fn();
const mockConfirm = jest.fn();
jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: (...args) => mockError(...args),
    confirm: (...args) => mockConfirm(...args),
  },
}));

import OrgUnitsModal from '../../src/features/users/OrgUnitsModal';

describe('OrgUnitsModal position, department, and error paths', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfirm.mockResolvedValue(true);
    mockApi.mockImplementation(async (path, opts) => {
      if (opts?.method === 'PATCH' || opts?.method === 'DELETE' || opts?.method === 'POST') {
        return { ok: true };
      }
      if (String(path).startsWith('/org-units')) {
        return {
          departments: [{ department_id: 1, name: 'Engineering', is_active: true }],
          positions: [{ position_id: 10, name: 'Technician', department_id: 1, department_name: 'Engineering', is_active: true }],
          plants: [{ plant_id: 100, name: 'Plant Bekasi', is_active: true }],
        };
      }
      return { ok: true };
    });
  });

  // Verifies edits, toggles, and deletes positions and handles API errors.
  test('edits, toggles, and deletes positions and handles API errors', async () => {
    const onChanged = jest.fn(async () => {});

    render(
      <MemoryRouter>
        <OrgUnitsModal isOpen onClose={jest.fn()} onChanged={onChanged} />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Engineering')).toBeTruthy());

    // Switch to positions tab
    fireEvent.click(screen.getByRole('button', { name: /Jabatan \/ Posisi/i }));
    await waitFor(() => expect(screen.getByText('Technician')).toBeTruthy());

    // Edit position & save
    fireEvent.click(screen.getByTitle('Edit'));
    const editInput = document.querySelector('div[data-no-persist="true"] input[type="text"]');
    fireEvent.change(editInput, { target: { value: 'Senior Technician' } });
    await act(async () => { fireEvent.click(screen.getByTitle('Simpan')); });
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith(
        '/org-units/positions/10',
        expect.objectContaining({ method: 'PATCH' })
      )
    );

    // Toggle status
    await act(async () => { fireEvent.click(screen.getByText('Nonaktifkan')); });
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith(
        '/org-units/positions/10',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ is_active: false }) })
      )
    );

    // Delete error triggers showAlert.error
    mockApi.mockRejectedValueOnce(new Error('Dipakai pengguna'));
    await act(async () => { fireEvent.click(screen.getByTitle('Hapus')); });
    await waitFor(() => expect(mockError).toHaveBeenCalledWith('Gagal Menghapus Jabatan', 'Dipakai pengguna'));
  });
});
