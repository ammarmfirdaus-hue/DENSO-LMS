import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('sweetalert2', () => {
  const api = {
    fire: jest.fn(async (opts) => {
      opts?.didOpen?.();
      return { isConfirmed: true, value: 'Nilai Valid' };
    }),
    showLoading: jest.fn(),
    close: jest.fn(),
    showValidationMessage: jest.fn(),
  };
  api.mixin = jest.fn(() => api);
  return { __esModule: true, default: api };
});

const mockApi = jest.fn();
const mockFetchApi = jest.fn();
jest.mock('../../src/api/client', () => ({
  api: (...args) => mockApi(...args),
  fetchApi: (...args) => mockFetchApi(...args),
}));

jest.mock('react-chartjs-2', () => {
  const PropTypes = require('prop-types');
  function MockBar({ data, options }) {
    return (
      <div data-testid="mock-bar-chart" data-labels={JSON.stringify(data.labels)}>
        {options?.plugins?.tooltip?.callbacks?.title?.([{ dataIndex: 0 }])}
        {options?.plugins?.tooltip?.callbacks?.label?.({ parsed: { x: 4 }, label: 'Progres' })}
      </div>
    );
  }
  MockBar.propTypes = { data: PropTypes.object, options: PropTypes.object };
  function MockDoughnut({ data, options }) {
    return (
      <div data-testid="mock-doughnut-chart" data-labels={JSON.stringify(data.labels)}>
        {options?.plugins?.tooltip?.callbacks?.label?.({ parsed: 3, label: 'Dipublikasi' })}
      </div>
    );
  }
  MockDoughnut.propTypes = { data: PropTypes.object, options: PropTypes.object };
  return { Bar: MockBar, Doughnut: MockDoughnut };
});

const mockDrive = jest.fn();
const mockDestroy = jest.fn();
jest.mock('driver.js', () => ({
  driver: jest.fn((config) => ({
    drive: mockDrive,
    destroy: mockDestroy,
    __config: config,
  })),
}));

import Swal from 'sweetalert2';
import showAlert from '../../src/utils/alert';
import VideoPreviewBox from '../../src/features/materials/VideoPreviewBox';
import SubmissionPreviewModal from '../../src/features/materials/SubmissionPreviewModal';
import StudentAnswerFilePreview from '../../src/features/grades/components/quiz-answers/StudentAnswerFilePreview';
import {
  CoursePerformanceChart,
  MaterialPipelineChart,
  ProgressBucketChart,
  MaterialTypeChart,
} from '../../src/components/charts/PerformanceCharts';
import ActivityPage from '../../src/features/activity/DX_LMS_T_Activity';
import { getPageGuideInfo, startUserGuide } from '../../src/utils/userGuide';
import { I18nProvider } from '../../src/context/i18n';

describe('alert utils, media previews, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:mock-object-url');
    URL.revokeObjectURL = jest.fn();
    mockApi.mockResolvedValue({
      activities: [
        {
          activity_id: 'a1',
          activity_source: 'job',
          activity_type: 'publish_material',
          item_status: 'completed',
          item_label: 'Materi 1',
          description: 'Berhasil terbit',
          actor_name: 'Admin',
          job_id: 'job-1',
          created_at: new Date().toISOString(),
        },
        {
          activity_id: 'a2',
          activity_source: 'job',
          activity_type: 'send_mail_gagal',
          item_status: 'failed',
          item_label: 'Email Reviewer',
          description: 'SMTP gagal',
          actor_name: 'System',
          job_id: 'job-2',
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
  });

  // Verifies showAlert covers notifications and edge cases.
  test('showAlert covers notifications and edge cases', async () => {
    await showAlert.success('Berhasil', 'Data tersimpan');
    await showAlert.error('Gagal', 'Terjadi kesalahan');
    await showAlert.warning('Peringatan', 'Cek input');
    await showAlert.info('Info', 'Informasi');
    await showAlert.confirm({ title: 'Hapus?', text: 'Yakin', danger: true });
    await showAlert.confirm({ title: 'Konfirmasi', text: 'Lanjut', danger: false });

    Swal.fire.mockImplementationOnce(async (opts) => {
      opts.inputValidator('   ');
      const ok = opts.inputValidator('Alasan valid');
      expect(ok).toBeUndefined();
      return { isConfirmed: true, value: 'Alasan valid' };
    });
    const promptVal = await showAlert.prompt({ title: 'Alasan', validatorMessage: 'Wajib' });
    expect(promptVal).toBe('Alasan valid');

    Swal.fire.mockResolvedValueOnce({ isConfirmed: false, value: null });
    const cancelled = await showAlert.prompt({ title: 'Batal' });
    expect(cancelled).toBeNull();

    showAlert.loading('Memproses');
    expect(Swal.showLoading).toHaveBeenCalled();
    showAlert.close();
    expect(Swal.close).toHaveBeenCalled();
  });

  // Verifies videoPreviewBox and SubmissionPreviewModal render all variants.
  test('VideoPreviewBox and SubmissionPreviewModal render all variants', () => {
    const clearSpy = jest.fn();
    const file = new File(['vid'], 'clip.mp4', { type: 'video/mp4' });
    const { container, rerender } = render(
      <VideoPreviewBox file={file} url="" title="Video Upload" onClearFile={clearSpy} />
    );
    expect(screen.getByText('clip.mp4')).toBeTruthy();
    fireEvent.click(screen.getByText('Ganti / Hapus'));
    expect(clearSpy).toHaveBeenCalledTimes(1);

    const videoEl = container.querySelector('video');
    fireEvent.error(videoEl);
    expect(screen.getByText(/Pratinjau video tidak dapat diputar di browser ini/i)).toBeTruthy();

    rerender(<VideoPreviewBox file={null} url="https://youtu.be/dQw4w9WgXcQ" title="YT" />);
    expect(screen.getByTitle('Pratinjau YouTube Embed').getAttribute('src')).toContain(
      'youtube-nocookie.com/embed/dQw4w9WgXcQ'
    );

    rerender(<VideoPreviewBox file={null} url="https://cdn.example.com/demo.mp4" title="MP4" />);
    expect(container.querySelector('video').getAttribute('src')).toBe('https://cdn.example.com/demo.mp4');

    const closeSpy = jest.fn();
    const editSpy = jest.fn();
    const rejectSpy = jest.fn();
    const approveSpy = jest.fn();
    const publishSpy = jest.fn();

    const { rerender: rerenderModal } = render(
      <SubmissionPreviewModal
        submission={{
          submission_id: 10,
          title: 'SOP Mesin',
          material_type: 'pdf',
          status: 'pending_review',
          course_title: 'Keselamatan',
          session_title: 'Sesi 1',
          submitter_name: 'Teacher A',
          admin_comment: 'Cek ulang',
          reviewer_comment: 'Kurang jelas',
          original_file_name: 'sop.pdf',
        }}
        canEdit
        canReviewMaterial
        onClose={closeSpy}
        onEdit={editSpy}
        onReviewerApprove={approveSpy}
        onReviewerReject={rejectSpy}
      />
    );
    fireEvent.click(screen.getByText('Edit Materi'));
    expect(editSpy).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Revisi Reviewer'));
    expect(rejectSpy).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Setujui Review'));
    expect(approveSpy).toHaveBeenCalled();

    rerenderModal(
      <SubmissionPreviewModal
        submission={{ submission_id: 11, title: 'SOP 2', material_type: 'link', status: 'approved' }}
        isAdmin
        canPublishMaterial
        onClose={closeSpy}
        onPublish={publishSpy}
      />
    );
    fireEvent.click(screen.getByText('Terbitkan ke Database Student'));
    expect(publishSpy).toHaveBeenCalledWith(11);
  });

  // Verifies studentAnswerFilePreview loads image canvas blob and edge cases.
  test('StudentAnswerFilePreview loads image canvas blob and edge cases', async () => {
    const empty = render(<StudentAnswerFilePreview answer={{}} />);
    expect(screen.getByText(/belum mengunggah file jawaban/i)).toBeTruthy();
    empty.unmount();

    const dispatched = [];
    window.addEventListener('dls:open-image-preview', (ev) => dispatched.push(ev.detail));
    mockFetchApi.mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/png' },
      blob: async () => new Blob(['png'], { type: 'image/png' }),
    });

    const origImage = global.Image;
    global.Image = class {
      set src(_v) {
        this.naturalWidth = 320;
        this.naturalHeight = 180;
        this.onload?.();
      }
    };
    HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
      clearRect: jest.fn(),
      drawImage: jest.fn(),
    }));

    try {
      render(
        <StudentAnswerFilePreview
          answer={{ fileUrl: '/api/v1/grades/file/1', originalName: 'diagram.png', mimeType: 'image/png', size: 2048 }}
        />
      );
      fireEvent.click(screen.getByText('Pratinjau Canvas'));
      expect(await screen.findByLabelText('diagram.png')).toBeTruthy();
      fireEvent.click(screen.getByLabelText('diagram.png'));
      expect(dispatched).toHaveLength(1);
      fireEvent.click(screen.getByText('Unduh'));
      await waitFor(() => expect(mockFetchApi).toHaveBeenCalled());
    } finally {
      global.Image = origImage;
    }
  });

  // Verifies performanceCharts and ActivityPage cover populated and edge cases.
  test('PerformanceCharts and ActivityPage cover populated and edge cases', async () => {
    render(
      <MemoryRouter>
        <I18nProvider>
          <CoursePerformanceChart
            courses={[
              {
                title: 'Very Long Safety Course Name Exceeding Limit',
                course_code: 'SFT-1',
                student_count: 10,
                completed_count: 8,
                material_count: 5,
              },
            ]}
          />
          <MaterialPipelineChart
            pipeline={{ published: 5, approved: 2, pending_review: 1, draft: 1, revision_requested: 1 }}
          />
          <ProgressBucketChart buckets={[{ label: '0-25%', count: 4 }]} />
          <MaterialTypeChart materialTypes={[{ type: 'pdf', count: 3 }]} />
          <CoursePerformanceChart courses={[]} />
          <MaterialPipelineChart pipeline={{}} />
          <ActivityPage />
        </I18nProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: 'Tampilkan Isi' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan Isi' }));
    expect(await screen.findByText('Berhasil terbit')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Muat ulang data halaman ini'));
    expect(await screen.findByText('Berhasil terbit')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Cari aktivitas/i), { target: { value: 'SMTP' } });
    expect(await screen.findByText('SMTP gagal')).toBeTruthy();
    window.dispatchEvent(new Event('dls_activity_changed'));
    await waitFor(() => expect(mockApi.mock.calls.length).toBeGreaterThanOrEqual(3));
  });

  // Verifies userGuide discovers main sections and triggers Driver.js.
  test('userGuide discovers main sections and triggers Driver.js', () => {
    document.body.innerHTML = `
      <header><button id="tour-guide-btn">Guide</button></header>
      <main><section><h2>Ringkasan KPI</h2></section></main>
    `;
    const main = document.querySelector('main section');
    main.getBoundingClientRect = () => ({ width: 200, height: 100, left: 0, top: 0, right: 200, bottom: 100 });
    window.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1' });

    const info = getPageGuideInfo('/unknown-custom-route', 'admin');
    expect(info.steps.length).toBeGreaterThan(0);
    startUserGuide('/unknown-custom-route', 'admin', 0);
    expect(mockDrive).toHaveBeenCalledWith(0);
  });
});
