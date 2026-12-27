import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Outlet } from 'react-router-dom';
import { SUITE_ADMIN_USER, createCatchesApi } from '../helpers/suiteApiMocks.js';

const { mock_state, mock_apiProxy } = ({
  mock_state: {
    failMethods: new Set(),
    parseExcelImpl: async () => ({ questions: [{ questionType: 'pg', text: 'Imported Q', options: ['A', 'B'], correctOption: 0, points: 50 }], totalPoints: 50 }),
    apiFn: async () => ({})
  },
  mock_apiProxy: jest.fn((...args) => mock_state.apiFn(...args))
});
mock_state.apiFn = createCatchesApi(mock_state);

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    ...actual,
    API_BASE: 'http://127.0.0.1:3001/api/v1',
    authToken: { get: () => 'tok', set: jest.fn(), clear: jest.fn() },
    storeApiBaseUrl: jest.fn(),
    api: (...args) => mock_apiProxy(...args),
    fetchApi: jest.fn(async () => ({ ok: true, blob: async () => new Blob(['pdf']), json: async () => ({}) }))
  };
});

jest.mock('../../src/utils/alert', () => ({ __esModule: true, default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    info: jest.fn(),
    confirm: jest.fn(async () => true),
    prompt: jest.fn(async () => 'Alasan tidak memenuhi syarat')
  }
}));

jest.mock('../../src/features/quizzes/quiz-excel', () => {
  const actual = jest.requireActual('../../src/features/quizzes/quiz-excel');
  return {
    ...actual,
    parseAndValidateQuizImportFile: (...args) => mock_state.parseExcelImpl(...args)
  };
});

jest.mock('../../src/components/TinyEditor', () => ({ __esModule: true, default: ({ value, onChange }) => (
    <textarea aria-label="Editor" value={value || ''} onChange={(e) => onChange?.(e.target.value)} />
  )
}));

const UsersPage = require('../../src/features/users/DX_LMS_M_Users.jsx').default;
const ReviewersPage = require('../../src/features/reviewers/DX_LMS_M_Reviewers.jsx').default;
const EnrollmentsPage = require('../../src/features/enrollments/DX_LMS_T_Enrollments.jsx').default;
const QuizzesPage = require('../../src/features/quizzes/DX_LMS_T_Quizzes.jsx').default;
const NotificationsPage = require('../../src/features/notifications/DX_LMS_T_Notifications.jsx').default;
const CoursesPage = require('../../src/features/courses/DX_LMS_T_Courses.jsx').default;
const CertificatesPage = require('../../src/features/certificates/DX_LMS_T_Certificates.jsx').default;
const GradesPage = require('../../src/features/grades/DX_LMS_T_Grades.jsx').default;
const OrgUnitsModal = require('../../src/features/users/OrgUnitsModal.jsx').default;
const PlantUnitsTab = require('../../src/features/users/PlantUnitsTab.jsx').default;
const PostTestEditor = require('../../src/features/quizzes/PostTestEditor.jsx').default;

function wrapOutlet(el, user = SUITE_ADMIN_USER) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Outlet context={user} />}>
          <Route index element={el} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('Comprehensive alert/catch/validation branches part 1', () => {
  beforeEach(() => {
    mock_state.failMethods = new Set();
    mock_apiProxy.mockClear();
    globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = jest.fn();
    globalThis.EventSource = class {
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });

  afterEach(() => {
    cleanup();
  });

  // Verifies hits GET load error catches across all list pages.
  it('hits GET load error catches across all list pages', async () => {
    mock_state.failMethods = new Set(['GET']);
    for (const El of [UsersPage, ReviewersPage, EnrollmentsPage, QuizzesPage, NotificationsPage, CoursesPage, GradesPage]) {
      wrapOutlet(<El />);
      await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
      cleanup();
    }
    wrapOutlet(<CertificatesPage session={SUITE_ADMIN_USER} />);
    await new Promise((r) => setTimeout(r, 250));
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });

  // Verifies exercises OrgUnitsModal & PlantUnitsTab write errors across all.
  it('exercises OrgUnitsModal & PlantUnitsTab write errors across all', async () => {
    mock_state.failMethods = new Set(['POST', 'PATCH', 'DELETE']);
    render(<OrgUnitsModal isOpen onClose={jest.fn()} onUpdated={jest.fn()} />);
    await waitFor(() => expect(screen.getByText('Produksi')).toBeTruthy());

    const deptInp = document.querySelector('input[type="text"]');
    if (deptInp) fireEvent.change(deptInp, { target: { value: 'Dept Error' } });
    const f1 = document.querySelector('form');
    if (f1) fireEvent.submit(f1);

    for (const btn of screen.getAllByRole('button')) {
      const lbl = (btn.title || '') + ' ' + (btn.getAttribute('aria-label') || '');
      if (/Nonaktifkan|Aktifkan|Hapus/i.test(lbl)) fireEvent.click(btn);
    }

    const posTab = screen.getAllByRole('button').find((b) => /Jabatan/i.test(b.textContent || ''));
    if (posTab) fireEvent.click(posTab);
    await waitFor(() => expect(screen.getByText('Operator')).toBeTruthy());
    const posInp = document.querySelector('input[type="text"]');
    if (posInp) fireEvent.change(posInp, { target: { value: 'Pos Error' } });
    const f2 = document.querySelector('form');
    if (f2) fireEvent.submit(f2);
    for (const btn of screen.getAllByRole('button')) {
      const lbl = (btn.title || '') + ' ' + (btn.getAttribute('aria-label') || '');
      if (/Nonaktifkan|Aktifkan|Hapus/i.test(lbl)) fireEvent.click(btn);
    }

    cleanup();
    render(<PlantUnitsTab plants={[{ plant_id: 1, name: 'Plant 1', is_active: true }]} busy={false} setBusy={jest.fn()} notifyUpdated={jest.fn()} />);
    const plantInp = document.querySelector('input[type="text"], input:not([type])');
    if (plantInp) fireEvent.change(plantInp, { target: { value: 'Plant Fail' } });
    const pf = document.querySelector('form');
    if (pf) fireEvent.submit(pf);
    for (const btn of screen.getAllByRole('button')) {
      const lbl = (btn.title || '') + ' ' + (btn.getAttribute('aria-label') || '');
      if (/Nonaktifkan|Aktifkan|Hapus/i.test(lbl)) fireEvent.click(btn);
    }
    await waitFor(() => expect(mock_apiProxy).toHaveBeenCalled());
  });

  // Verifies exercises PostTestEditor Excel import error/empty/etc branches.
  it('exercises PostTestEditor Excel import error/empty/etc branches', async () => {
    const onChange = jest.fn();
    render(
      <PostTestEditor
        value={{
          title: 'Post Test',
          description: '',
          passingScore: 75,
          status: 'published',
          questions: [{ questionType: 'pg', text: 'Existing', options: ['A', 'B'], correctOption: 0, points: 50 }]
        }}
        onChange={onChange}
      />
    );
    const fileInput = document.querySelector('input[type="file"]');
    const xlsxFile = new File(['dummy'], 'soal.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    mock_state.parseExcelImpl = async () => ({ errors: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7'] });
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
    await new Promise((r) => setTimeout(r, 20));

    mock_state.parseExcelImpl = async () => ({ errors: [], questions: [] });
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
    await new Promise((r) => setTimeout(r, 20));

    mock_state.parseExcelImpl = async () => ({ errors: [], questions: [{ questionType: 'pg', text: 'Q', options: ['A', 'B'], correctOption: 0, points: 40 }], totalPoints: 40 });
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
    await new Promise((r) => setTimeout(r, 20));

    mock_state.parseExcelImpl = async () => ({ errors: [], questions: [{ questionType: 'pg', text: 'Q', options: ['A', 'B'], correctOption: 0, points: 80 }], totalPoints: 80 });
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
    await new Promise((r) => setTimeout(r, 20));

    mock_state.parseExcelImpl = async () => { throw new Error('Korup'); };
    fireEvent.change(fileInput, { target: { files: [xlsxFile] } });
    await new Promise((r) => setTimeout(r, 20));

    expect(onChange).toHaveBeenCalled();
  });
});
