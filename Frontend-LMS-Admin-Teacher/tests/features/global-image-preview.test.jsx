import React from 'react';
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockState = {
  apiImpl: async (url) => {
    if (String(url) === '/auth/me')
      return {
        user: { npk: '100001', role: 'admin', fullname: 'Admin Test', permissions: ['dashboard.view', 'courses.view'] },
      };
    if (String(url) === '/auth/login')
      return { user: { npk: '100001', role: 'admin', fullname: 'Admin Test', permissions: ['dashboard.view'] } };
    return {};
  },
  driverDestroy: jest.fn(),
  driverDrive: jest.fn(),
};

jest.mock('../../src/api/client', () => {
  const actual = jest.requireActual('../../src/api/client');
  return {
    __esModule: true,
    ...actual,
    initializeApiBase: jest.fn(async () => 'http://127.0.0.1:3001/api/v1'),
    api: (...args) => mockState.apiImpl(...args),
  };
});

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    warning: jest.fn(async () => {}),
    error: jest.fn(async () => {}),
    success: jest.fn(async () => {}),
    confirm: jest.fn(async () => true),
  },
}));

jest.mock('driver.js', () => ({
  driver: jest.fn((opts) => ({
    destroy: mockState.driverDestroy,
    drive: mockState.driverDrive,
    _opts: opts,
  })),
}));

jest.mock('../../src/layouts/AppLayout', () => ({
  __esModule: true,
  default: ({ user, onLogout }) => (
    <div>
      <div data-testid="app-layout-user">{user?.fullname}</div>
      <button type="button" onClick={onLogout}>
        Logout
      </button>
    </div>
  ),
}));

jest.mock('../../src/features/reviewer/DX_LMS_M_Reviewer_Portal', () => ({
  __esModule: true,
  default: () => <div data-testid="reviewer-portal">Portal Reviewer</div>,
}));

const { Application } = require('../../src/main.jsx');
const { getPageGuideInfo, startUserGuide } = require('../../src/utils/userGuide.js');
const {
  default: GlobalImagePreview,
  isPreviewableImageElement,
} = require('../../src/components/GlobalImagePreview.jsx');

describe('Application entry shell, userGuide tour launcher, and edge cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  // Verifies mounts reviewer route isolation and edge cases.
  it('mounts reviewer route isolation and edge cases', async () => {
    render(
      <MemoryRouter initialEntries={['/review']}>
        <Application />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByTestId('reviewer-portal')).toBeTruthy();
    });
    cleanup();

    localStorage.setItem('dls_staff_has_session', '1');
    render(
      <MemoryRouter initialEntries={['/']}>
        <Application />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByTestId('app-layout-user').textContent).toBe('Admin Test');
    });

    await act(async () => {
      window.dispatchEvent(new CustomEvent('dls_session_expired', { detail: { message: 'Sesi habis' } }));
    });
    await waitFor(() => {
      expect(screen.queryByTestId('app-layout-user')).toBeNull();
    });
    cleanup();

    localStorage.setItem('dls_staff_has_session', '1');
    render(
      <MemoryRouter initialEntries={['/']}>
        <Application />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByTestId('app-layout-user')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    await waitFor(() => {
      expect(screen.queryByTestId('app-layout-user')).toBeNull();
    });
  });

  // covers userGuide getPageGuideInfo and edge cases.
  it('covers userGuide getPageGuideInfo and edge cases', () => {
    document.body.innerHTML = `
      <main>
        <section id="sec1"><h2>Statistik Ringkas</h2></section>
      </main>
      <button id="tour-guide-btn">?</button>
    `;
    const sec1 = document.getElementById('sec1');
    sec1.getBoundingClientRect = () => ({ width: 320, height: 180, top: 10, left: 10 });
    document.getElementById('tour-guide-btn').getBoundingClientRect = () => ({
      width: 40,
      height: 40,
      top: 10,
      left: 400,
    });

    const info = getPageGuideInfo('/unknown-fallback-path', 'admin');
    expect(info.sections.length).toBeGreaterThan(0);

    startUserGuide('/unknown-fallback-path', 'admin', 0);
    expect(mockState.driverDrive).toHaveBeenCalledWith(0);

    const driverCall = require('driver.js').driver.mock.calls[0][0];
    if (typeof driverCall.onDestroyStarted === 'function') {
      driverCall.onDestroyStarted();
      expect(mockState.driverDestroy).toHaveBeenCalled();
    }
  });

  // Verifies exercises GlobalImagePreview image click opening and edge cases.
  it('exercises GlobalImagePreview image click opening and edge cases', () => {
    const { container } = render(
      <div>
        <main>
          <img src="/uploads/photo1.webp" alt="Foto Satu" width="200" height="120" />
          <img src="/uploads/photo2.webp" alt="Foto Dua" width="200" height="120" />
          <img src="/assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" width="40" height="40" />
        </main>
        <GlobalImagePreview />
      </div>
    );

    const imgs = container.querySelectorAll('main img');
    imgs.forEach((img, idx) => {
      Object.defineProperty(img, 'complete', { value: true, configurable: true });
      Object.defineProperty(img, 'naturalWidth', { value: 400, configurable: true });
      Object.defineProperty(img, 'naturalHeight', { value: 300, configurable: true });
      img.getBoundingClientRect = () => ({ width: 200, height: 120, top: 0, left: idx * 210 });
    });

    expect(isPreviewableImageElement(imgs[0])).toBe(true);
    expect(isPreviewableImageElement(imgs[2])).toBe(false);

    fireEvent.click(imgs[0]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Foto Satu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('Foto Dua')).toBeTruthy();

    const zoomIn = screen.queryByRole('button', { name: /Perbesar/i });
    const zoomOut = screen.queryByRole('button', { name: /Perkecil/i });
    const rotateBtn = screen.queryByRole('button', { name: /Putar/i });
    if (zoomIn) fireEvent.click(zoomIn);
    if (zoomOut) fireEvent.click(zoomOut);
    if (rotateBtn) fireEvent.click(rotateBtn);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
