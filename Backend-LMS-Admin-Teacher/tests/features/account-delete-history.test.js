const { describe, expect, test } = require('@jest/globals');

jest.mock('../../src/services/media/avatar', () => ({
  deleteAccountAvatar: jest.fn(async () => {}),
}));

const { deleteAccountAvatar } = require('../../src/services/media/avatar');
const {
  preserveAndDeleteStudentAccount,
  snapshotEmployeeBeforeDelete,
  reattachOrphanedStudentHistory,
} = require('../../src/services/account-delete');

describe('services/account-delete preserves history on permanent account deletion', () => {
  test('preserveAndDeleteStudentAccount cleans empty scaffolding, snapshots history, deletes student row, and cleans MSSQL targets', async () => {
    const mysqlExecuted = [];
    const mockConn = {
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
      execute: jest.fn(async (sqlText, params) => {
        mysqlExecuted.push({ sql: String(sqlText).replace(/\s+/g, ' ').trim(), params });
        if (String(sqlText).includes('SELECT student_id, npk, fullname')) {
          return [
            [
              {
                student_id: 99,
                npk: 'LOAD-2000',
                fullname: 'Load Test Student 2000',
                department: 'Production',
                position_name: 'Operator',
                avatar_path: '/uploads/avatars/student/load2000.webp',
              },
            ],
          ];
        }
        if (String(sqlText).includes('UPDATE course_quiz_attempts')) {
          return [{ affectedRows: 2 }];
        }
        return [{ affectedRows: 1 }];
      }),
    };
    const mockStudentPool = {
      getConnection: jest.fn(async () => mockConn),
    };
    const mssqlQueries = [];
    const mockMssqlPool = {
      request: () => {
        const inputs = {};
        const req = {
          input: (k, _t, v) => {
            inputs[k] = v;
            return req;
          },
          query: async (q) => {
            mssqlQueries.push({ sql: String(q).replace(/\s+/g, ' ').trim(), inputs });
            return { recordset: [] };
          },
        };
        return req;
      },
    };

    const result = await preserveAndDeleteStudentAccount('LOAD-2000', {
      studentPool: mockStudentPool,
      mssqlPool: mockMssqlPool,
    });

    expect(result).toEqual({ deleted: true, preservedCount: 5 });
    expect(mockConn.beginTransaction).toHaveBeenCalledTimes(1);
    expect(mockConn.commit).toHaveBeenCalledTimes(1);
    expect(mockConn.release).toHaveBeenCalledTimes(1);

    const sqlList = mysqlExecuted.map((x) => x.sql);
    expect(sqlList.some((s) => s.includes('DELETE FROM course_enrollments'))).toBe(true);
    expect(sqlList.some((s) => s.includes('UPDATE course_enrollments SET student_npk=COALESCE(student_npk, ?)'))).toBe(
      true
    );
    expect(
      sqlList.some((s) => s.includes('UPDATE course_quiz_attempts SET student_npk=COALESCE(student_npk, ?)'))
    ).toBe(true);
    expect(sqlList.some((s) => s.includes('UPDATE activity_logs SET student_npk=COALESCE(student_npk, ?)'))).toBe(true);
    expect(sqlList.some((s) => s === 'DELETE FROM student_accounts WHERE student_id=?')).toBe(true);

    expect(mssqlQueries).toHaveLength(1);
    expect(mssqlQueries[0].inputs.npk).toBe('LOAD-2000');
    expect(mssqlQueries[0].inputs.name).toBe('Load Test Student 2000');
    expect(mssqlQueries[0].sql).toContain('UPDATE dbo.student_progress_snapshots');
    expect(mssqlQueries[0].sql).toContain('DELETE FROM dbo.course_target_students WHERE student_npk = @npk');
    expect(deleteAccountAvatar).toHaveBeenCalledWith({ npk: 'LOAD-2000', isStudent: true });
  });

  test('preserveAndDeleteStudentAccount rolls back and returns false when student is missing', async () => {
    const mockConn = {
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
      execute: jest.fn(async () => [[]]),
    };
    const res = await preserveAndDeleteStudentAccount('MISSING-1', {
      studentPool: { getConnection: async () => mockConn },
    });
    expect(res).toBe(false);
    expect(mockConn.rollback).toHaveBeenCalledTimes(1);
    expect(mockConn.commit).not.toHaveBeenCalled();
  });

  test('snapshotEmployeeBeforeDelete stamps author, trainer, reviewer, grader, and log names', async () => {
    const captured = [];
    const fakePool = {
      request: () => {
        const inputs = {};
        const req = {
          input: (k, _t, v) => {
            inputs[k] = v;
            return req;
          },
          query: async (q) => {
            captured.push({ sql: String(q).replace(/\s+/g, ' ').trim(), inputs });
            return { recordset: [] };
          },
        };
        return req;
      },
    };

    await snapshotEmployeeBeforeDelete(fakePool, '300099', 'Raka Pratama');
    expect(captured).toHaveLength(1);
    expect(captured[0].inputs.npk).toBe('300099');
    expect(captured[0].inputs.fallbackName).toBe('Raka Pratama');
    expect(captured[0].sql).toContain('UPDATE dbo.courses SET created_by_name');
    expect(captured[0].sql).toContain('UPDATE dbo.material_submissions SET submitter_name');
    expect(captured[0].sql).toContain('UPDATE dbo.student_progress_snapshots SET graded_by_name');
    expect(captured[0].sql).toContain('UPDATE dbo.activity_logs SET employee_name');
  });

  test('reattachOrphanedStudentHistory reconnects detached historical rows when an NPK returns', async () => {
    const executed = [];
    const fakeConn = {
      execute: async (q, params) => {
        executed.push({ sql: String(q).replace(/\s+/g, ' ').trim(), params });
        return [{ affectedRows: 2 }];
      },
    };
    const res = await reattachOrphanedStudentHistory(fakeConn, 777, 'LOAD-2000');
    expect(res).toEqual({ reattached: 10 });
    expect(executed).toHaveLength(5);
    expect(executed.every((item) => item.params[0] === 777 && item.params[1] === 'LOAD-2000')).toBe(true);
    expect(executed.some((item) => item.sql.includes('UPDATE IGNORE course_enrollments SET student_id = ?'))).toBe(
      true
    );
    expect(executed.some((item) => item.sql.includes('UPDATE course_quiz_attempts SET student_id = ?'))).toBe(true);
  });
});
