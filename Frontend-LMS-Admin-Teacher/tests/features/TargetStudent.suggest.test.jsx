import React from 'react';
import PropTypes from 'prop-types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

const TargetStudentSelector = require('../../src/features/courses/components/TargetStudentSelector').default;

function Harness({ initialScope = 'specific', initialNpks = [], initialBulkText = '' }) {
  const [scope, setScope] = React.useState(initialScope);
  const [selectedNpks, setSelectedNpks] = React.useState(initialNpks);
  const [bulkText, setBulkText] = React.useState(initialBulkText);
  return (
    <div>
      <div data-testid="selected-npks">{selectedNpks.join(',')}</div>
      <TargetStudentSelector
        scope={scope}
        onScopeChange={setScope}
        selectedNpks={selectedNpks}
        onSelectedNpksChange={setSelectedNpks}
        bulkText={bulkText}
        onBulkTextChange={setBulkText}
      />
    </div>
  );
}

Harness.propTypes = {
  initialScope: PropTypes.string,
  initialNpks: PropTypes.array,
  initialBulkText: PropTypes.string,
};

describe('TargetStudentSelector suggestions, cleanup, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.mockResolvedValue({
      students: [
        { npk: '400001', fullname: 'Dina Rahmawati', department: 'IT' },
        { npk: '400002', fullname: 'Budi Santoso', department: 'HRD' },
        { npk: '400003', fullname: 'Citra Dewi', department: 'QA' },
      ],
    });
  });

  // Verifies shows line suggestions, picks student, and edge cases.
  test('shows line suggestions, picks student, and edge cases', async () => {
    render(<Harness initialScope="specific" />);
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/enrollments/options?studentSearch='));

    const textarea = screen.getByPlaceholderText(/Contoh, satu data per baris/i);
    // Partial NPK '40' does not auto-resolve yet, so line suggestions appear for matching students
    fireEvent.change(textarea, { target: { value: '40', selectionStart: 2 } });
    fireEvent.click(textarea);

    const suggestionBtn = await screen.findByRole('button', { name: /Budi Santoso \(400002\)/i });
    fireEvent.click(suggestionBtn);
    await waitFor(() => expect(screen.getByTestId('selected-npks').textContent).toBe('400002'));

    // Enter valid + invalid + duplicate entries -> "Rapikan Baris Valid" strips invalid/dupes
    fireEvent.change(textarea, {
      target: { value: '400001; 400002\n400001\nUNKNOWN_NPK', selectionStart: 0 },
    });
    const cleanBtn = await screen.findByRole('button', { name: /Rapikan Baris Valid/i }, { timeout: 1500 });
    fireEvent.click(cleanBtn);

    await waitFor(() => expect(screen.getByTestId('selected-npks').textContent).toBe('400001,400002'));

    // Remove individual student chip then Reset remaining
    const removeDinaBtn = screen.getByRole('button', { name: /Hapus Dina Rahmawati/i });
    fireEvent.click(removeDinaBtn);
    expect(screen.getByTestId('selected-npks').textContent).toBe('400002');

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(screen.getByTestId('selected-npks').textContent).toBe('');
  });

  // Verifies displays lookup error when remote student search fails.
  test('displays lookup error when remote student search fails', async () => {
    render(<Harness initialScope="all" />);
    fireEvent.click(screen.getByRole('button', { name: /Specific \(Student Tertentu\)/i }));
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/enrollments/options?studentSearch='));

    const textarea = screen.getByPlaceholderText(/Contoh, satu data per baris/i);
    mockApi.mockRejectedValueOnce(new Error('Koneksi pencarian gagal'));
    fireEvent.change(textarea, { target: { value: '999999' } });

    await screen.findByText(/Koneksi pencarian gagal/i, {}, { timeout: 1500 });
  });
});
