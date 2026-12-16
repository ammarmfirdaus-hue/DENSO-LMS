-- Add birth_date, birth_place, and plant to dbo.employee_accounts
IF COL_LENGTH('dbo.employee_accounts', 'birth_date') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD birth_date DATE NULL;
END;

IF COL_LENGTH('dbo.employee_accounts', 'birth_place') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD birth_place NVARCHAR(120) NULL;
END;

IF COL_LENGTH('dbo.employee_accounts', 'plant') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD plant NVARCHAR(80) NULL;
END;

