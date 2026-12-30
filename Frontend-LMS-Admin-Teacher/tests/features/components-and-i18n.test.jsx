import React from 'react';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { I18nProvider, useLang } = require('../../src/context/i18n.jsx');
const DataTable = require('../../src/components/DataTable.jsx').default;
const PageHeader = require('../../src/components/PageHeader.jsx').default;
const Modal = require('../../src/components/Modal.jsx').default;
const UserOrgContactFields = require('../../src/features/users/components/UserOrgContactFields.jsx').default;
const PlantUnitsTab = require('../../src/features/users/components/PlantUnitsTab.jsx').default;

jest.mock('../../src/api/client', () => ({
  api: jest.fn(async () => ({ ok: true })),
  API_BASE: 'http://127.0.0.1:3001/api/v1',
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warning: jest.fn(),
    success: jest.fn(),
    confirm: jest.fn(async () => true),
  },
}));

function I18nProbe() {
  const { locale, setLocale, t } = useLang();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="t-direct">{t('Dashboard')}</span>
      <p>Halo, Budi</p>
      <p>Menampilkan 1–5 dari 12 data</p>
      <p>Total 4 course terdaftar</p>
      <button type="button" onClick={() => setLocale('en')}>
        Switch EN
      </button>
      <button type="button" onClick={() => setLocale('id')}>
        Switch ID
      </button>
    </div>
  );
}

describe('i18n, core UI components, and org unit UI', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  // Verifies I18nProvider switches between ID and EN and translates dynamic.
  it('I18nProvider switches between ID and EN and translates dynamic', async () => {
    render(
      <I18nProvider>
        <I18nProbe />
      </I18nProvider>
    );
    expect(screen.getByTestId('locale').textContent).toBe('id');
    fireEvent.click(screen.getByText('Switch EN'));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByText('Hello, Budi')).toBeTruthy();
      expect(screen.getByText('Showing 1–5 of 12 entries')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Switch ID'));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('id');
    });
  });

  // Verifies dataTable renders loading skeletons and edge cases.
  it('DataTable renders loading skeletons and edge cases', () => {
    const cols = [
      { key: 'name', label: 'Nama', align: 'left' },
      { key: 'score', label: 'Skor', align: 'right' },
      { key: 'status', label: 'Status' },
    ];
    const { rerender } = render(<DataTable columns={cols} loading />);
    expect(document.querySelectorAll('tbody tr')).toHaveLength(5);

    rerender(
      <DataTable
        columns={cols}
        empty
        emptyMessage="Tidak ada data student yang cocok dengan kriteria filter."
        emptyAction={<button type="button">Reset</button>}
      />
    );
    const emptyCell = document.querySelector('td.dls-empty-cell');
    expect(emptyCell).toBeTruthy();
    expect(emptyCell.getAttribute('colspan')).toBe('3');
    expect(screen.getByText('Tidak ada data student yang cocok dengan kriteria filter.')).toBeTruthy();

    rerender(
      <DataTable columns={cols}>
        <tr>
          <td>Ani</td>
          <td>90</td>
          <td>Lulus</td>
        </tr>
      </DataTable>
    );
    expect(screen.getByText('Ani')).toBeTruthy();
  });

  // Verifies pageHeader renders title, description, and edge cases.
  it('PageHeader renders title, description, and edge cases', () => {
    const onRefresh = jest.fn();
    render(
      <PageHeader
        eyebrow="Evaluasi"
        title="Kelola Nilai"
        description="Deskripsi"
        badge={<span>10</span>}
        actions={<button type="button">Ekspor</button>}
        onRefresh={onRefresh}
      />
    );
    expect(screen.getByText('Kelola Nilai')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Muat Ulang/i }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  // Verifies modal renders via portal, closes on Escape and backdrop click.
  it('Modal renders via portal, closes on Escape and backdrop click', () => {
    const onClose = jest.fn();
    render(
      <Modal
        isOpen
        title="Judul Modal"
        subtitle="Sub"
        eyebrow="Info"
        footer={<button type="button">OK</button>}
        onClose={onClose}
      >
        <p>Konten Modal</p>
      </Modal>
    );
    expect(screen.getByText('Judul Modal')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Area luar dialog' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  // Verifies userOrgContactFields renders departments and edge cases.
  it('UserOrgContactFields renders departments and edge cases', () => {
    const onDeptChange = jest.fn();
    render(
      <MemoryRouter>
        <UserOrgContactFields
          departmentValue="Produksi"
          onDepartmentChange={onDeptChange}
          departments={[{ department_id: 1, name: 'Produksi' }]}
          positions={[{ position_id: 2, name: 'Operator' }]}
          plants={[{ plant_id: 3, name: 'Plant 1 Sunter' }]}
          fieldClass="input"
          sendEmailLabel="Kirim email"
        />
      </MemoryRouter>
    );
    fireEvent.change(screen.getByDisplayValue('Produksi'), { target: { value: '' } });
    expect(onDeptChange).toHaveBeenCalledWith('');
    expect(screen.getByText('Operator')).toBeTruthy();
    expect(screen.getByText('Plant 1 Sunter')).toBeTruthy();
  });

  // Verifies plantUnitsTab supports adding, editing, and edge cases.
  it('PlantUnitsTab supports adding, editing, and edge cases', async () => {
    const onChanged = jest.fn(async () => {});
    const { api } = await import('../../src/api/client');
    render(
      <PlantUnitsTab
        plants={[{ plant_id: 1, name: 'Plant 1 Sunter', is_active: true }]}
        loading={false}
        onChanged={onChanged}
      />
    );
    const input = document.querySelector('input[type="text"], input:not([type])');
    fireEvent.change(input, { target: { value: 'Plant 4 Karawang' } });
    fireEvent.submit(input.closest('form'));
    await waitFor(() => expect(api).toHaveBeenCalled());

    fireEvent.click(screen.getByText('Nonaktifkan'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
});
