const express = require('express');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { syncOrgUnitsToStudent } = require('../services/student-sync');

const router = express.Router();

function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function parseOptionalInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// List departments & positions (authenticated users for dropdowns; includeInactive=1 for Admin CRUD)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === '1' || req.query.includeInactive === 'true';
    const deptFilter = includeInactive ? '' : 'WHERE is_active = 1';
    const posFilter = includeInactive ? '' : 'WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)';

    const [deptRes, posRes] = await Promise.all([
      pool.request().query(`SELECT department_id, name, is_active, created_at, updated_at FROM dbo.departments ${deptFilter} ORDER BY created_at DESC, department_id DESC`),
      pool.request().query(`SELECT p.position_id, p.department_id, d.name AS department_name, p.name, p.is_active, p.created_at, p.updated_at
        FROM dbo.positions p
        LEFT JOIN dbo.departments d ON d.department_id = p.department_id
        ${posFilter}
        ORDER BY p.created_at DESC, p.position_id DESC`)
    ]);

    res.json({
      departments: deptRes.recordset.map((d) => ({ ...d, is_active: Boolean(d.is_active) })),
      positions: posRes.recordset.map((p) => ({ ...p, is_active: Boolean(p.is_active) }))
    });
  } catch (error) {
    next(error);
  }
});

// Create department
router.post('/departments', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const name = cleanName(req.body?.name);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nama departemen wajib diisi (maks. 120 karakter).' } });
    }
    const dup = await pool.request().input('name', sql.NVarChar(120), name).query('SELECT department_id FROM dbo.departments WHERE name=@name');
    if (dup.recordset.length) {
      return res.status(409).json({ error: { code: 'DUPLICATE_DEPARTMENT', message: 'Departemen tersebut sudah terdaftar.' } });
    }
    const inserted = await pool.request()
      .input('name', sql.NVarChar(120), name)
      .query('INSERT INTO dbo.departments (name, is_active) OUTPUT INSERTED.* VALUES (@name, 1)');
    await syncOrgUnitsToStudent().catch(() => {});
    const row = inserted.recordset[0];
    res.status(201).json({ department: { ...row, is_active: Boolean(row.is_active) } });
  } catch (error) {
    next(error);
  }
});

// Update department
router.patch('/departments/:id', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = parseOptionalInt(req.params.id);
    if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'ID departemen tidak valid.' } });

    const existing = await pool.request().input('id', sql.Int, id).query('SELECT * FROM dbo.departments WHERE department_id=@id');
    if (!existing.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Departemen tidak ditemukan.' } });
    }
    const current = existing.recordset[0];
    const name = req.body?.name !== undefined ? cleanName(req.body.name) : current.name;
    const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : (current.is_active ? 1 : 0);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nama departemen wajib diisi (maks. 120 karakter).' } });
    }
    const dup = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .query('SELECT department_id FROM dbo.departments WHERE name=@name AND department_id<>@id');
    if (dup.recordset.length) {
      return res.status(409).json({ error: { code: 'DUPLICATE_DEPARTMENT', message: 'Nama departemen sudah digunakan.' } });
    }

    const updated = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .input('is_active', sql.Bit, isActive)
      .query('UPDATE dbo.departments SET name=@name, is_active=@is_active, updated_at=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE department_id=@id');

    // Update employee_accounts department name if renamed
    if (name !== current.name) {
      await pool.request()
        .input('oldName', sql.NVarChar(120), current.name)
        .input('newName', sql.NVarChar(120), name)
        .query('UPDATE dbo.employee_accounts SET department=@newName WHERE department=@oldName');
    }
    await syncOrgUnitsToStudent().catch(() => {});
    const row = updated.recordset[0];
    res.json({ department: { ...row, is_active: Boolean(row.is_active) } });
  } catch (error) {
    next(error);
  }
});

// Delete department
router.delete('/departments/:id', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = parseOptionalInt(req.params.id);
    if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'ID departemen tidak valid.' } });
    const del = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.departments OUTPUT DELETED.department_id WHERE department_id=@id');
    if (!del.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Departemen tidak ditemukan.' } });
    }
    await syncOrgUnitsToStudent().catch(() => {});
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

// Create position
router.post('/positions', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const name = cleanName(req.body?.name);
    const departmentId = parseOptionalInt(req.body?.department_id);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nama jabatan/posisi wajib diisi (maks. 120 karakter).' } });
    }
    const dup = await pool.request()
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query('SELECT position_id FROM dbo.positions WHERE name=@name AND ISNULL(department_id, 0)=ISNULL(@deptId, 0)');
    if (dup.recordset.length) {
      return res.status(409).json({ error: { code: 'DUPLICATE_POSITION', message: 'Jabatan/posisi tersebut sudah ada pada departemen ini.' } });
    }
    const inserted = await pool.request()
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query('INSERT INTO dbo.positions (department_id, name, is_active) OUTPUT INSERTED.* VALUES (@deptId, @name, 1)');
    await syncOrgUnitsToStudent().catch(() => {});
    const row = inserted.recordset[0];
    res.status(201).json({ position: { ...row, is_active: Boolean(row.is_active) } });
  } catch (error) {
    next(error);
  }
});

// Update position
router.patch('/positions/:id', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = parseOptionalInt(req.params.id);
    if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'ID jabatan tidak valid.' } });

    const existing = await pool.request().input('id', sql.Int, id).query('SELECT * FROM dbo.positions WHERE position_id=@id');
    if (!existing.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jabatan/posisi tidak ditemukan.' } });
    }
    const current = existing.recordset[0];
    const name = req.body?.name !== undefined ? cleanName(req.body.name) : current.name;
    const departmentId = req.body?.department_id !== undefined ? parseOptionalInt(req.body.department_id) : current.department_id;
    const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : (current.is_active ? 1 : 0);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nama jabatan/posisi wajib diisi (maks. 120 karakter).' } });
    }
    const dup = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .query('SELECT position_id FROM dbo.positions WHERE name=@name AND ISNULL(department_id, 0)=ISNULL(@deptId, 0) AND position_id<>@id');
    if (dup.recordset.length) {
      return res.status(409).json({ error: { code: 'DUPLICATE_POSITION', message: 'Jabatan/posisi tersebut sudah ada pada departemen ini.' } });
    }

    const updated = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar(120), name)
      .input('deptId', sql.Int, departmentId)
      .input('is_active', sql.Bit, isActive)
      .query('UPDATE dbo.positions SET department_id=@deptId, name=@name, is_active=@is_active, updated_at=SYSUTCDATETIME() OUTPUT INSERTED.* WHERE position_id=@id');

    if (name !== current.name) {
      await pool.request()
        .input('oldName', sql.NVarChar(120), current.name)
        .input('newName', sql.NVarChar(120), name)
        .query('UPDATE dbo.employee_accounts SET position=@newName WHERE position=@oldName');
    }
    await syncOrgUnitsToStudent().catch(() => {});
    const row = updated.recordset[0];
    res.json({ position: { ...row, is_active: Boolean(row.is_active) } });
  } catch (error) {
    next(error);
  }
});

// Delete position
router.delete('/positions/:id', authenticate, requirePermission('users.manage'), async (req, res, next) => {
  try {
    const id = parseOptionalInt(req.params.id);
    if (!id) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'ID jabatan tidak valid.' } });
    const del = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.positions OUTPUT DELETED.position_id WHERE position_id=@id');
    if (!del.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Jabatan/posisi tidak ditemukan.' } });
    }
    await syncOrgUnitsToStudent().catch(() => {});
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

