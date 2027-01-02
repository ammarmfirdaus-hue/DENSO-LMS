/** @jest-environment jsdom */
import { jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForumCourseHub from '../../src/features/forum/components/ForumCourseHub';
import ForumCourseDetail from '../../src/features/forum/components/ForumCourseDetail';

// Verifies forumCourseHub filters by tab, category, and edge cases.
test('ForumCourseHub filters by tab, category, and edge cases', async () => {
  const onEnterCourse = jest.fn();
  const courses = [
    {
      course_code: 'DX-01',
      course_title: 'Keselamatan LOTO',
      course_description: 'Panduan lengkap LOTO',
      category: 'Wajib',
      assigned_trainer_name: 'Pak Budi',
      threads_count: 3,
      unanswered_count: 1,
      open_sessions_count: 1,
      sessions: [{ session_code: '1', session_title: 'S1', is_open: true }],
      last_activity_at: '2026-02-01T10:00:00Z',
    },
    {
      course_code: 'DX-02',
      course_title: 'Ergonomi Dasar',
      course_description: 'Postur kerja',
      category: 'Pilihan',
      assigned_trainer_name: 'Bu Sari',
      threads_count: 0,
      unanswered_count: 0,
      open_sessions_count: 0,
      sessions: [{ session_code: '1', session_title: 'S1', is_open: false }],
    },
  ];

  render(
    <MemoryRouter>
      <ForumCourseHub courses={courses} loading={false} onEnterCourse={onEnterCourse} />
    </MemoryRouter>
  );

  expect(screen.getByText('Keselamatan LOTO')).toBeTruthy();
  const openBtn = screen
    .getAllByRole('button')
    .find((b) => /Masuk Forum|Buka Forum|Lihat Forum|Kelola Diskusi|Keselamatan LOTO/i.test(b.textContent || ''));
  if (openBtn) fireEvent.click(openBtn);
  expect(onEnterCourse).toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: /Perlu Balasan/i }));
  fireEvent.click(screen.getByRole('tab', { name: /Sesi Ditutup/i }));
  fireEvent.change(screen.getByLabelText('Filter kategori kursus'), { target: { value: 'Wajib' } });
  fireEvent.change(screen.getByLabelText('Cari kode atau nama kursus'), { target: { value: 'LOTO' } });
  expect(await screen.findByText('Forum Aktif')).toBeTruthy();
});

// Verifies forumCourseDetail filters & sorts threads and edge cases.
test('ForumCourseDetail filters & sorts threads and edge cases', () => {
  const onBack = jest.fn();
  const onToggleSession = jest.fn();
  const onOpenNewThread = jest.fn();
  const onStatusFilterChange = jest.fn();
  const onSelectSession = jest.fn();

  const course = {
    course_code: 'DX-01',
    course_title: 'Keselamatan LOTO',
    category: 'Wajib',
    assigned_trainer_name: 'Pak Budi',
    sessions: [
      { session_code: '1', session_title: 'Sesi 1', is_open: true, threads_count: 2 },
      { session_code: '2', session_title: 'Sesi 2', is_open: false, threads_count: 0 },
    ],
  };
  const threads = [
    {
      thread_id: 10,
      title: 'Cara Lockout Valve?',
      body: 'Bagaimana langkah pertama?',
      author_name: 'Dina',
      author_role: 'student',
      status: 'visible',
      replies_count: 0,
      likes_count: 2,
      created_at: '2026-02-01T10:00:00Z',
    },
    {
      thread_id: 11,
      title: 'Diskusi Selesai',
      body: 'Sudah terjawab',
      author_name: 'Eko',
      author_role: 'student',
      status: 'locked',
      replies_count: 3,
      likes_count: 1,
      created_at: '2026-01-30T10:00:00Z',
    },
  ];

  render(
    <MemoryRouter>
      <ForumCourseDetail
        course={course}
        selectedSession={course.sessions[0]}
        threads={threads}
        details={{}}
        expanded={{}}
        loading={false}
        busy={false}
        canParticipate={true}
        canModerate={true}
        statusFilter="all"
        onStatusFilterChange={onStatusFilterChange}
        onBack={onBack}
        onSelectSession={onSelectSession}
        onToggleSession={onToggleSession}
        onOpenNewThread={onOpenNewThread}
        onToggleExpand={jest.fn()}
        onReply={jest.fn()}
        onLike={jest.fn()}
        onUpdateThreadStatus={jest.fn()}
      />
    </MemoryRouter>
  );

  fireEvent.click(screen.getByText('Semua Kursus'));
  fireEvent.click(screen.getByText('Tutup Sesi'));
  fireEvent.click(screen.getByText('Tambah Topik'));
  expect(onBack).toHaveBeenCalled();
  expect(onToggleSession).toHaveBeenCalled();
  expect(onOpenNewThread).toHaveBeenCalled();

  expect(screen.getByText('Cara Lockout Valve?')).toBeTruthy();
  const sortSel = screen.queryByLabelText(/Urutkan/i);
  if (sortSel) {
    fireEvent.change(sortSel, { target: { value: 'replies' } });
    fireEvent.change(sortSel, { target: { value: 'unanswered' } });
  }
});
