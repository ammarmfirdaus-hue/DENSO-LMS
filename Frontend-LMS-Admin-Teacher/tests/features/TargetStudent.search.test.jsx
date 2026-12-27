import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import TargetStudentSelector from '../../src/features/courses/TargetStudentSelector';
import { parseTargetStudentEntries, resolveTargetStudentMatches } from '../../src/features/courses/targetStudentHelpers';

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
}));

describe('TargetStudentSelector and targetStudentHelpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  // Verifies resolves exact, partial, duplicate, and invalid student entries.
  test('resolves exact, partial, duplicate, and invalid student entries', () => {
    const students = [
      { npk: '400001', fullname: 'Dina Rahmawati' },
      { npk: '400002', fullname: 'Bima Prasetyo' },
    ];
    const lookup = {
      byNpk: new Map(students.map((s) => [s.npk, s])),
      byName: new Map(students.map((s) => [s.fullname.toLowerCase(), s])),
    };

    expect(parseTargetStudentEntries('400001, Bima\nUNKNOWN;400001')).toHaveLength(4);
    const res = resolveTargetStudentMatches('400001, Bima\nUNKNOWN;400001', students, lookup);
    expect(res.validNpks).toEqual(['400001', '400002']);
    expect(res.invalidEntries).toHaveLength(1);
    expect(res.duplicateEntries).toHaveLength(1);
  });

  // Verifies performs debounced multi-term remote search and toggles chip.
  test('performs debounced multi-term remote search and toggles chip', async () => {
    jest.useFakeTimers();
    mockApi.mockImplementation(async (path) => {
      if (path === '/enrollments/options') {
        return { students: [{ npk: '400001', fullname: 'Dina Rahmawati' }] };
      }
      if (String(path).includes('studentSearch=')) {
        return {
          students: [
            { npk: '400001', fullname: 'Dina Rahmawati' },
            { npk: '400009', fullname: 'Lina Marlina' },
          ],
        };
      }
      return { students: [] };
    });

    const onSelectedNpksChange = jest.fn();
    render(
      <TargetStudentSelector
        scope="specific"
        onScopeChange={jest.fn()}
        selectedNpks={[]}
        onSelectedNpksChange={onSelectedNpksChange}
        bulkText="400009"
        onBulkTextChange={jest.fn()}
      />
    );

    await act(async () => {
      jest.advanceTimersByTime(350);
    });
    jest.useRealTimers();

    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith(expect.stringContaining('studentSearch=400009'))
    );
    await waitFor(() => expect(screen.getByText('Lina Marlina')).toBeTruthy());

    const removeBtn = screen.getByLabelText('Hapus Lina Marlina');
    fireEvent.click(removeBtn);
    expect(onSelectedNpksChange).toHaveBeenCalled();
  });
});

