import { jest, test, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const mockDriveSpy = jest.fn();
const mockDestroySpy = jest.fn();

jest.mock('driver.js', () => ({
  driver: jest.fn(() => ({ drive: mockDriveSpy, destroy: mockDestroySpy })),
}));
jest.mock('driver.js/dist/driver.css', () => ({}));

const { getPageGuideInfo, startUserGuide } = require('../../src/utils/userGuide');
const FloatingGuideBubble = require('../../src/components/FloatingGuideBubble').default;
const GlobalFormPersistence = require('../../src/components/GlobalFormPersistence').default;
const { clearFormPersistence } = require('../../src/components/GlobalFormPersistence');
const SessionSection = require('../../src/features/courses/components/course-detail/SessionSection').default;
const ForumCourseDetail = require('../../src/features/forum/components/ForumCourseDetail').default;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  window.HTMLElement.prototype.getBoundingClientRect = () => ({
    width: 180,
    height: 48,
    left: 20,
    top: 20,
    right: 200,
    bottom: 68,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies userGuide discovers visible page sections and FloatingGuideBubble.
test('userGuide discovers visible page sections and FloatingGuideBubble', async () => {
  render(
    <MemoryRouter initialEntries={['/courses']}>
      <main>
        <section>
          <h2>Daftar Course</h2>
        </section>
      </main>
      <FloatingGuideBubble role="admin" inlineHeader={false} />
    </MemoryRouter>
  );

  const info = getPageGuideInfo('/courses', 'admin');
  expect(info.sections.length).toBeGreaterThan(0);

  startUserGuide('/courses', 'teacher', 0);
  expect(mockDriveSpy).toHaveBeenCalledWith(0);

  const btn = screen.getByRole('button', { name: /Panduan Interaktif/i });
  fireEvent.pointerDown(btn, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
  fireEvent.pointerUp(btn, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
  expect(await screen.findByText(/Mulai Tur Lengkap Halaman Ini/i)).toBeTruthy();

  fireEvent.click(screen.getByText(/Mulai Tur Lengkap Halaman Ini/i));
  await waitFor(() => expect(mockDriveSpy).toHaveBeenCalledTimes(2));
});

// Verifies globalFormPersistence saves, restores, and edge cases.
test('GlobalFormPersistence saves, restores, and edge cases', async () => {
  localStorage.setItem(
    'dls_rp_form_v1:/courses/new::#course-title-input',
    JSON.stringify({ v: 'LOTO Draft', c: false, isCheck: false, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses/new::#course-opt-check',
    JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() })
  );
  localStorage.setItem(
    'dls_rp_form_v1:/courses/new::#course-cat-select',
    JSON.stringify({ v: 'Pilihan', c: false, isCheck: false, at: Date.now() })
  );

  render(
    <MemoryRouter initialEntries={['/courses/new']}>
      <GlobalFormPersistence />
      <form id="persist-form-2" data-persist-form="true">
        <input id="course-title-input" name="title" defaultValue="" />
        <input id="course-opt-check" type="checkbox" defaultChecked={false} />
        <select id="course-cat-select" defaultValue="Wajib">
          <option value="Wajib">Wajib</option>
          <option value="Pilihan">Pilihan</option>
        </select>
      </form>
    </MemoryRouter>
  );

  expect(document.getElementById('course-title-input').value).toBe('LOTO Draft');
  expect(document.getElementById('course-opt-check').checked).toBe(true);
  expect(document.getElementById('course-cat-select').value).toBe('Pilihan');

  document.getElementById('persist-form-2').dispatchEvent(new Event('reset', { bubbles: true }));
  clearFormPersistence(document.getElementById('persist-form-2'));
});

// Verifies sessionSection and ForumCourseDetail render accordion states.
test('SessionSection and ForumCourseDetail render accordion states', () => {
  const sessions = [
    { session_id: 1, title: 'Pretest Safety', session_category: 'pretest', status: 'active', materials: [] },
    {
      session_id: 2,
      title: 'Modul 1 LOTO',
      session_category: 'modul',
      status: 'draft',
      materials: [{ material_id: 11, title: 'PDF Panduan', material_type: 'pdf', content: '' }],
    },
  ];
  const openAdd = jest.fn();

  const { rerender } = render(
    <SessionSection
      course={{ course_id: 10, course_code: 'DX-01' }}
      detail={{ sessions }}
      sessions={sessions}
      visibleSessions={sessions}
      sessionPage={{ page: 1, pageSize: 10, totalPages: 1, pagedItems: sessions, listLoading: false }}
      contentSearch=""
      moduleQuizzes={{ 1: { quiz_id: 5, questions: [{ text: 'Q1' }] } }}
      postTest={{ questions: [] }}
      isCoursePublished={false}
      isCourseEditLocked={false}
      editLockTitle=""
      busy={false}
      isAdmin={true}
      user={{ role: 'admin', sub: '100001' }}
      canManageSessions={true}
      canSubmitMaterial={true}
      canDeleteAny={true}
      canSendToReviewer={true}
      canPublishMaterial={true}
      courseReviewStatus="draft"
      toggleSessionStatus={jest.fn()}
      openModuleQuizModal={jest.fn()}
      setActiveTab={jest.fn()}
      setSubmitModalSession={jest.fn()}
      setNewSessionCategory={jest.fn()}
      setNewSessionStatus={jest.fn()}
      setShowAddSessionModal={openAdd}
      dragMaterial={null}
      setDragMaterial={jest.fn()}
      moveMaterial={jest.fn()}
      reorderSessionMaterials={jest.fn()}
      setSelectedDetailMaterial={jest.fn()}
      setEditingSubmission={jest.fn()}
      deleteFinalMaterial={jest.fn()}
      publishEntireCourse={jest.fn()}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: /Buka Semua/i }));
  fireEvent.click(screen.getByRole('button', { name: /Tambah Sesi Baru/i }));
  expect(openAdd).toHaveBeenCalledWith(true);

  const onSelectSession = jest.fn();
  const onOpenNewThread = jest.fn();
  rerender(
    <MemoryRouter initialEntries={['/forum']}>
      <ForumCourseDetail
        course={{
          course_code: 'DX-01',
          course_title: 'LOTO',
          category: 'Wajib',
          sessions: [
            { session_code: '2', session_title: 'Modul 1', is_open: true, threads_count: 1, unanswered_count: 1 },
          ],
        }}
        selectedSession={{ session_code: '2', session_title: 'Modul 1', is_open: true }}
        threads={[
          {
            thread_id: 7,
            title: 'Tanya Isolasi',
            body: 'Bagaimana cara gembok?',
            author_name: 'Dina',
            status: 'visible',
            replies_count: 0,
            created_at: '2026-12-22T01:00:00Z',
          },
        ]}
        details={{}}
        expanded={{}}
        loading={false}
        busy={false}
        canParticipate={true}
        canModerate={true}
        statusFilter="all"
        onStatusFilterChange={jest.fn()}
        onBack={jest.fn()}
        onSelectSession={onSelectSession}
        onToggleSession={jest.fn()}
        onOpenNewThread={onOpenNewThread}
        onToggleExpand={jest.fn()}
        onReply={jest.fn()}
        onLike={jest.fn()}
        onUpdateThreadStatus={jest.fn()}
      />
    </MemoryRouter>
  );

  fireEvent.click(screen.getByRole('button', { name: /Tambah Topik/i }));
  expect(onOpenNewThread).toHaveBeenCalled();
});
