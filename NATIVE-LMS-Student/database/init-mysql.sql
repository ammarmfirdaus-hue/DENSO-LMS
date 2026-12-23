-- Idempotent MariaDB/MySQL bootstrap for the DENSO LMS Student database.
-- Schema tables are managed exclusively through database/migrations via migrate.php.
CREATE DATABASE IF NOT EXISTS `dls_student`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

