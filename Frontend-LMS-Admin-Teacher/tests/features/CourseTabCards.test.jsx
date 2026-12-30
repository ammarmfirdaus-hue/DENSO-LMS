/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('../../src/utils/alert', () => {
  const fn = jest.fn(async () => true);
  fn.warning = jest.fn(async () => {});
  fn.error = jest.fn(async () => {});
  fn.success = jest.fn(async () => {});
  fn.confirm = jest.fn(async () => true);
  return { __esModule: true, default: fn };
});

const mockApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mockApi(...args),
  authToken: { get: () => 'tok' },
}));

const mockRefreshOrg = jest.fn(async () => {});
jest.mock('../../src/utils/org-units', () => ({
  useOrgUnits: () => ({
    departments: [{ department_id: 1, name: 'QA', is_active: true }],
    positions: [{ position_id: 10, department_id: 1, department_name: 'QA', name: 'Inspector', is_active: true }],
    plants: [{ plant_id: 5, name: 'Fajar', is_active: true }],
    loading: false,
    refresh: mockRefreshOrg,
  }),
}));

jest.mock('../../src/utils/i18n/domTranslator', () => ({
  applyDomTreeLocale: jest.fn(),
  syncDocumentTitle: jest.fn(),
}));

import { EnrollmentTabCard, PostTestTabCard } from '../../src/features/courses/components/course-detail/CourseTabCards';
import CourseModals from '../../src/features/courses/components/course-detail/CourseModals';
import OrgUnitsModal from '../../src/features/users/components/OrgUnitsModal';
import SearchInput from '../../src/components/SearchInput';
import SearchableSelect from '../../src/components/SearchableSelect';
import { I18nProvider, useLang } from '../../src/context/i18n';

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

// Verifies courseTabCards & CourseModals cover enrollment/posttest tabs.
test('CourseTabCards & CourseModals cover enrollment/posttest tabs', () => {
  const setEnrollmentScope = jest.fn();
  const saveEnrollmentTarget = jest.fn();
  const savePostTest = jest.fn();
  const addSession = jest.fn((e) => e.preventDefault());
  const setNewSessionCategory = jest.fn();
  const setNewSessionStatus = jest.fn();

  render(
    <>
      <EnrollmentTabCard
        storageKey="s-key"
        enrollmentScope="all"
        setEnrollmentScope={setEnrollmentScope}
        targetStudentNpks={[]}
        setTargetStudentNpks={jest.fn()}
        isCourseEditLocked={false}
        busy={false}
        saveEnrollmentTarget={saveEnrollmentTarget}
      />
      <PostTestTabCard
        hasExistingQuiz={false}
        postTest={{ title: 'Post Test', passingScore: 75, status: 'published', questions: [] }}
        setPostTest={jest.fn()}
        isCourseEditLocked={false}
        busy={false}
        savePostTest={savePostTest}
      />
      <CourseModals
        id={1}
        detail={{ course: { course_id: 1 } }}
        busy={false}
        showAddSessionModal={true}
        setShowAddSessionModal={jest.fn()}
        addSession={addSession}
        hasPretestSession={true}
        hasPosttestSession={false}
        newSessionCategory="modul"
        setNewSessionCategory={setNewSessionCategory}
        newSessionStatus="active"
        setNewSessionStatus={setNewSessionStatus}
        moduleQuizModalSession={null}
        setModuleQuizModalSession={jest.fn()}
        moduleQuizDraft={{}}
        setModuleQuizDraft={jest.fn()}
        saveModuleQuiz={jest.fn()}
        submitModalSession={null}
        setSubmitModalSession={jest.fn()}
        editingSubmission={null}
        setEditingSubmission={jest.fn()}
        selectedDetailMaterial={null}
        setSelectedDetailMaterial={jest.fn()}
        deleteFinalMaterial={jest.fn()}
        canDeleteAny={true}
        rejectingSubmission={null}
        setRejectingSubmission={jest.fn()}
        rejectComment=""
        setRejectComment={jest.fn()}
        handleAdminReject={jest.fn()}
        setNotice={jest.fn()}
        load={jest.fn()}
      />
    </>
  );

  expect(screen.getByText('Target Enrollment Student')).toBeTruthy();
  fireEvent.click(screen.getByText('Simpan Post Test'));
  expect(savePostTest).toHaveBeenCalled();

  fireEvent.click(screen.getByText('Posttest'));
  fireEvent.click(screen.getByText('Sesi disembunyikan dari Reviewer & Student sampai diaktifkan.'));
  expect(setNewSessionCategory).toHaveBeenCalledWith('posttest');
  expect(setNewSessionStatus).toHaveBeenCalledWith('draft');

  fireEvent.submit(document.getElementById('new-session-title').closest('form'));
  expect(addSession).toHaveBeenCalled();
});

// Verifies orgUnitsModal adds, toggles, and edge cases.
test('OrgUnitsModal adds, toggles, and edge cases', async () => {
  mockApi.mockResolvedValue({ ok: true });
  const onChanged = jest.fn();

  render(<OrgUnitsModal isOpen={true} onClose={jest.fn()} onChanged={onChanged} />);
  await waitFor(() => expect(mockRefreshOrg).toHaveBeenCalled());

  const deptInput = document.querySelector('form input[type="text"]');
  if (deptInput) {
    fireEvent.change(deptInput, { target: { value: 'Engineering' } });
    fireEvent.submit(deptInput.closest('form'));
    await waitFor(() =>
      expect(mockApi).toHaveBeenCalledWith('/org-units/departments', expect.objectContaining({ method: 'POST' }))
    );
  }

  // Toggle status & delete on existing department QA
  const qaBtns = Array.from(document.querySelectorAll('button[title]'));
  for (const b of qaBtns) {
    if (/Hapus/i.test(b.getAttribute('title') || '')) {
      fireEvent.click(b);
      break;
    }
  }
  const tabButtons = screen.getAllByRole('button');
  const jabatanTab = tabButtons.find((b) => /Jabatan|Posisi/i.test(b.textContent || ''));
  const plantTab = tabButtons.find((b) => /Plant/i.test(b.textContent || ''));
  if (jabatanTab) fireEvent.click(jabatanTab);
  if (plantTab) fireEvent.click(plantTab);
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

// Verifies searchInput, SearchableSelect, and edge cases.
test('SearchInput, SearchableSelect, and edge cases', async () => {
  function LangHarness() {
    const { locale, setLocale, t } = useLang();
    return (
      <div>
        <span data-testid="loc">
          {locale}:{t('Beranda')}
        </span>
        <button type="button" onClick={() => setLocale(locale === 'id' ? 'en' : 'id')}>
          ToggleLang
        </button>
      </div>
    );
  }

  const onSearchChange = jest.fn();
  const onSelectChange = jest.fn();

  render(
    <I18nProvider>
      <LangHarness />
      <SearchInput value="abc" onChange={onSearchChange} placeholder="Cariitem" />
      <SearchableSelect
        value="qa"
        onChange={onSelectChange}
        options={[
          { value: 'qa', label: 'Quality' },
          { value: 'prod', label: 'Production' },
        ]}
        title="Departemen"
      />
    </I18nProvider>
  );

  // SearchInput Escape + clear button
  const sBox = screen.getByPlaceholderText('Cariitem');
  fireEvent.keyDown(sBox, { key: 'Escape' });
  fireEvent.click(screen.getByLabelText('Reset pencarian'));
  expect(onSearchChange).toHaveBeenCalled();

  // SearchableSelect open dialog + clear option
  fireEvent.click(screen.getByText('Quality'));
  fireEvent.click(screen.getByText('Kosongkan pilihan'));
  expect(onSelectChange).toHaveBeenCalledWith({ target: { name: undefined, value: '' } });

  // I18nProvider switching & storage event
  fireEvent.click(screen.getByText('ToggleLang'));
  expect(screen.getByTestId('loc').textContent).toContain('en:');
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'dls_lang', newValue: 'id' }));
  });
  expect(screen.getByTestId('loc').textContent).toContain('id:');
});
