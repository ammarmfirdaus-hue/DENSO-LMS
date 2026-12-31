// Unit tests covering RecommendationCard and ProfileIdentityTab interactions and states.
import { fireEvent, render, screen } from '@testing-library/react';
import RecommendationCard from '../../src/features/enrollments/components/RecommendationCard';
import ProfileIdentityTab from '../../src/components/profile-modal/ProfileIdentityTab';

describe('RecommendationCard', () => {
  test('supports searching/selecting a student, clearing selection, and empty states', () => {
    const setSelectedStudent = jest.fn();
    const setStudentSearch = jest.fn();
    const setCourseCode = jest.fn();
    const setNote = jest.fn();
    const onSubmit = jest.fn((e) => e.preventDefault());

    const { rerender } = render(
      <RecommendationCard
        selectedStudent={null}
        setSelectedStudent={setSelectedStudent}
        studentSearch="Dina"
        setStudentSearch={setStudentSearch}
        students={[{ npk: '400001', fullname: 'Dina Student' }]}
        courses={[]}
        courseCode=""
        setCourseCode={setCourseCode}
        note=""
        setNote={setNote}
        busy={false}
        onSubmit={onSubmit}
      />
    );

    expect(screen.getByText('Belum ada course aktif yang ditugaskan atau dibuat oleh Anda.')).toBeTruthy();
    fireEvent.click(screen.getByText('Dina Student'));
    expect(setSelectedStudent).toHaveBeenCalledWith({ npk: '400001', fullname: 'Dina Student' });
    expect(setStudentSearch).toHaveBeenCalledWith('Dina Student (400001)');

    rerender(
      <RecommendationCard
        selectedStudent={null}
        setSelectedStudent={setSelectedStudent}
        studentSearch="Unknown"
        setStudentSearch={setStudentSearch}
        students={[]}
        courses={[{ course_code: 'ISO-1', title: 'ISO 9001' }]}
        courseCode="ISO-1"
        setCourseCode={setCourseCode}
        note="Urgent"
        setNote={setNote}
        busy={false}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByText('Student aktif tidak ditemukan.')).toBeTruthy();

    rerender(
      <RecommendationCard
        selectedStudent={{ npk: '400001', fullname: 'Dina Student' }}
        setSelectedStudent={setSelectedStudent}
        studentSearch="Dina Student (400001)"
        setStudentSearch={setStudentSearch}
        students={[]}
        courses={[{ course_code: 'ISO-1', title: 'ISO 9001' }]}
        courseCode="ISO-1"
        setCourseCode={setCourseCode}
        note="Urgent"
        setNote={setNote}
        busy={false}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(screen.getByText('Ubah'));
    expect(setSelectedStudent).toHaveBeenCalledWith(null);
    fireEvent.change(screen.getByLabelText(/Catatan untuk Admin/i), { target: { value: 'Prioritas' } });
    expect(setNote).toHaveBeenCalledWith('Prioritas');
  });
});

describe('ProfileIdentityTab', () => {
  test('renders avatar controls, handles file upload/remove, and updates identity fields', () => {
    const onAvatarUpload = jest.fn();
    const onRemoveAvatar = jest.fn();
    const setFirstName = jest.fn();
    const setLastName = jest.fn();
    const setEmail = jest.fn();
    const setPhoneCode = jest.fn();
    const setPhoneLocal = jest.fn();

    const { container } = render(
      <ProfileIdentityTab
        user={{ name: 'Admin User', role: 'admin', status: 'active' }}
        requiredMode={true}
        fullname="Admin User"
        avatarPath="/auth/avatars/test.webp"
        uploadingAvatar={false}
        onAvatarUpload={onAvatarUpload}
        onRemoveAvatar={onRemoveAvatar}
        firstName="Admin"
        setFirstName={setFirstName}
        lastName="User"
        setLastName={setLastName}
        email="admin@denso.co.id"
        setEmail={setEmail}
        phoneCode="+62"
        setPhoneCode={setPhoneCode}
        phoneLocal="8123456789"
        setPhoneLocal={setPhoneLocal}
      />
    );

    expect(screen.getByText('Lengkapi Profil')).toBeTruthy();
    fireEvent.click(screen.getByText('Hapus foto'));
    expect(onRemoveAvatar).toHaveBeenCalledTimes(1);

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['abc'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    expect(onAvatarUpload).toHaveBeenCalledWith(file);

    fireEvent.change(screen.getByLabelText('Nama Depan'), { target: { value: 'Budi' } });
    fireEvent.change(screen.getByLabelText('Nama Belakang'), { target: { value: 'Santoso' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'budi@denso.co.id' } });
    expect(setFirstName).toHaveBeenCalledWith('Budi');
    expect(setLastName).toHaveBeenCalledWith('Santoso');
    expect(setEmail).toHaveBeenCalledWith('budi@denso.co.id');
  });
});
