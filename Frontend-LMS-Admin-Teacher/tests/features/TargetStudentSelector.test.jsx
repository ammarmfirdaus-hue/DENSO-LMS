import React from 'react';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const mockState = {
  apiImpl: async (url) => {
    const u = String(url);
    if (u.includes('/enrollments/options')) {
      return {
        students: [
          { student_id: 1, npk: '400001', fullname: 'Dina Rahmawati', department: 'Produksi' },
          { student_id: 2, npk: '400002', fullname: 'Budi Santoso', department: 'QA' }
        ]
      };
    }
    if (u.startsWith('/courses')) {
      return {
        courses: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }],
        sessions: [{ session_id: 2, title: 'Modul 1', session_category: 'modul', status: 'active' }]
      };
    }
    return { ok: true, id: 101, session_id: 2 };
  }
};

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    __esModule: true,
    ...actual,
    api: (...args) => mockState.apiImpl(...args),
    fetchApi: jest.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }))
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), confirm: jest.fn(async () => true) }
}));

jest.mock('../../src/components/TinyEditor', () => ({
  __esModule: true,
  default: ({ value, onChange }) => (
    <textarea aria-label="Editor Konten" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  )
}));

const TargetStudentSelector = require('../../src/features/courses/TargetStudentSelector.jsx').default;
const PostTestEditor = require('../../src/features/quizzes/PostTestEditor.jsx').default;
const SubmitMaterialModal = require('../../src/features/materials/SubmitMaterialModal.jsx').default;
const EditMaterialModal = require('../../src/features/materials/EditMaterialModal.jsx').default;

describe('TargetStudentSelector, PostTestEditor, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });
  afterEach(() => cleanup());

  // Verifies exercises TargetStudentSelector bulk NPK/name parsing, invalid.
  it('exercises TargetStudentSelector bulk NPK/name parsing, invalid', async () => {
    const onScopeChange = jest.fn();
    const onSelectedNpksChange = jest.fn();
    const { rerender } = render(
      <TargetStudentSelector
        scope="all"
        onScopeChange={onScopeChange}
        selectedNpks={[]}
        onSelectedNpksChange={onSelectedNpksChange}
        storageKey="dls_test_targets"
      />
    );

    const specBtn = screen.getByRole('button', { name: /Specific|Student Tertentu/i });
    fireEvent.click(specBtn);
    expect(onScopeChange).toHaveBeenCalledWith('specific');

    rerender(
      <TargetStudentSelector
        scope="specific"
        onScopeChange={onScopeChange}
        selectedNpks={['400001']}
        onSelectedNpksChange={onSelectedNpksChange}
        storageKey="dls_test_targets"
      />
    );

    await waitFor(() => { expect(screen.getByRole('textbox')).toBeTruthy(); });
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: '400001\nBudi Santoso, 400001\nUNKNOWN-999' } });
    fireEvent.keyUp(textarea);
    fireEvent.click(textarea);

    await waitFor(() => {
      expect(screen.getAllByText(/400001/i).length).toBeGreaterThan(0);
    });
    const clearBtn = screen.queryByRole('button', { name: /Bersihkan|Reset|Hapus Semua/i });
    if (clearBtn) fireEvent.click(clearBtn);
  });

  // Verifies exercises PostTestEditor PG options and edge cases.
  it('exercises PostTestEditor PG options and edge cases', () => {
    let val = {
      title: 'Quiz LOTO',
      description: 'Deskripsi quiz',
      passingScore: 70,
      status: 'draft',
      questions: [
        { questionType: 'pg', text: 'Pertanyaan 1', options: ['Opsi A', 'Opsi B'], correctOption: 0, points: 60 },
        { questionType: 'essay', text: 'Pertanyaan 2', options: [], correctOption: 0, points: 30 }
      ]
    };
    const onChange = jest.fn((next) => { val = next; });
    const { rerender } = render(<PostTestEditor value={val} onChange={onChange} />);

    fireEvent.change(screen.getByPlaceholderText(/Contoh: Post Test Evaluasi/i), { target: { value: 'Quiz K3 Updated' } });
    rerender(<PostTestEditor value={val} onChange={onChange} />);

    const addOptionBtn = screen.queryByRole('button', { name: /\+ Opsi|Tambah Opsi/i });
    if (addOptionBtn) fireEvent.click(addOptionBtn);
    const equalizeBtn = screen.getByRole('button', { name: /Bagi Rata 100/i });
    fireEvent.click(equalizeBtn);
    expect(val.questions[0].points + val.questions[1].points).toBe(100);
  });

  // renders SubmitMaterialModal and EditMaterialModal across material.
  it('renders SubmitMaterialModal and EditMaterialModal across material', async () => {
    const onClose = jest.fn();
    const onSuccess = jest.fn();
    const courses = [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }];

    render(
      <SubmitMaterialModal
        initialCourseId={1}
        initialSessionId={2}
        initialCourseTitle="Safety LOTO"
        initialSessionTitle="Modul 1"
        directCourseMode
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    await waitFor(() => {
      const inputs = screen.getAllByRole('textbox');
      expect(inputs.length).toBeGreaterThan(0);
    });
    const titleInputs = screen.getAllByRole('textbox');
    fireEvent.change(titleInputs[0], { target: { value: 'Video Panduan LOTO' } });
    cleanup();

    render(
      <EditMaterialModal
        submission={{
          submission_id: 50,
          course_id: 1,
          session_id: 2,
          title: 'Slide LOTO Lama',
          material_type: 'text',
          content: '<p>Isi artikel lama</p>',
          status: 'draft'
        }}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
    expect(screen.getAllByText(/Edit Materi|Simpan/i).length).toBeGreaterThan(0);
  });
});
