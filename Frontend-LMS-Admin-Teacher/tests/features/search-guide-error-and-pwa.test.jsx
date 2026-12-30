import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const { ErrorPage } = require('../../src/errors/ErrorPage');
const GlobalSearchEnhancer = require('../../src/components/GlobalSearchEnhancer').default;
const FloatingGuideBubble = require('../../src/components/FloatingGuideBubble').default;
const ListFilterBar = require('../../src/components/ListFilterBar').default;
const HelpCenterPage = require('../../src/features/help/DX_LMS_M_Help_Center').default;
import {
  getInstallPromptState,
  subscribeInstallPrompt,
  dismissInstallPrompt,
  requestPwaInstall,
} from '../../src/pwa/installPrompt';

jest.mock('../../src/utils/userGuide', () => ({
  getPageGuideInfo: () => ({
    pageName: 'Panduan Dashboard',
    roleLabel: 'Administrator',
    roleSummary: 'Ringkasan metrik LMS',
    sections: [
      { index: 0, label: 'KPI Utama' },
      { index: 1, label: 'Tren Aktivitas' },
    ],
  }),
  startUserGuide: jest.fn(),
}));

describe('ErrorPage, HelpCenterPage, ListFilterBar & GlobalSearchEnhancer', () => {
  afterEach(() => cleanup());

  // renders ErrorPage and HelpCenterPage role tabs and edge cases.
  it('renders ErrorPage and HelpCenterPage role tabs and edge cases', () => {
    render(
      <MemoryRouter>
        <ErrorPage status={403} />
        <HelpCenterPage />
      </MemoryRouter>
    );
    expect(screen.getByText('ERROR 403')).toBeTruthy();
    fireEvent.click(screen.getByText('Kembali'));
    fireEvent.click(screen.getByRole('button', { name: /Administrator/i }));
    const helpSearch = screen.getByPlaceholderText(/Cari panduan/i);
    fireEvent.change(helpSearch, { target: { value: 'materi' } });
    expect(screen.getByText(/Alur Pengajuan/i)).toBeTruthy();
  });

  // Verifies drives ListFilterBar search suggestions and edge cases.
  it('drives ListFilterBar search suggestions and edge cases', () => {
    const onSearch = jest.fn();
    const onFilter = jest.fn();
    const onReset = jest.fn();

    render(
      <ListFilterBar
        search="LOTO"
        onSearch={onSearch}
        filter="all"
        onFilter={onFilter}
        options={[
          { value: 'all', label: 'Semua' },
          { value: 'wajib', label: 'Wajib' },
        ]}
        suggestions={['Safety LOTO', 'Kaizen 5S']}
        hasActiveFilters
        onReset={onReset}
      />
    );

    const input = screen.getByRole('searchbox');
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSearch).toHaveBeenCalledWith('Safety LOTO');

    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(onReset).toHaveBeenCalled();
  });

  // Verifies attaches GlobalSearchEnhancer autocomplete overlay to search.
  it('attaches GlobalSearchEnhancer autocomplete overlay to search', () => {
    render(
      <main>
        <GlobalSearchEnhancer />
        <input id="tblSearch" type="search" placeholder="Cari kursus..." defaultValue="" />
        <table>
          <thead>
            <tr>
              <th>Kursus</th>
              <th>Kategori</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Keselamatan LOTO</td>
              <td>Wajib</td>
            </tr>
            <tr>
              <td>Produktivitas 5S</td>
              <td>Opsional</td>
            </tr>
          </tbody>
        </table>
      </main>
    );

    const input = document.getElementById('tblSearch');
    input.getBoundingClientRect = () => ({ bottom: 60, left: 20, width: 280 });
    fireEvent.focus(input);
    fireEvent.input(input, { target: { value: 'loto' } });
    const dropdown = document.querySelector('[data-search-dropdown="true"]');
    expect(dropdown).toBeTruthy();
    expect(dropdown.textContent).toContain('Keselamatan LOTO');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.value).toBe('Keselamatan LOTO');
  });
});

describe('FloatingGuideBubble & PWA installPrompt', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  // Opens and closes FloatingGuideBubble popover and launches guide.
  it('opens and closes FloatingGuideBubble popover and launches guide', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <FloatingGuideBubble role="admin" inlineHeader />
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: /Panduan Interaktif Halaman/i });
    fireEvent.click(trigger);
    expect(await screen.findByText('Panduan Dashboard')).toBeTruthy();
    fireEvent.click(screen.getByText('Mulai Tur Lengkap Halaman Ini'));
  });

  // Verifies manages beforeinstallprompt, prompt request, and edge cases.
  it('manages beforeinstallprompt, prompt request, and edge cases', async () => {
    const listener = jest.fn();
    const unsub = subscribeInstallPrompt(listener);
    expect(getInstallPromptState().mode).toBe('hidden');

    const promptEvent = new Event('beforeinstallprompt');
    promptEvent.prompt = jest.fn(async () => {});
    promptEvent.userChoice = Promise.resolve({ outcome: 'accepted' });

    act(() => {
      window.dispatchEvent(promptEvent);
    });
    expect(getInstallPromptState().mode).toBe('install');
    expect(await requestPwaInstall()).toBe('accepted');
    expect(getInstallPromptState().mode).toBe('hidden');

    window.localStorage.clear();
    dismissInstallPrompt(7);
    expect(getInstallPromptState().mode).toBe('hidden');
    unsub();
  });
});
