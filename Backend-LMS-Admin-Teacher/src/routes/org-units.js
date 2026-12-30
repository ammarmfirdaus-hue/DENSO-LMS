const express = require('express');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { syncOrgUnitsToStudent } = require('../services/student-sync');

const router = express.Router();
const USERS_MANAGE_PERM = 'users.manage';

function cleanName(value) {
  return String(value || '')
    .trim()
    .replaceAll(/\s+/g, ' ');
}

function parseOptionalInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function serializeUnit(row) {
  return { ...row, is_active: Boolean(row.is_active) };
}

function validateUnitName(name, maxLen, label) {
  if (!name || name.length > maxLen) {
    return `${label} wajib diisi (maks. ${maxLen} karakter).`;
  }
  return null;
}

async function propagateEmployeeFieldRename(column, oldName, newName, maxLen, unitId) {
  if (newName === oldName) return;
  await pool
    .request()
    .input('oldName', sql.NVarChar(maxLen), oldName)
    .input('newName', sql.NVarChar(maxLen), newName)
    .query(`UPDATE dbo.employee_accounts SET ${column}=@newName WHERE ${column}=@oldName`);
  if (column === 'department' && unitId) {
    await pool
      .request()
      .input('id', sql.Int, unitId)
      .input('newName', sql.NVarChar(maxLen), newName)
      .query(`UPDATE dbo.courses SET target_division=@newName WHERE target_department_id=@id`);
  }
}

// Shared DELETE handler for departments, positions, and plants.
function buildDeleteHandler({ table, idColumn, invalidMsg, notFoundMsg }) {
  return async (req, res, next) => {
    try {
      const id = parseOptionalInt(req.params.id);
      if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: invalidMsg } });
      const del = await pool
        .request()
        .input('id', sql.Int, id)
        .query(`DELETE FROM dbo.${table} OUTPUT DELETED.${idColumn} WHERE ${idColumn}=@id`);
      if (!del.recordset.length) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: notFoundMsg } });
      }
      await syncOrgUnitsToStudent().catch(() => {});
      return res.json({ deleted: true });
    } catch (error) {
      return next(error);
    }
  };
}

// Registers modular create/update/delete endpoints for simple named master tables (departments, plants).
function registerSimpleUnitRoutes({
  routePath,
  responseKey,
  table,
  idColumn,
  employeeColumn,
  maxLen,
  label,
  dupCode,
  dupCreateMsg,
  dupUpdateMsg,
  invalidIdMsg,
  notFoundMsg,
}) {
  router.post(routePath, authenticate, requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    try {
      const name = cleanName(req.body?.name);
      const errMsg = validateUnitName(name, maxLen, label);
      if (errMsg) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: errMsg } });

      const dup = await pool
        .request()
        .input('name', sql.NVarChar(maxLen), name)
        .query(`SELECT ${idColumn} FROM dbo.${table} WHERE name=@name`);
      if (dup.recordset.length) return res.status(409).json({ error: { code: dupCode, message: dupCreateMsg } });

      const inserted = await pool
        .request()
        .input('name', sql.NVarChar(maxLen), name)
        .query(`INSERT INTO dbo.${table} (name, is_active) OUTPUT INSERTED.* VALUES (@name, 1)`);
      await syncOrgUnitsToStudent().catch(() => {});
      return res.status(201).json({ [responseKey]: serializeUnit(inserted.recordset[0]) });
    } catch (error) {
      return next(error);
    }
  });

  router.patch(`${routePath}/:id`, authenticate, requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    try {
      const id = parseOptionalInt(req.params.id);
      if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: invalidIdMsg } });

      const existing = await pool
        .request()
        .input('id', sql.Int, id)
        .query(`SELECT * FROM dbo.${table} WHERE ${idColumn}=@id`);
      if (!existing.recordset.length)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: notFoundMsg } });

      const current = existing.recordset[0];
      const name = req.body?.name !== undefined ? cleanName(req.body.name) : current.name;
      const currentActive = current.is_active ? 1 : 0;
      const isActive = req.body?.is_active !== undefined ? Number(Boolean(req.body.is_active)) : currentActive;
      const errMsg = validateUnitName(name, maxLen, label);
      if (errMsg) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: errMsg } });

      const dup = await pool
        .request()
        .input('id', sql.Int, id)
        .input('name', sql.NVarChar(maxLen), name)
        .query(`SELECT ${idColumn} FROM dbo.${table} WHERE name=@name AND ${idColumn}<>@id`);
      if (dup.recordset.length) return res.status(409).json({ error: { code: dupCode, message: dupUpdateMsg } });

      const updated = await pool
        .request()
        .input('id', sql.Int, id)
        .input('name', sql.NVarChar(maxLen), name)
        .input('is_active', sql.Bit, isActive)
        .query(
          `UPDATE dbo.${table} SET name=@name, is_active=@is_active, updated_at=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE ${idColumn}=@id`
        );

      await propagateEmployeeFieldRename(employeeColumn, current.name, name, maxLen, id);
      await syncOrgUnitsToStudent().catch(() => {});
      return res.json({ [responseKey]: serializeUnit(updated.recordset[0]) });
    } catch (error) {
      return next(error);
    }
  });

  router.delete(
    `${routePath}/:id`,
    authenticate,
    requirePermission(USERS_MANAGE_PERM),
    buildDeleteHandler({
      table,
      idColumn,
      invalidMsg: invalidIdMsg,
      notFoundMsg,
    })
  );
}

// List departments, positions & plants (authenticated users for dropdowns; includeInactive=1 for Admin CRUD)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === '1' || req.query.includeInactive === 'true';
    const deptFilter = includeInactive ? '' : 'WHERE is_active = 1';
    const posFilter = includeInactive ? '' : 'WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)';
    const plantFilter = includeInactive ? '' : 'WHERE is_active = 1';

    const [deptRes, posRes, plantRes] = await Promise.all([
      pool
        .request()
        .query(
          `SELECT department_id, name, is_active, created_at, updated_at FROM dbo.departments ${deptFilter} ORDER BY created_at DESC, department_id DESC`
        ),
      pool.request()
        .query(`SELECT p.position_id, p.department_id, d.name AS department_name, p.name, p.is_active, p.created_at, p.updated_at
        FROM dbo.positions p
        LEFT JOIN dbo.departments d ON d.department_id = p.department_id
        ${posFilter}
        ORDER BY p.created_at DESC, p.position_id DESC`),
      pool.request().query(`IF OBJECT_ID(N'dbo.plants', N'U') IS NOT NULL
        SELECT plant_id, name, is_active, created_at, updated_at FROM dbo.plants ${plantFilter} ORDER BY name ASC
      ELSE
        SELECT TOP 0 CAST(0 AS INT) AS plant_id, CAST('' AS NVARCHAR(80)) AS name, CAST(1 AS BIT) AS is_active, SYSUTCDATETIME() AS created_at, SYSUTCDATETIME() AS updated_at`),
    ]);

    return res.json({
      departments: deptRes.recordset.map(serializeUnit),
      positions: posRes.recordset.map(serializeUnit),
      plants: plantRes.recordset.map(serializeUnit),
    });
  } catch (error) {
    return next(error);
  }
});

registerSimpleUnitRoutes({
  routePath: '/departments',
  responseKey: 'department',
  table: 'departments',
  idColumn: 'department_id',
  employeeColumn: 'department',
  maxLen: 120,
  label: 'Nama departemen',
  dupCode: 'DUPLICATE_DEPARTMENT',
  dupCreateMsg: 'Departemen tersebut sudah terdaftar.',
  dupUpdateMsg: 'Nama departemen sudah digunakan.',
  invalidIdMsg: 'ID departemen tidak valid.',
  notFoundMsg: 'Departemen tidak ditemukan.',
});

registerSimpleUnitRoutes({
  routePath: '/plants',
  responseKey: 'plant',
  table: 'plants',
  idColumn: 'plant_id',
  employeeColumn: 'plant',
  maxLen: 80,
  label: 'Nama penempatan plant',
  dupCode: 'DUPLICATE_PLANT',
  dupCreateMsg: 'Penempatan plant tersebut sudah terdaftar.',
  dupUpdateMsg: 'Nama penempatan plant sudah digunakan.',
  invalidIdMsg: 'ID plant tidak valid.',
  notFoundMsg: 'Penempatan plant tidak ditemukan.',
});

// Create position (scoped optionally to a department)
router.post('/positions', authenticate, requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
  try {
    const name = cleanName(req.body?.name);
    const departmentId = parseOptionalInt(req.body?.department_id);
    const errMsg = validateUnitName(name, 120, 'Nama jabatan/posisi');
    if (errMsg) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: errMsg } });

    const dup = await pool
      .request()
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query('SELECT position_id FROM dbo.positions WHERE name=@name AND ISNULL(department_id, 0)=ISNULL(@deptId, 0)');
    if (dup.recordset.length) {
      return res.status(409).json({
        error: { code: 'DUPLICATE_POSITION', message: 'Jabatan/posisi tersebut sudah ada pada departemen ini.' },
      });
    }
    const inserted = await pool
      .request()
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query('INSERT INTO dbo.positions (department_id, name, is_active) OUTPUT INSERTED.* VALUES (@deptId, @name, 1)');
    await syncOrgUnitsToStudent().catch(() => {});
    return res.status(201).json({ position: serializeUnit(inserted.recordset[0]) });
  } catch (error) {
    return next(error);
  }
});

// Update position
router.patch('/positions/:id', authenticate, requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
  try {
    const id = parseOptionalInt(req.params.id);
    if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'ID jabatan tidak valid.' } });

    const existing = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM dbo.positions WHERE position_id=@id');
    if (!existing.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jabatan/posisi tidak ditemukan.' } });
    }
    const current = existing.recordset[0];
    const name = req.body?.name !== undefined ? cleanName(req.body.name) : current.name;
    const departmentId =
      req.body?.department_id !== undefined ? parseOptionalInt(req.body.department_id) : current.department_id;
    const currentActive = current.is_active ? 1 : 0;
    const isActive = req.body?.is_active !== undefined ? Number(Boolean(req.body.is_active)) : currentActive;
    const errMsg = validateUnitName(name, 120, 'Nama jabatan/posisi');
    if (errMsg) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: errMsg } });

    const dup = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query(
        'SELECT position_id FROM dbo.positions WHERE name=@name AND ISNULL(department_id, 0)=ISNULL(@deptId, 0) AND position_id<>@id'
      );
    if (dup.recordset.length) {
      return res.status(409).json({
        error: { code: 'DUPLICATE_POSITION', message: 'Jabatan/posisi tersebut sudah ada pada departemen ini.' },
      });
    }

    const updated = await pool
      .request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .input('is_active', sql.Bit, isActive)
      .query(
        'UPDATE dbo.positions SET department_id=@deptId, name=@name, is_active=@is_active, updated_at=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE position_id=@id'
      );

    await propagateEmployeeFieldRename('position', current.name, name, 120);
    await syncOrgUnitsToStudent().catch(() => {});
    return res.json({ position: serializeUnit(updated.recordset[0]) });
  } catch (error) {
    return next(error);
  }
});

router.delete(
  '/positions/:id',
  authenticate,
  requirePermission(USERS_MANAGE_PERM),
  buildDeleteHandler({
    table: 'positions',
    idColumn: 'position_id',
    invalidMsg: 'ID jabatan tidak valid.',
    notFoundMsg: 'Jabatan/posisi tidak ditemukan.',
  })
);

module.exports = router;
