-- Create master tables for Departments and Positions in Student DB (synced with Admin/Teacher)
CREATE TABLE IF NOT EXISTS departments (
  department_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY ux_departments_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS positions (
  position_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_positions_department (department_id),
  CONSTRAINT fk_positions_department FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO departments (name, is_active) VALUES
  ('Produksi', 1),
  ('Quality Assurance', 1),
  ('Maintenance', 1),
  ('HSE & Safety', 1),
  ('Engineering', 1),
  ('PPIC & Warehouse', 1),
  ('HRD & GA', 1),
  ('IT & Digitalisasi', 1);

INSERT INTO positions (department_id, name, is_active)
SELECT d.department_id, v.pos_name, 1
FROM (
  SELECT 'Produksi' AS dept_name, 'Operator' AS pos_name
  UNION ALL SELECT 'Produksi', 'Line Leader'
  UNION ALL SELECT 'Produksi', 'Supervisor'
  UNION ALL SELECT 'Quality Assurance', 'QC Inspector'
  UNION ALL SELECT 'Quality Assurance', 'QA Staff'
  UNION ALL SELECT 'Maintenance', 'Electrical Technician'
  UNION ALL SELECT 'Maintenance', 'Mechanical Technician'
  UNION ALL SELECT 'HSE & Safety', 'Safety Officer'
  UNION ALL SELECT 'Engineering', 'Process Engineer'
  UNION ALL SELECT 'PPIC & Warehouse', 'Warehouse Staff'
  UNION ALL SELECT 'HRD & GA', 'HRD Staff'
  UNION ALL SELECT 'HRD & GA', 'Instructor / Trainer'
  UNION ALL SELECT 'IT & Digitalisasi', 'IT Staff'
  UNION ALL SELECT NULL, 'Staff'
  UNION ALL SELECT NULL, 'Supervisor'
  UNION ALL SELECT NULL, 'Manager'
  UNION ALL SELECT NULL, 'Administrator'
) AS v
LEFT JOIN departments d ON d.name = v.dept_name
WHERE NOT EXISTS (
  SELECT 1 FROM positions p
  WHERE COALESCE(p.department_id, 0) = COALESCE(d.department_id, 0) AND p.name = v.pos_name
);

