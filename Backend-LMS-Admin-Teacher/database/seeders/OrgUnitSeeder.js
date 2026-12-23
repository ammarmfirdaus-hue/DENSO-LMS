'use strict';

const DEFAULT_DEPARTMENTS = [
  'Produksi',
  'Quality Assurance',
  'Maintenance',
  'HSE & Safety',
  'Engineering',
  'PPIC & Warehouse',
  'HRD & GA',
  'IT & Digitalisasi'
];

const DEFAULT_POSITIONS = [
  ['Produksi', 'Operator'],
  ['Produksi', 'Line Leader'],
  ['Produksi', 'Supervisor'],
  ['Quality Assurance', 'QC Inspector'],
  ['Quality Assurance', 'QA Staff'],
  ['Maintenance', 'Electrical Technician'],
  ['Maintenance', 'Mechanical Technician'],
  ['HSE & Safety', 'Safety Officer'],
  ['Engineering', 'Process Engineer'],
  ['PPIC & Warehouse', 'Warehouse Staff'],
  ['HRD & GA', 'HRD Staff'],
  ['HRD & GA', 'Instructor / Trainer'],
  ['IT & Digitalisasi', 'IT Staff'],
  [null, 'Staff'],
  [null, 'Supervisor'],
  [null, 'Manager'],
  [null, 'Administrator']
];

const DEFAULT_PLANTS = ['Bekasi', 'Fajar', 'Sunter'];

async function seedOrgUnits(transaction, sql) {
  for (const name of DEFAULT_DEPARTMENTS) {
    await transaction.request().input('name', sql.NVarChar(120), name).query(`
      IF NOT EXISTS (SELECT 1 FROM dbo.departments WHERE name=@name)
        INSERT INTO dbo.departments (name, is_active) VALUES (@name, 1);
    `);
  }
  const deptRes = await transaction.request().query('SELECT department_id, name FROM dbo.departments');
  const deptMap = new Map(deptRes.recordset.map((d) => [d.name, d.department_id]));

  for (const [deptName, posName] of DEFAULT_POSITIONS) {
    const deptId = deptName ? (deptMap.get(deptName) ?? null) : null;
    await transaction
      .request()
      .input('deptId', sql.Int, deptId)
      .input('name', sql.NVarChar(120), posName)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.positions WHERE ISNULL(department_id, 0)=ISNULL(@deptId, 0) AND name=@name)
          INSERT INTO dbo.positions (department_id, name, is_active) VALUES (@deptId, @name, 1);
      `);
  }

  for (const plantName of DEFAULT_PLANTS) {
    await transaction.request().input('name', sql.NVarChar(80), plantName).query(`
      IF OBJECT_ID(N'dbo.plants', N'U') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM dbo.plants WHERE name=@name)
        INSERT INTO dbo.plants (name, is_active) VALUES (@name, 1);
    `);
  }
}

module.exports = { seedOrgUnits, DEFAULT_DEPARTMENTS, DEFAULT_POSITIONS, DEFAULT_PLANTS };

