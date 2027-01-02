import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api, fetchApi } from '../../src/api/client';
import showAlert from '../../src/utils/alert';
import AutoBackupStatusCard from '../../src/features/settings/components/AutoBackupStatusCard';
import CertificateVerifyPage from '../../src/features/certificates/DX_LMS_T_Certificate_Verify';
import VideoPreviewBox from '../../src/features/materials/VideoPreviewBox';
import FinalMaterialDetailModal from '../../src/features/materials/FinalMaterialDetailModal';

jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://api.test/api/v1',
  api: jest.fn(),
  fetchApi: jest.fn(),
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(() => Promise.resolve()),
    success: jest.fn(() => Promise.resolve()),
  },
}));

describe('critical frontend modules (100% target)', () => {
  const origFetch = global.fetch;
  const origCreateObjUrl = URL.createObjectURL;
  const origRevokeObjUrl = URL.revokeObjectURL;

  beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    global.fetch = origFetch;
    URL.createObjectURL = origCreateObjUrl;
    URL.revokeObjectURL = origRevokeObjUrl;
  });

  it('AutoBackupStatusCard renders vault archives, handles download success/failure, and fallback state', async () => {
    const onLoadingChange = jest.fn();
    api.mockResolvedValueOnce({
      schedule: { dailyBackup: '02:00 UTC', retentionDays: 14, weeklyDrill: 'Minggu 03:30 UTC' },
      lastDrill: { status: 'passed', verifiedAt: '2026-12-28T12:00:00Z', sqlserverTables: 39, mysqlTables: 20 },
      encryptionKeyConfigured: true,
      offsite: { enabled: true, bucket: 'denso-lms' },
      archives: [
        {
          dbType: 'mysql',
          filename: 'a.sql.gz.enc',
          sizeBytes: 512,
          modifiedAt: '2026-12-30T02:00:00Z',
          hasSha256: true,
        },
        {
          dbType: 'sqlserver',
          filename: 'b.bak.gz.enc',
          sizeBytes: 2048,
          modifiedAt: '2026-12-30T02:00:00Z',
          hasSha256: false,
        },
        {
          dbType: 'sqlserver',
          filename: 'c.bak.gz.enc',
          sizeBytes: 2 * 1024 * 1024,
          modifiedAt: '2026-12-30T02:00:00Z',
          hasSha256: false,
        },
      ],
    });

    const { rerender } = render(<AutoBackupStatusCard refreshKey={0} onLoadingChange={onLoadingChange} />);

    await waitFor(() => {
      expect(screen.getByText('a.sql.gz.enc')).toBeTruthy();
    });
    expect(screen.getByText(/59 tabel terverifikasi/i)).toBeTruthy();
    expect(screen.getByText(/S3 \/ MinIO Aktif/i)).toBeTruthy();
    expect(screen.getByText(/512 B/)).toBeTruthy();
    expect(screen.getByText(/2\.0 KB/)).toBeTruthy();
    expect(screen.getByText(/2\.00 MB/)).toBeTruthy();

    // Download success flow.
    fetchApi.mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['enc']) });
    fireEvent.click(screen.getAllByRole('button', { name: /Unduh \.enc/i })[0]);
    await waitFor(() => {
      expect(URL.createObjectURL).toHaveBeenCalled();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    });

    // Download failure flow.
    fetchApi.mockResolvedValueOnce({ ok: false, status: 500 });
    fireEvent.click(screen.getAllByRole('button', { name: /Unduh \.enc/i })[1]);
    await waitFor(() => {
      expect(showAlert.error).toHaveBeenCalled();
    });

    // API error fallback empty vault state.
    api.mockRejectedValueOnce(new Error('network down'));
    rerender(<AutoBackupStatusCard refreshKey={1} onLoadingChange={onLoadingChange} />);
    await waitFor(() => {
      expect(screen.getByText(/Belum ada arsip terenkripsi/i)).toBeTruthy();
    });
  });

  it('CertificateVerifyPage verifies valid, expired, not-found, server error, and network error states', async () => {
    global.fetch = jest.fn(async (url) => {
      if (url.endsWith('/DLS-1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            valid: true,
            expired: false,
            certificate: {
              title: 'ISO 9001',
              certificate_no: 'CERT-1',
              recipient_name: 'Dina',
              recipient_npk_masked: '40**01',
              course_title: 'ISO Course',
              course_code: 'DX-1',
              issued_at: '2026-12-01T00:00:00Z',
              expires_at: '2027-12-01T00:00:00Z',
            },
          }),
        };
      }
      if (url.endsWith('/DLS-EXP')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ valid: false, status: 'expired', expired: true, certificate: { title: 'Old Cert' } }),
        };
      }
      if (url.endsWith('/DLS-404')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      if (url.endsWith('/DLS-500')) {
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Server err' } }) };
      }
      throw new Error('offline');
    });

    render(
      <MemoryRouter initialEntries={['/verify/DLS-1']}>
        <Routes>
          <Route path="/verify/:code" element={<CertificateVerifyPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Sertifikat Asli & Terverifikasi/i)).toBeTruthy();
    });
    expect(screen.getByText('Dina')).toBeTruthy();

    const input = screen.getByLabelText('Kode Verifikasi Sertifikat');
    const form = input.closest('form');

    fireEvent.change(input, { target: { value: 'DLS-EXP' } });
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getAllByText(/Sertifikat Kedaluwarsa/i).length).toBeGreaterThan(0));

    fireEvent.change(input, { target: { value: 'DLS-404' } });
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getAllByText(/Sertifikat Tidak Ditemukan/i).length).toBeGreaterThan(0));

    fireEvent.change(input, { target: { value: 'DLS-500' } });
    fireEvent.submit(form);
    expect(await screen.findByText('Server err')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'DLS-OFF' } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Tidak dapat terhubung ke server verifikasi/i)).toBeTruthy();

    // Submit same code again triggers direct verifyCode path.
    fireEvent.submit(form);
    expect(await screen.findByText(/Tidak dapat terhubung ke server verifikasi/i)).toBeTruthy();
  });

  it('VideoPreviewBox covers null, local file metadata/clear/error, YouTube embed, and direct video', () => {
    const onClearFile = jest.fn();
    const { container, rerender } = render(<VideoPreviewBox />);
    expect(container.firstChild).toBeNull();

    // Local file preview + metadata + error + clear.
    const file = new File(['video'], 'sop.mp4', { type: 'video/mp4', lastModified: 10 });
    rerender(<VideoPreviewBox file={file} onClearFile={onClearFile} />);
    expect(screen.getByText('sop.mp4')).toBeTruthy();

    const videoEl = container.querySelector('video');
    Object.defineProperty(videoEl, 'duration', { value: 125, configurable: true });
    Object.defineProperty(videoEl, 'videoWidth', { value: 1280, configurable: true });
    Object.defineProperty(videoEl, 'videoHeight', { value: 720, configurable: true });
    fireEvent.loadedMetadata(videoEl);
    expect(screen.getByText(/02:05/)).toBeTruthy();
    expect(screen.getByText(/1280×720/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Ganti \/ Hapus/i }));
    expect(onClearFile).toHaveBeenCalledTimes(1);

    fireEvent.error(videoEl);
    expect(screen.getByText(/Pratinjau video tidak dapat diputar/i)).toBeTruthy();

    // YouTube embed.
    rerender(<VideoPreviewBox url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />);
    expect(container.querySelector('iframe')).not.toBeNull();

    // Direct existing video fallback.
    rerender(<VideoPreviewBox existingFileUrl="https://cdn.test/demo.mp4" existingFileName="demo.mp4" />);
    expect(screen.getByText('demo.mp4')).toBeTruthy();
  });

  it('FinalMaterialDetailModal covers null, delete action, and fallback type metadata', () => {
    const onClose = jest.fn();
    const onDelete = jest.fn();
    const { rerender } = render(<FinalMaterialDetailModal material={null} onClose={onClose} />);
    expect(screen.queryByText('Detail Materi Final')).toBeNull();

    const mat = {
      material_id: 1,
      material_type: 'custom_type',
      title: 'SOP Khusus',
      content: 'Isi',
      course_title: 'ISO 9001',
      session_title: 'Sesi 1',
      submitter_name: 'Budi',
      created_at: '2026-12-30T00:00:00Z',
    };
    rerender(<FinalMaterialDetailModal material={mat} onClose={onClose} onDelete={onDelete} canDelete />);
    expect(screen.getByText('Detail Materi Final')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hapus Materi Final/i }));
    expect(onDelete).toHaveBeenCalledWith(mat);
  });
});
