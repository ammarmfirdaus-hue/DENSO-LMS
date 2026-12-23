-- Create plants master table mirrored from Admin MSSQL for Student profile plant dropdowns.
CREATE TABLE IF NOT EXISTS plants (
  plant_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO plants (name, is_active) VALUES
  ('Bekasi', 1),
  ('Fajar', 1),
  ('Sunter', 1);

