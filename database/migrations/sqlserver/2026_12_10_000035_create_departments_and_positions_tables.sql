-- Create master tables for Departments and Positions (Admin CRUD + User Dropdowns)
IF OBJECT_ID('dbo.departments', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.departments (
    department_id INT IDENTITY(1,1) PRIMARY KEY,
    name NVARCHAR(120) NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
  CREATE UNIQUE INDEX ux_departments_name ON dbo.departments(name);
END;

IF OBJECT_ID('dbo.positions', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.positions (
    position_id INT IDENTITY(1,1) PRIMARY KEY,
    department_id INT NULL FOREIGN KEY REFERENCES dbo.departments(department_id) ON DELETE SET NULL,
    name NVARCHAR(120) NOT NULL,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
  CREATE UNIQUE INDEX ux_positions_dept_name ON dbo.positions(department_id, name);
END;

-- Seed initial DENSO departments (idempotent)
MERGE dbo.departments AS target
USING (VALUES
  (N'Produksi'),
  (N'Quality Assurance'),
  (N'Maintenance'),
  (N'HSE & Safety'),
  (N'Engineering'),
  (N'PPIC & Warehouse'),
  (N'HRD & GA'),
  (N'IT & Digitalisasi')
) AS src(name)
ON target.name = src.name
WHEN NOT MATCHED THEN
  INSERT (name, is_active) VALUES (src.name, 1);

-- Seed initial DENSO positions (idempotent, mapped to departments or global)
MERGE dbo.positions AS target
USING (
  SELECT d.department_id, v.pos_name
  FROM (VALUES
    (N'Produksi', N'Operator'),
    (N'Produksi', N'Line Leader'),
    (N'Produksi', N'Supervisor'),
    (N'Quality Assurance', N'QC Inspector'),
    (N'Quality Assurance', N'QA Staff'),
    (N'Maintenance', N'Electrical Technician'),
    (N'Maintenance', N'Mechanical Technician'),
    (N'HSE & Safety', N'Safety Officer'),
    (N'Engineering', N'Process Engineer'),
    (N'PPIC & Warehouse', N'Warehouse Staff'),
    (N'HRD & GA', N'HRD Staff'),
    (N'HRD & GA', N'Instructor / Trainer'),
    (N'IT & Digitalisasi', N'IT Staff'),
    (NULL, N'Staff'),
    (NULL, N'Supervisor'),
    (NULL, N'Manager'),
    (NULL, N'Administrator')
  ) AS v(dept_name, pos_name)
  LEFT JOIN dbo.departments d ON d.name = v.dept_name
) AS src
ON ISNULL(target.department_id, 0) = ISNULL(src.department_id, 0) AND target.name = src.pos_name
WHEN NOT MATCHED THEN
  INSERT (department_id, name, is_active) VALUES (src.department_id, src.pos_name, 1);

