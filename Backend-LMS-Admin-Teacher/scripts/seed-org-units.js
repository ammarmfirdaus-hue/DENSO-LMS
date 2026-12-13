require('dotenv').config();
const { sql, pool } = require('../src/config/database');
const { syncOrgUnitsToStudent } = require('../src/services/student-sync');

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

async function main() {
  await pool.connect();
  for (const name of DEFAULT_DEPARTMENTS) {
    await pool.request().input('name', sql.NVarChar(120), name).query(`
      IF NOT EXISTS (SELECT 1 FROM dbo.departments WHERE name=@name)
        INSERT INTO dbo.departments (name, is_active) VALUES (@name, 1)
    `);
  }
  const deptRes = await pool.request().query('SELECT department_id, name FROM dbo.departments');
  const deptMap = new Map(deptRes.recordset.map((d) => [d.name, d.department_id]));

  for (const [deptName, posName] of DEFAULT_POSITIONS) {
    const deptId = deptName ? (deptMap.get(deptName) ?? null) : null;
    await pool.request()
      .input('deptId', sql.Int, deptId)
      .input('name', sql.NVarChar(120), posName)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.positions WHERE ISNULL(department_id, 0)=ISNULL(@deptId, 0) AND name=@name)
          INSERT INTO dbo.positions (department_id, name, is_active) VALUES (@deptId, @name, 1)
      `);
  }
  await syncOrgUnitsToStudent().catch(() => {});
  await pool.close();
  console.log('Seeded departments and positions successfully.');
}

main().catch(async (error) => {
  console.error(error.message);
  try { await pool.close(); } catch {}
  process.exit(1);
});

