-- Migration: Add phone_number column to student_accounts for full field parity with employee_accounts
-- Date: 2026-12-13

SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'student_accounts'
    AND COLUMN_NAME = 'phone_number'
);

SET @ddl := IF(
  @col_exists = 0,
  'ALTER TABLE student_accounts ADD COLUMN phone_number VARCHAR(30) NULL AFTER position_name',
  'SELECT 1'
);

PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Backfill realistic demo phone numbers for seeded students that still have NULL phone_number
UPDATE student_accounts
SET phone_number = CONCAT('0812-8400-', LPAD(RIGHT(npk, 4), 4, '0'))
WHERE account_type = 'student'
  AND (phone_number IS NULL OR TRIM(phone_number) = '')
  AND npk REGEXP '^4000[0-9]{2}$';

