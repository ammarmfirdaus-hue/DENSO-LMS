'use strict';

describe('student-sync service', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  function setup({ syncEnabled = 'true', lockAcquired = 1, mysqlQueryFn, mssqlQueryFn } = {}) {
    const conn = {
      query: jest.fn(async (sqlText, params) => {
        if (sqlText.includes('GET_LOCK')) return [[{ acquired: lockAcquired }]];
        if (sqlText.includes('RELEASE_LOCK')) return [[{ released: 1 }]];
        return mysqlQueryFn ? mysqlQueryFn(sqlText, params) : [[]];
      }),
      execute: jest.fn(async (sqlText, params) =>
        mysqlQueryFn ? mysqlQueryFn(sqlText, params) : [{ affectedRows: 1, insertId: 10 }]
      ),
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
    };
    const mysqlPool = {
      query: conn.query,
      execute: conn.execute,
      getConnection: jest.fn(async () => conn),
      end: jest.fn(async () => {}),
    };
    const mssqlPool = {
      request() {
        const inputs = {};
        const req = {
          input(name, _type, val) {
            inputs[name] = val;
            return req;
          },
          async query(text) {
            return mssqlQueryFn ? mssqlQueryFn(text, inputs) : { recordset: [] };
          },
        };
        return req;
      },
    };

    jest.doMock('mysql2/promise', () => ({
      createPool: jest.fn(() => mysqlPool),
      createConnection: jest.fn(async () => ({ ...conn, end: jest.fn(async () => {}) })),
    }));
    jest.doMock('../../src/config/database', () => ({
      pool: mssqlPool,
      sql: {
        BigInt: 'BigInt',
        VarChar: () => 'VarChar',
        TinyInt: 'TinyInt',
        DateTime2: 'DateTime2',
        Decimal: () => 'Decimal',
      },
    }));
    jest.doMock('../../src/config/env', () => ({
      STUDENT_SYNC_ENABLED: syncEnabled,
      STUDENT_SYNC_INTERVAL_MS: 60_000,
      STUDENT_PUBLIC_API_URL: 'https://api.denso.local/',
    }));
    jest.doMock('../../src/config/student-db', () => ({
      buildStudentDbConfig: () => ({ host: 'localhost' }),
    }));
    jest.doMock('../../src/services/system-settings', () => ({
      getApiBaseUrl: () => 'https://api.denso.local///',
    }));

    return { svc: require('../../src/services/student-sync'), conn, mysqlPool };
  }

  test('resolveStudentThumbnailUrl normalizes relative and absolute paths', () => {
    const { svc } = setup();
    expect(svc.resolveStudentThumbnailUrl('', 'https://api.test/')).toBeNull();
    expect(svc.resolveStudentThumbnailUrl('https://cdn.test/a.png', 'https://api.test')).toBe('https://cdn.test/a.png');
    expect(svc.resolveStudentThumbnailUrl('uploads/a.png', 'https://api.test///')).toBe(
      'https://api.test/uploads/a.png'
    );
    expect(svc.resolveStudentThumbnailUrl('/uploads/b.png', 'https://api.test/')).toBe(
      'https://api.test/uploads/b.png'
    );
  });

  test('runs full bidirectional sync, grade push, material delete, and org unit sync', async () => {
    const now = new Date('2026-12-30T10:00:00Z');
    const { svc, conn } = setup({
      mssqlQueryFn: (text) => {
        if (text.includes('FROM dbo.courses') && !text.includes('JOIN')) {
          return {
            recordset: [
              {
                course_id: 1,
                course_code: 'DX-1',
                title: 'ISO',
                description: 'D',
                category: 'Wajib',
                target_division: 'QC',
                enrollment_scope: 'all',
                thumbnail_path: 'img/iso.png',
                validity_days: 365,
                status: 'active',
                review_status: 'published',
                updated_at: now,
              },
              {
                course_id: 2,
                course_code: 'DX-2',
                title: 'Lean',
                description: '',
                category: 'Pilihan',
                target_division: null,
                enrollment_scope: 'specific',
                thumbnail_path: null,
                validity_days: null,
                status: 'active',
                review_status: 'published',
                updated_at: now,
              },
            ],
          };
        }
        if (text.includes('FROM dbo.course_prerequisites')) {
          return { recordset: [{ course_code: 'DX-2', prereq_code: 'DX-1' }] };
        }
        if (text.includes('FROM dbo.course_target_students')) {
          return { recordset: [{ student_npk: '400001' }] };
        }
        if (text.includes('FROM dbo.course_sessions s') && !text.includes('course_materials')) {
          return {
            recordset: [
              {
                source_session_id: 11,
                title: 'Sesi 1',
                session_category: 'modul',
                sort_order: 1,
                status: 'active',
                course_code: 'DX-1',
              },
            ],
          };
        }
        if (text.includes('FROM dbo.course_sessions s') && text.includes('course_materials')) {
          return {
            recordset: [
              {
                source_session_id: 11,
                course_code: 'DX-1',
                source_material_id: 101,
                material_title: 'Video',
                material_type: 'video',
                min_read_minutes: 3,
                content: 'C',
                file_path: '/f.mp4',
                hls_manifest_path: '/hls/1.m3u8',
                material_sort: 1,
              },
            ],
          };
        }
        if (text.includes('FROM dbo.student_progress_snapshots')) {
          return {
            recordset: [
              { student_npk: '400001', course_code: 'DX-1', score: 90, grade_feedback: 'OK', graded_at: now },
            ],
          };
        }
        if (text.includes('FROM dbo.departments'))
          return { recordset: [{ department_id: 1, name: 'QC', is_active: 1 }] };
        if (text.includes('FROM dbo.positions'))
          return { recordset: [{ position_id: 1, name: 'Operator', is_active: 1, dept_name: 'QC' }] };
        if (text.includes('dbo.plants')) return { recordset: [{ plant_id: 1, name: 'Plant 1', is_active: 1 }] };
        return { recordset: [] };
      },
      mysqlQueryFn: (text) => {
        if (text.includes('SELECT course_id,course_code'))
          return [
            [
              { course_id: 10, course_code: 'DX-1' },
              { course_id: 20, course_code: 'DX-2' },
            ],
          ];
        if (text.includes('SELECT course_id, prerequisite_course_id'))
          return [[{ course_id: 99, prerequisite_course_id: 88 }]];
        if (text.includes('SELECT session_id,source_session_id')) return [[{ session_id: 110, source_session_id: 11 }]];
        if (text.includes('SELECT source_material_id FROM course_materials WHERE source_material_id IS NOT NULL'))
          return [[{ source_material_id: 999 }]];
        if (text.includes('FROM course_enrollments e JOIN student_accounts'))
          return [
            [
              {
                student_npk: '400001',
                course_code: 'DX-1',
                progress: 80,
                enrollment_status: 'active',
                quiz_score: 85,
                updated_at: now,
              },
            ],
          ];
        if (text.includes("SHOW TABLES LIKE 'plants'")) return [[{ 'Tables_in_db (plants)': 'plants' }]];
        if (text.startsWith('SELECT session_id FROM course_sessions WHERE source_session_id')) return [[]];
        if (text.startsWith('SELECT material_id FROM course_materials WHERE source_material_id')) return [[]];
        return [{ affectedRows: 1, insertId: 1 }];
      },
    });

    const stop = await svc.startStudentSync();
    expect(svc.getStudentSyncStatus().running).toBe(true);
    expect(svc.getStudentSyncStatus().lastSyncError).toBeNull();
    expect(await svc.syncStudentNow()).toBe(true);
    expect(await svc.syncStudentGradeNow('400001', 'DX-1')).toBe(true);
    expect(await svc.deleteStudentMaterial(101)).toBe(true);
    expect(await svc.syncOrgUnitsToStudent()).toBe(true);
    expect(conn.commit).toHaveBeenCalled();

    await stop();
    expect(svc.getStudentSyncStatus().running).toBe(false);
  });

  test('skips sync gracefully when lock is busy or pool is uninitialized', async () => {
    const { svc } = setup({ syncEnabled: 'false', lockAcquired: 0 });
    expect(await svc.deleteStudentMaterial(1)).toBe(false);
    expect(await svc.syncOrgUnitsToStudent()).toBe(false);
    expect(await svc.syncStudentGradeNow('400001', 'DX-1')).toBe(false);

    const stop = await svc.startStudentSync();
    expect(await svc.syncStudentNow()).toBe(true);
    await stop();
  });
});
