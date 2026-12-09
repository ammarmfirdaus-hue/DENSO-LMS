-- Add avatar_path column to dbo.employee_accounts for all staff roles (admin, teacher, reviewer)
IF COL_LENGTH('dbo.employee_accounts', 'avatar_path') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD avatar_path NVARCHAR(500) NULL;
END
GO

