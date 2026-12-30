import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useListTransition } from '../../src/hooks/useListTransition';
import ToggleSwitch from '../../src/components/ToggleSwitch';
import SidebarBadge from '../../src/components/sidebar/SidebarBadge';
import {
  composePhoneNumber,
  formatRoleLabel,
  parsePhoneNumber,
  splitFullname,
} from '../../src/components/profile-modal/utils/profileModalUtils';
import {
  ProfileDisplayTab,
  ProfileSecurityTab,
  ProfileWorkTab,
} from '../../src/components/profile-modal/ProfileWorkSecurityDisplayTabs';
import CourseDirectorySidebar from '../../src/features/grades/components/overall-grading/CourseDirectorySidebar';

function ListTransitionHarness({ sig, delayMs }) {
  const active = useListTransition(sig, delayMs);
  return <span data-testid="transition-flag">{String(active)}</span>;
}

ListTransitionHarness.propTypes = {
  sig: PropTypes.any,
  delayMs: PropTypes.number,
};

function SecurityTabHarness() {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [conf, setConf] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConf, setShowConf] = useState(false);
  return (
    <ProfileSecurityTab
      currentPassword={cur}
      setCurrentPassword={setCur}
      newPassword={next}
      setNewPassword={setNext}
      confirmPassword={conf}
      setConfirmPassword={setConf}
      showCurrentPw={showCur}
      setShowCurrentPw={setShowCur}
      showNewPw={showNext}
      setShowNewPw={setShowNext}
      showConfirmPw={showConf}
      setShowConfirmPw={setShowConf}
    />
  );
}

describe('UI controls, profile helpers, tabs, and course sidebar', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  // Verifies useListTransition toggles briefly on signature change.
  test('useListTransition toggles briefly on signature change', () => {
    jest.useFakeTimers();
    const { rerender } = render(<ListTransitionHarness sig="tab-a" delayMs={80} />);
    expect(screen.getByTestId('transition-flag').textContent).toBe('false');

    rerender(<ListTransitionHarness sig="tab-b" delayMs={80} />);
    expect(screen.getByTestId('transition-flag').textContent).toBe('true');

    act(() => {
      jest.advanceTimersByTime(90);
    });
    expect(screen.getByTestId('transition-flag').textContent).toBe('false');
  });

  // Verifies toggleSwitch handles compact, active, and disabled states.
  test('ToggleSwitch handles compact, active, and disabled states', () => {
    const onChange = jest.fn();
    const { rerender } = render(<ToggleSwitch checked={false} onChange={onChange} ariaLabel="Status Akun" />);
    expect(screen.getByText('Nonaktif')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Status Akun' }));
    expect(onChange).toHaveBeenCalledWith(true);

    onChange.mockClear();
    rerender(<ToggleSwitch checked disabled compact title="Kunci" onChange={onChange} ariaLabel="Status Akun" />);
    expect(screen.queryByText('Aktif')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Status Akun' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // Verifies sidebarBadge renders inline, collapsed, and edge cases.
  test('SidebarBadge renders inline, collapsed, and edge cases', () => {
    const { container, rerender } = render(<SidebarBadge badge={null} />);
    expect(container.firstChild).toBeNull();

    rerender(<SidebarBadge badge="NEW" mode="collapsed" isDismissed={false} />);
    expect(screen.getByText('NEW')).toBeTruthy();

    rerender(<SidebarBadge badge={5} mode="submenu" isDismissed />);
    expect(screen.getByText('5')).toBeTruthy();

    rerender(<SidebarBadge badge={12} mode="inline" isDismissed={false} />);
    expect(screen.getByText('12')).toBeTruthy();
  });

  // Verifies profile-modal utils normalize names, phones, and role labels.
  test('profile-modal utils normalize names, phones, and role labels', () => {
    expect(splitFullname('')).toEqual({ firstName: '', lastName: '' });
    expect(splitFullname('Budi')).toEqual({ firstName: 'Budi', lastName: '' });
    expect(splitFullname('Budi Santoso Putro')).toEqual({ firstName: 'Budi', lastName: 'Santoso Putro' });

    expect(parsePhoneNumber('')).toEqual({ code: '+62', local: '' });
    expect(parsePhoneNumber('+65 91234567')).toEqual({ code: '+65', local: '91234567' });
    expect(parsePhoneNumber('62812345678')).toEqual({ code: '+62', local: '812345678' });
    expect(parsePhoneNumber('08123456')).toEqual({ code: '+62', local: '8123456' });
    expect(parsePhoneNumber('8123456')).toEqual({ code: '+62', local: '8123456' });

    expect(composePhoneNumber('+62', '00')).toBe('');
    expect(composePhoneNumber('+62', '0812345')).toBe('+62 812345');

    expect(formatRoleLabel('admin')).toBe('Administrator');
    expect(formatRoleLabel('trainer')).toBe('Teacher');
    expect(formatRoleLabel('reviewer')).toBe('Reviewer');
    expect(formatRoleLabel('student')).toBe('student');
    expect(formatRoleLabel('')).toBe('Pengguna');
  });

  // Verifies profileWorkTab, ProfileSecurityTab, and edge cases.
  test('ProfileWorkTab, ProfileSecurityTab, and edge cases', () => {
    const setDepartment = jest.fn();
    const setPosition = jest.fn();
    render(
      <ProfileWorkTab
        user={{ npk: '100001', role: 'admin' }}
        department="Custom Dept"
        setDepartment={setDepartment}
        position="Custom Role"
        setPosition={setPosition}
        departments={[{ department_id: 1, name: 'Engineering' }]}
        availablePositions={[{ position_id: 2, name: 'Lead' }]}
      />
    );
    fireEvent.change(screen.getByLabelText('Departemen'), { target: { value: 'Engineering' } });
    fireEvent.change(screen.getByLabelText('Jabatan / Posisi'), { target: { value: 'Lead' } });
    expect(setDepartment).toHaveBeenCalledWith('Engineering');
    expect(setPosition).toHaveBeenCalledWith('Lead');

    render(<SecurityTabHarness />);
    fireEvent.change(screen.getByLabelText('Kata Sandi Saat Ini'), { target: { value: 'oldpass' } });
    fireEvent.change(screen.getByLabelText('Kata Sandi Baru'), { target: { value: 'NewPass123!' } });
    fireEvent.change(screen.getByLabelText('Konfirmasi Kata Sandi Baru'), { target: { value: 'NewPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi baru' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan konfirmasi kata sandi' }));
    expect(screen.getByLabelText('Kata Sandi Saat Ini').type).toBe('text');

    const onToggleTheme = jest.fn();
    render(
      <ProfileDisplayTab
        isDark
        onToggleTheme={onToggleTheme}
        fullname="Admin DENSO"
        email="admin@denso.co.id"
        department="Engineering"
        position="Lead"
      />
    );
    expect(screen.getByText('Tampilan gelap aktif untuk kenyamanan malam')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Ganti tema tampilan' }));
    expect(onToggleTheme).toHaveBeenCalled();
  });

  // Verifies courseDirectorySidebar renders loading, empty, and edge cases.
  test('CourseDirectorySidebar renders loading, empty, and edge cases', () => {
    const setActiveCourseCode = jest.fn();
    const setCourseSearch = jest.fn();
    const onToggleCourseAttempts = jest.fn();

    const { rerender } = render(
      <CourseDirectorySidebar
        courseList={[]}
        attemptsLength={0}
        activeCourseCode="__ALL__"
        setActiveCourseCode={setActiveCourseCode}
        courseSearch="none"
        setCourseSearch={setCourseSearch}
        loading
        canEditGrades={false}
        onToggleCourseAttempts={onToggleCourseAttempts}
      />
    );
    expect(screen.getByText('Memuat course...')).toBeTruthy();

    rerender(
      <CourseDirectorySidebar
        courseList={[]}
        attemptsLength={0}
        activeCourseCode="DX-01"
        setActiveCourseCode={setActiveCourseCode}
        courseSearch="zzz"
        setCourseSearch={setCourseSearch}
        loading={false}
        canEditGrades={false}
        onToggleCourseAttempts={onToggleCourseAttempts}
      />
    );
    expect(screen.getByText('Course tidak ditemukan.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Semua \(0\)/i }));
    expect(setActiveCourseCode).toHaveBeenCalledWith('__ALL__');

    rerender(
      <CourseDirectorySidebar
        courseList={[
          {
            course_code: 'DX-01',
            course_title: 'LOTO Safety',
            category: 'Wajib',
            course_progress: 80,
            totalExams: 2,
            pendingCount: 1,
            allChecked: false,
            indeterminate: true,
          },
          {
            course_code: 'DX-02',
            course_title: 'Kaizen Basic',
            category: 'Pilihan',
            course_progress: 100,
            totalExams: 1,
            pendingCount: 0,
            allChecked: true,
            indeterminate: false,
          },
          {
            course_code: 'DX-03',
            course_title: 'Workshop Only',
            category: 'Pilihan',
            course_progress: 20,
            totalExams: 0,
            pendingCount: 0,
            allChecked: false,
            indeterminate: false,
          },
        ]}
        attemptsLength={3}
        activeCourseCode="DX-01"
        setActiveCourseCode={setActiveCourseCode}
        courseSearch=""
        setCourseSearch={setCourseSearch}
        loading={false}
        canEditGrades
        onToggleCourseAttempts={onToggleCourseAttempts}
      />
    );
    expect(screen.getByText('1 menunggu')).toBeTruthy();
    expect(screen.getByText('Terpublikasi')).toBeTruthy();
    expect(screen.getByText('Belum ada ujian')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Cari kode / nama course...'), { target: { value: 'DX-02' } });
    expect(setCourseSearch).toHaveBeenCalledWith('DX-02');

    fireEvent.keyDown(screen.getByText('Kaizen Basic'), { key: 'Enter' });
    fireEvent.click(screen.getByLabelText('Pilih semua ujian LOTO Safety'));
    expect(setActiveCourseCode).toHaveBeenCalledWith('DX-02');
    expect(onToggleCourseAttempts).toHaveBeenCalled();
  });
});
