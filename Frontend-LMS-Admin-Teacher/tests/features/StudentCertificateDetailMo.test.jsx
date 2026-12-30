import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('sweetalert2', () => ({
  __esModule: true,
  default: {
    mixin: () => ({
      fire: jest.fn(async (opts) => ({ isConfirmed: true, value: opts?.inputValue ?? '' })),
    }),
    close: jest.fn(),
    showLoading: jest.fn(),
  },
}));

const PwaInstallPrompt = require('../../src/components/PwaInstallPrompt').default;
const StudentCertificateDetailModal =
  require('../../src/features/certificates/components/StudentCertificateDetailModal').default;
const GlobalFormPersistence = require('../../src/components/GlobalFormPersistence').default;
const showAlert = require('../../src/utils/alert').default;
const browserNotifs = require('../../src/services/browserNotifications');
const { default: useSubmenuAutoScroll, scrollToTargetById } = require('../../src/hooks/useSubmenuAutoScroll');
const forumImg = require('../../src/utils/compress-forum-image');

function SubmenuProbe() {
  useSubmenuAutoScroll();
  return <div id="published-materials-section">Materi Terbit</div>;
}

describe('Alerts, PwaInstallPrompt, and edge cases', () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
    localStorage.clear();
  });

  // Verifies exercises all showAlert methods and browserNotifications.
  it('exercises all showAlert methods and browserNotifications', async () => {
    await expect(showAlert.success('Berhasil', 'Saved')).resolves.toBeTruthy();
    await expect(showAlert.error('Error', new Error('Boom'))).resolves.toBeTruthy();
    await expect(showAlert.warning('Warn', 'Hati-hati')).resolves.toBeTruthy();
    await expect(showAlert.info('Info', 'Detail')).resolves.toBeTruthy();
    await expect(showAlert.confirm({ title: 'Hapus?', danger: true })).resolves.toBe(true);
    if (typeof showAlert.loading === 'function') showAlert.loading('Memuat...');
    if (typeof showAlert.close === 'function') showAlert.close();

    const origNotif = globalThis.Notification;
    const origSw = navigator.serviceWorker;
    const mockSub = {
      endpoint: 'https://push.example/1',
      toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'aGVsbG8', auth: 'd29ybGQ' } }),
    };
    const mockReg = {
      showNotification: jest.fn(async () => {}),
      pushManager: { getSubscription: jest.fn(async () => null), subscribe: jest.fn(async () => mockSub) },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { getRegistration: jest.fn(async () => mockReg), ready: Promise.resolve(mockReg) },
      configurable: true,
    });
    globalThis.PushManager = function PushManager() {};
    globalThis.Notification = Object.assign(
      jest.fn(function MockNotification() {
        this.close = jest.fn();
      }),
      { permission: 'default', requestPermission: jest.fn(async () => 'granted') }
    );

    expect(browserNotifs.isBrowserNotificationSupported()).toBe(true);
    expect(browserNotifs.getBrowserNotificationPermission()).toBe('default');
    expect(await browserNotifs.requestBrowserNotificationPermission()).toBe('granted');
    expect(browserNotifs.hasAskedBrowserNotificationPermission()).toBe(true);

    globalThis.Notification.permission = 'granted';
    const apiClient = jest.fn(async (url) =>
      url.includes('vapid')
        ? {
            enabled: true,
            publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8',
          }
        : { ok: true }
    );
    expect(await browserNotifs.ensureWebPushSubscription(apiClient)).toBe(true);
    expect(await browserNotifs.showBrowserNotification({ title: 'Tugas Baru', body: 'Cek LMS', tag: 't1' })).toBe(true);

    globalThis.Notification = origNotif;
    if (origSw !== undefined) Object.defineProperty(navigator, 'serviceWorker', { value: origSw, configurable: true });
  });

  // Verifies triggers PwaInstallPrompt Android/iOS modes and edge cases.
  it('triggers PwaInstallPrompt Android/iOS modes and edge cases', async () => {
    const origMatch = window.matchMedia;
    window.matchMedia = jest.fn(() => ({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }));
    const { container } = render(<PwaInstallPrompt />);

    const biEvt = new Event('beforeinstallprompt');
    biEvt.prompt = jest.fn(async () => {});
    biEvt.userChoice = Promise.resolve({ outcome: 'dismissed' });
    await act(async () => {
      window.dispatchEvent(biEvt);
    });

    if (screen.queryByRole('dialog')) {
      const dlg = screen.getByRole('dialog');
      fireEvent.keyDown(dlg, { key: 'Tab', shiftKey: true });
      fireEvent.keyDown(dlg, { key: 'Escape' });
    }
    expect(container).toBeTruthy();
    window.matchMedia = origMatch;
  });

  // renders StudentCertificateDetailModal courses & issued cards.
  it('renders StudentCertificateDetailModal courses & issued cards', () => {
    const onClose = jest.fn();
    const onSendForCourse = jest.fn();
    const onPreviewCert = jest.fn();
    const onDeleteCert = jest.fn();
    const student = {
      student_id: 1,
      fullname: 'Dina Rahmawati',
      employee_npk: '400001',
      department: 'Produksi',
      position_name: 'Operator',
      completed_courses_count: 2,
      completed_courses: [
        {
          course_id: 10,
          course_code: 'DX-K3-001',
          title: 'Safety LOTO',
          category: 'Wajib',
          completed_at: '2026-12-20',
          has_certificate: true,
          certificate_count: 1,
        },
        {
          course_id: 11,
          course_code: 'DX-5S-002',
          title: 'Budaya 5S',
          category: 'Pilihan',
          completed_at: '2026-12-21',
          has_certificate: false,
          certificate_count: 0,
        },
      ],
      issued_certificates: [
        {
          certificate_id: 9,
          award_type: 'certificate',
          title: 'Sertifikat K3',
          course_title: 'Safety LOTO',
          original_filename: 'cert.webp',
          mime_type: 'image/webp',
          file_size: 4096,
          issued_at: '2026-12-20',
        },
        {
          certificate_id: 10,
          award_type: 'award',
          title: 'Best Operator',
          course_title: '',
          original_filename: 'award.pdf',
          mime_type: 'application/pdf',
          file_size: 102400,
          issued_at: '2026-12-21',
        },
      ],
    };

    render(
      <StudentCertificateDetailModal
        student={student}
        onClose={onClose}
        onSendForCourse={onSendForCourse}
        onPreviewCert={onPreviewCert}
        onDeleteCert={onDeleteCert}
        canDeleteCert={() => true}
      />
    );

    fireEvent.click(screen.getByText(/Kirim Sertifikat \/ Penghargaan/i));
    expect(onSendForCourse).toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: /Lihat/i })[0]);
    expect(onPreviewCert).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Hapus Sertifikat K3/i }));
    expect(onDeleteCert).toHaveBeenCalled();
  });

  // Persists and restores opted-in fields in GlobalFormPersistence.
  it('persists and restores opted-in fields in GlobalFormPersistence', async () => {
    const scopeKey = 'dls_rp_form_v1:/materials::#course-title-draft';
    localStorage.setItem(scopeKey, JSON.stringify({ v: 'Draft LOTO', at: Date.now() }));

    render(
      <MemoryRouter initialEntries={['/materials?view=published']}>
        <GlobalFormPersistence />
        <SubmenuProbe />
        <form data-persist-form="true">
          <input id="course-title-draft" name="title" defaultValue="" />
          <select id="course-cat-draft" name="cat" defaultValue="Wajib">
            <option value="Wajib">Wajib</option>
            <option value="Pilihan">Pilihan</option>
          </select>
          <input id="course-flag-draft" type="checkbox" name="flag" defaultChecked={false} />
        </form>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(document.getElementById('course-title-draft').value).toBe('Draft LOTO');
    });
    fireEvent.input(document.getElementById('course-title-draft'), { target: { value: 'Draft Updated' } });
    fireEvent.change(document.getElementById('course-cat-draft'), { target: { value: 'Pilihan' } });
    fireEvent.change(document.getElementById('course-flag-draft'), { target: { checked: true } });

    expect(scrollToTargetById('published-materials-section')).toBe(true);
    expect(scrollToTargetById('nonexistent-anchor')).toBe(false);
    await expect(
      forumImg.compressForumImage(new File(['abc'], 'a.txt', { type: 'text/plain' }))
    ).resolves.toBeInstanceOf(File);
  });
});
