-- Add birth_date, birth_place, and plant to student_accounts
ALTER TABLE student_accounts
  ADD COLUMN IF NOT EXISTS birth_date DATE NULL,
  ADD COLUMN IF NOT EXISTS birth_place VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS plant VARCHAR(80) NULL;

