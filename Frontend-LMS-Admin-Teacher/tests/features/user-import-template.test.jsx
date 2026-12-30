import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  buildUserImportTemplateXlsx,
  downloadUserImportTemplate,
  parseUserImportFile,
} from '../../src/features/users/utils/user-import-template';
import { UserCreateModals } from '../../src/features/users/components/users-page/UserCreateModals';
import { readXlsxWorkbookMatrices } from '../../src/features/quizzes/utils/quiz-excel';

describe('user-import-template and UserCreateModals bulk import', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Builds valid XLSX bytes with 3 sheets and triggers browser.
  test('builds valid XLSX bytes with 3 sheets and triggers browser', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:mock-xlsx');
    URL.revokeObjectURL = jest.fn();
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      const bytes = buildUserImportTemplateXlsx({
        departments: ['IT', 'HRD'],
        positions: ['Engineer'],
        plants: ['Bekasi'],
      });
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(bytes.length).toBeGreaterThan(200);

      const matrices = await readXlsxWorkbookMatrices({ arrayBuffer: async () => bytes.buffer });
      expect(matrices).toHaveLength(3);
      expect(matrices[0][0]).toContain('NPK *');
      // Includes 1 valid sample row right below the header.
      expect(matrices[0]).toHaveLength(2);
      const parsed = await parseUserImportFile(
        { name: 'template-import-pengguna.xlsx', arrayBuffer: async () => bytes.buffer },
        {
          departments: [{ name: 'IT' }, { name: 'HRD' }],
          positions: [{ name: 'Engineer' }],
          plants: [{ name: 'Bekasi' }],
        }
      );
      expect(parsed).toHaveLength(1);
      expect(parsed[0].issue).toBe('');
      expect(parsed[0].npk).toBe('001234');
      expect(parsed[0].phoneNumber).toBe('081234567890');
      expect(parsed[0].department).toBe('IT');

      downloadUserImportTemplate({ departments: ['IT'], positions: ['Staff'], plants: ['Bekasi'] });
      expect(clickSpy).toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  // validates CSV user rows and triggers onImportUsers callback.
  test('validates CSV user rows and triggers onImportUsers callback', async () => {
    const onImportUsers = jest.fn(async () => {});

    render(
      <UserCreateModals
        showCreateUserModal
        setShowCreateUserModal={jest.fn()}
        createUserRole="student"
        setCreateUserRole={jest.fn()}
        createUserDept=""
        setCreateUserDept={jest.fn()}
        showCreateReviewerModal={false}
        setShowCreateReviewerModal={jest.fn()}
        createReviewerDept=""
        setCreateReviewerDept={jest.fn()}
        departments={[{ department_id: 1, name: 'IT' }]}
        getPositionsForDepartment={() => ['Staff']}
        positions={[{ position_id: 1, name: 'Staff' }]}
        plants={[{ plant_id: 1, name: 'Bekasi' }]}
        busy={false}
        onCreateUser={jest.fn()}
        onImportUsers={onImportUsers}
        onCreateReviewer={jest.fn()}
      />
    );

    const csvText = [
      'npk,fullname,email,password,role,department,position,phoneNumber,birthPlace,birthDate,plant,sendEmail',
      'STU99,Budi Santoso,budi@denso.test,Password12345!,student,IT,Staff,08123,Jakarta,36526,Bekasi,Ya',
    ].join('\n');
    const csvFile = {
      name: 'users.csv',
      text: async () => csvText,
    };

    const fileInput = document.querySelector('input[accept*=".csv"]');
    expect(fileInput).toBeTruthy();

    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    const submitImportBtn = await screen.findByRole('button', { name: /Impor 1 Pengguna/i });
    fireEvent.click(submitImportBtn);

    await waitFor(() => expect(onImportUsers).toHaveBeenCalledTimes(1));
    expect(onImportUsers.mock.calls[0][0][0]).toMatchObject({
      npk: 'STU99',
      role: 'student',
      birthDate: '2000-01-01',
      sendEmail: true,
    });
  });
});
