import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

jest.mock('../../src/api/client', () => ({
  api: jest.fn(),
  fetchApi: jest.fn(),
  MEDIA_URL: 'http://127.0.0.1:3001'
}));

jest.mock('../../src/utils/org-units', () => ({
  useOrgUnits: () => ({
    departments: [{ department_id: 1, name: 'IT' }],
    positions: [{ position_id: 2, name: 'Engineer' }],
    plants: [{ plant_id: 3, name: 'Bekasi' }]
  })
}));

jest.mock('../../src/utils/alert', () => ({
  __esModule: true,
  default: {
    success: jest.fn(async () => ({})),
    error: jest.fn(async () => ({})),
    warning: jest.fn(async () => ({})),
    confirm: jest.fn(async () => true)
  }
}));

const { api } = require('../../src/api/client');
const CreateUserPage = require('../../src/features/users/CreateUserPage').default;
const showAlert = require('../../src/utils/alert').default;

function renderCreateUser(user = { employee_npk: '100001', role: 'admin', permissions: ['users.manage'] }) {
  return render(
    <MemoryRouter initialEntries={['/users/create']}>
      <Routes>
        <Route
          path="/users/create"
          element={
            <div data-testid="outlet-host">
              <CreateUserPage />
            </div>
          }
        />
        <Route path="/users" element={<div data-testid="users-list-page">Daftar Users</div>} />
      </Routes>
    </MemoryRouter>
  );
}

// Wrap Outlet context properly via a parent Route
const routerDom = require('react-router-dom');
function renderWithOutlet(user = { employee_npk: '100001', role: 'admin', permissions: ['users.manage'] }) {
  function Layout() {
    return <routerDom.Outlet context={user} />;
  }
  return render(
    <MemoryRouter initialEntries={['/users/create']}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/users/create" element={<CreateUserPage />} />
          <Route path="/users" element={<div data-testid="users-list-page">Daftar Users</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('CreateUserPage bulk import and single creation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    api.mockResolvedValue({ ok: true });
  });

  // Redirects non-admin users back to /users.
  test('redirects non-admin users back to /users', () => {
    renderWithOutlet({ employee_npk: '300001', role: 'teacher', permissions: [] });
    expect(screen.getByTestId('users-list-page')).toBeTruthy();
  });

  // Verifies reads CSV import, reports invalid rows, and edge cases.
  test('reads CSV import, reports invalid rows, and edge cases', async () => {
    renderWithOutlet();

    const csvText = [
      'npk,fullname,email,password,role,department,position,phoneNumber,birthPlace,birthDate,plant,sendEmail',
      'STU01,Andi Wijaya,andi@denso.test,Password12345!,student,IT,Engineer,08111,Jakarta,2000-01-01,Bekasi,Tidak',
      'REV01,Rina Reviewer,rina@denso.test,Password12345!,reviewer,IT,Engineer,08222,Bekasi,2000-02-02,Bekasi,Tidak',
      'ADM01,Bima Admin,bima@denso.test,Password12345!,admin,IT,Engineer,08333,Bekasi,2000-03-03,Bekasi,Ya',
      ',Baris Salah,bad-email,123,student,IT,Engineer,08000,Bekasi,2000-01-01,Bekasi,Tidak'
    ].join('\n');

    const input = document.querySelector('input[type="file"][accept*=".csv"]');
    await act(async () => {
      fireEvent.change(input, { target: { files: [{ name: 'users.csv', text: async () => csvText }] } });
    });

    expect(await screen.findByText(/4 baris · 3 valid/i)).toBeTruthy();
    const importBtn = screen.getByRole('button', { name: /Impor 3 Pengguna/i });
    await act(async () => {
      fireEvent.click(importBtn);
    });

    await waitFor(() => expect(showAlert.success).toHaveBeenCalledWith('Impor Masuk Antrean', expect.stringContaining('1 baris dilewati')));
    expect(api).toHaveBeenCalledWith('/jobs/users', expect.objectContaining({ method: 'POST' }));
    const [, jobsCall] = api.mock.calls.find(([url]) => url === '/jobs/users');
    const parsedBody = JSON.parse(jobsCall.body);
    expect(parsedBody.items).toHaveLength(3);
    expect(parsedBody.items.map((item) => item.npk)).toEqual(['STU01', 'REV01', 'ADM01']);
  });

  // Verifies downloads Excel template and creates single user with error.
  test('downloads Excel template and creates single user with error', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:users');
    URL.revokeObjectURL = jest.fn();
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      renderWithOutlet();
      fireEvent.click(screen.getByRole('button', { name: /Unduh template Excel/i }));
      expect(clickSpy).toHaveBeenCalled();

      // Test single user creation failure path
      api.mockRejectedValueOnce(new Error('NPK sudah terdaftar'));
      fireEvent.change(screen.getByPlaceholderText(/DLS-EMP-001/i), { target: { value: '888001' } });
      fireEvent.change(screen.getByPlaceholderText(/Nama pengguna/i), { target: { value: 'Tester Satu' } });
      fireEvent.change(screen.getByPlaceholderText(/nama@perusahaan\.com/i), { target: { value: 'tester@denso.co.id' } });
      const passwordInput = document.querySelector('input[name="password"]');
      if (passwordInput) fireEvent.change(passwordInput, { target: { value: 'StrongPass123!' } });

      await act(async () => {
        fireEvent.submit(document.querySelector('form'));
      });

      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('NPK sudah terdaftar'));
      expect(showAlert.error).toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
