import React from 'react';
import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const SubmissionPreviewModal = require('../../src/features/materials/SubmissionPreviewModal').default;
import MaterialContentPreview, {
  resolveVideoEmbed,
  resolveDirectVideoUrl,
  resolveMaterialFileUrl,
} from '../../src/features/materials/MaterialContentPreview';
const TargetStudentSelector = require('../../src/features/courses/components/TargetStudentSelector').default;
const Footer = require('../../src/components/Footer').default;

const mock_apiMock = jest.fn(async (url) => {
  if (url.startsWith('/enrollments/options')) {
    return {
      students: [
        { student_id: 1, npk: '400001', fullname: 'Dina Rahmawati', department: 'Produksi' },
        { student_id: 2, npk: '400002', fullname: 'Bagus Saputra', department: 'QC' },
      ],
    };
  }
  return {};
});

jest.mock('../../src/api/client', () => ({
  API_BASE: 'http://127.0.0.1:3001/api/v1',
  api: (...args) => mock_apiMock(...args),
  getAssetUrl: (p) => p || '',
}));
jest.mock('../../src/features/materials/PdfCanvasViewer', () => ({
  __esModule: true,
  default: ({ title }) => <div data-testid="pdf-canvas">{title}</div>,
}));

describe('MaterialContentPreview & SubmissionPreviewModal', () => {
  afterEach(() => cleanup());

  // Verifies resolves YouTube/Vimeo/direct video URLs and renders text, link.
  it('resolves YouTube/Vimeo/direct video URLs and renders text, link', () => {
    expect(resolveVideoEmbed('https://youtu.be/dQw4w9WgXcQ')?.provider).toBe('YouTube');
    expect(resolveVideoEmbed('https://youtube.com/shorts/abc123')?.provider).toBe('YouTube');
    expect(resolveVideoEmbed('https://vimeo.com/123456')?.provider).toBe('Vimeo');
    expect(resolveDirectVideoUrl('https://cdn.example/video.mp4')).toContain('.mp4');
    expect(resolveMaterialFileUrl({ material_id: 5, file_path: 'doc.pdf' })).toContain('/published/5/file');
    expect(resolveMaterialFileUrl({ submission_id: 9, file_path: 'sub.pdf' })).toContain('/submissions/9/file');

    const { rerender } = render(
      <MaterialContentPreview
        material={{ title: 'Materi Teks', material_type: 'text', content: '<p>Konten safety</p>' }}
      />
    );
    expect(screen.getByText(/Konten safety/)).toBeTruthy();

    rerender(
      <MaterialContentPreview
        material={{ title: 'Link LOTO', material_type: 'link', content: 'https://denso.co.id/loto' }}
      />
    );
    expect(screen.getByText(/Kunjungi Tautan/i)).toBeTruthy();

    rerender(
      <MaterialContentPreview
        material={{ title: 'Video YT', material_type: 'video', content: 'https://youtu.be/dQw4w9WgXcQ' }}
      />
    );
    expect(document.querySelector('iframe')).toBeTruthy();

    rerender(
      <MaterialContentPreview
        material={{
          title: 'Audio Briefing',
          material_type: 'audio',
          submission_id: 2,
          file_path: 'b.mp3',
          original_file_name: 'b.mp3',
        }}
      />
    );
    expect(document.querySelector('audio')).toBeTruthy();

    rerender(
      <MaterialContentPreview
        material={{
          title: 'Infografis K3',
          material_type: 'image',
          material_id: 3,
          file_path: 'k3.webp',
          original_file_name: 'k3.webp',
        }}
      />
    );
    expect(document.querySelector('img')).toBeTruthy();

    rerender(
      <MaterialContentPreview
        material={{
          title: 'Slide Safety',
          material_type: 'document',
          submission_id: 4,
          file_path: 's.pptx',
          original_file_name: 's.pptx',
        }}
      />
    );
    expect(screen.getByText(/s\.pptx/)).toBeTruthy();
  });

  // renders SubmissionPreviewModal action controls.
  it('renders SubmissionPreviewModal action controls', () => {
    const onClose = jest.fn();
    const onEdit = jest.fn();
    const onReviewerApprove = jest.fn();
    const onPublish = jest.fn();

    render(
      <SubmissionPreviewModal
        submission={{
          submission_id: 12,
          title: 'SOP LOTO Pabrik 2',
          material_type: 'text',
          status: 'pending_review',
          content: '<p>Langkah penguncian breaker</p>',
          submitter_name: 'Budi',
          reviewer_name: 'Rini',
        }}
        onClose={onClose}
        onEdit={onEdit}
        onOpenReject={jest.fn()}
        onReviewerApprove={onReviewerApprove}
        onReviewerReject={jest.fn()}
        onPublish={onPublish}
        canEdit
        isAdmin
        canSendToReviewer
        canReviewMaterial
        canPublishMaterial
        busy={false}
      />
    );

    expect(screen.getByText('SOP LOTO Pabrik 2')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Tutup/i));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('TargetStudentSelector & Footer', () => {
  afterEach(() => {
    cleanup();
    mock_apiMock.mockClear();
  });

  // validates bulk NPK/name lines cleanly against loaded active.
  it('validates bulk NPK/name lines cleanly against loaded active', async () => {
    const onScopeChange = jest.fn();
    const onSelectedNpksChange = jest.fn();

    render(
      <TargetStudentSelector
        scope="specific"
        onScopeChange={onScopeChange}
        selectedNpks={['400001']}
        onSelectedNpksChange={onSelectedNpksChange}
      />
    );

    await waitFor(() => {
      expect(mock_apiMock).toHaveBeenCalledWith('/enrollments/options?studentSearch=');
    });

    const box = document.querySelector('textarea');
    expect(box).toBeTruthy();
    fireEvent.change(box, { target: { value: '400001\nBagus Saputra\nUNKNOWN_999' } });
    await waitFor(() => {
      expect(onSelectedNpksChange).toHaveBeenCalledWith(['400001', '400002']);
    });
  });

  // renders Footer links, geolocation request, and map zoom controls.
  it('renders Footer links, geolocation request, and map zoom controls', () => {
    const origGeo = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: jest.fn((ok) => ok({ coords: { latitude: -6.3, longitude: 107.1 } })),
      },
      configurable: true,
    });

    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>
    );

    const locateBtn = screen.getByRole('button', { name: /Lacak/i });
    fireEvent.click(locateBtn);
    expect(document.querySelector('iframe')?.getAttribute('src')).toContain('-6.3,107.1');

    Object.defineProperty(navigator, 'geolocation', { value: origGeo, configurable: true });
  });
});
