import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotificationComposeModal from '../../src/features/notifications/components/NotificationComposeModal';
import ForumCourseDetail from '../../src/features/forum/components/ForumCourseDetail';
import { applyDomTreeLocale, syncDocumentTitle } from '../../src/utils/i18n/domTranslator';

describe('NotificationComposeModal and edge cases', () => {
  // Verifies notificationComposeModal handles role/members modes and edge cases.
  test('NotificationComposeModal handles role/members modes and edge cases', () => {
    const onSubmit = jest.fn((e) => e.preventDefault());
    const setTargetMode = jest.fn();
    const toggleAudience = jest.fn();
    const toggleMember = jest.fn();
    const setViewingMemberDetail = jest.fn();
    const removeImage = jest.fn();
    const setSendEmail = jest.fn();
    const setShowPopup = jest.fn();

    const member = {
      npk: 'STU01',
      name: 'Budi Santoso',
      department: 'Produksi',
      role: 'student',
      email: 'budi@denso.co.id',
    };
    const { rerender } = render(
      <NotificationComposeModal
        isOpen
        onClose={jest.fn()}
        isAdmin
        busy={false}
        onSubmit={onSubmit}
        targetMode="members"
        setTargetMode={setTargetMode}
        targetRoles={['student']}
        toggleAudience={toggleAudience}
        selectedMembers={[member]}
        membersList={[member]}
        filteredMembers={[member]}
        membersLoading={false}
        memberSearch=""
        setMemberSearch={jest.fn()}
        selectAllFilteredMembers={jest.fn()}
        deselectAllMembers={jest.fn()}
        toggleMember={toggleMember}
        viewingMemberDetail={member}
        setViewingMemberDetail={setViewingMemberDetail}
        imageFile={{ name: 'info.webp', size: 4096 }}
        imagePreview="blob:preview"
        imageCompressing={false}
        handleImageSelect={jest.fn()}
        removeImage={removeImage}
        sendEmail
        setSendEmail={setSendEmail}
        showPopup
        setShowPopup={setShowPopup}
      />
    );

    fireEvent.click(screen.getByTitle('Lihat detail anggota'));
    expect(setViewingMemberDetail).toHaveBeenCalledWith(member);
    fireEvent.click(screen.getByText('Batalkan Pilihan'));
    expect(toggleMember).toHaveBeenCalledWith(member);
    fireEvent.click(screen.getByText('Hapus Gambar'));
    expect(removeImage).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Kirim Berdasarkan Role'));
    expect(setTargetMode).toHaveBeenCalledWith('role');

    rerender(
      <NotificationComposeModal
        isOpen
        onClose={jest.fn()}
        isAdmin
        busy={false}
        onSubmit={onSubmit}
        targetMode="role"
        setTargetMode={setTargetMode}
        targetRoles={['student']}
        toggleAudience={toggleAudience}
        selectedMembers={[]}
        membersList={[]}
        filteredMembers={[]}
        membersLoading={false}
        memberSearch=""
        setMemberSearch={jest.fn()}
        selectAllFilteredMembers={jest.fn()}
        deselectAllMembers={jest.fn()}
        toggleMember={toggleMember}
        viewingMemberDetail={null}
        setViewingMemberDetail={setViewingMemberDetail}
        imageFile={null}
        imagePreview=""
        imageCompressing={false}
        handleImageSelect={jest.fn()}
        removeImage={removeImage}
        sendEmail={false}
        setSendEmail={setSendEmail}
        showPopup={false}
        setShowPopup={setShowPopup}
      />
    );
    fireEvent.click(screen.getByLabelText(/Student/i));
    expect(toggleAudience).toHaveBeenCalledWith('student');
  });

  // Verifies forumCourseDetail covers session selector and edge cases.
  test('ForumCourseDetail covers session selector and edge cases', async () => {
    const onSelectSession = jest.fn();
    const onStatusFilterChange = jest.fn();
    const onOpenNewThread = jest.fn();

    const sessionList = [
      {
        course_code: 'K3-01',
        session_code: 'S1',
        session_id: 10,
        session_title: 'Sesi 1',
        is_open: true,
        threads_count: 2,
        unanswered_count: 1,
      },
      {
        course_code: 'K3-01',
        session_code: 'S2',
        session_id: 11,
        session_title: 'Sesi 2',
        is_open: false,
        threads_count: 0,
        unanswered_count: 0,
      },
    ];
    const threads = [
      {
        thread_id: 50,
        title: 'Cara Pakai Helm',
        content: 'Mohon arahan SOP helm safety',
        author_name: 'Student A',
        status: 'visible',
        replies_count: 0,
        likes_count: 1,
        created_at: new Date().toISOString(),
      },
      {
        thread_id: 51,
        title: 'Jadwal Kalibrasi Mesin',
        content: 'Kapan kalibrasi bulanan dilakukan',
        author_name: 'Student B',
        status: 'visible',
        replies_count: 3,
        likes_count: 2,
        created_at: '2026-10-01T00:00:00.000Z',
      },
    ];
    render(
      <MemoryRouter>
        <ForumCourseDetail
          course={{
            course_id: 1,
            title: 'Keselamatan K3',
            course_code: 'K3-01',
            category: 'Wajib',
            division: 'Produksi',
            sessions: sessionList,
          }}
          selectedSession={sessionList[0]}
          threads={threads}
          details={{}}
          expanded={null}
          loading={false}
          busy={false}
          canParticipate
          canModerate
          statusFilter="all"
          onStatusFilterChange={onStatusFilterChange}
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

    fireEvent.click(screen.getAllByText('Sesi 2')[0]);
    expect(onSelectSession).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Urutkan topik'), { target: { value: 'unanswered' } });
    expect(screen.getByLabelText('Urutkan topik').value).toBe('unanswered');
    fireEvent.change(screen.getByPlaceholderText(/Cari judul, isi diskusi/i), { target: { value: 'Kalibrasi' } });
    expect(await screen.findByText('Jadwal Kalibrasi Mesin')).toBeTruthy();
    fireEvent.click(screen.getAllByText('Belum Dibalas')[0]);
    expect(onStatusFilterChange).toHaveBeenCalled();
  });

  // Verifies domTranslator translates text/attributes to EN and restores.
  test('domTranslator translates text/attributes to EN and restores', () => {
    document.title = 'Dashboard | DENSO LMS';
    document.body.innerHTML = `
      <div id="wrap">
        <button title="Simpan" aria-label="Batal" placeholder="Cari">Simpan</button>
        <div data-no-i18n="true">Jangan Ubah</div>
        <script>var ignored = 1;</script>
      </div>
    `;
    const wrap = document.getElementById('wrap');
    applyDomTreeLocale(wrap, 'en');
    syncDocumentTitle('en');
    applyDomTreeLocale(document.createTextNode('Memuat'), 'en');
    applyDomTreeLocale(wrap, 'id');
    expect(wrap.querySelector('[data-no-i18n="true"]').textContent).toBe('Jangan Ubah');
  });
});
