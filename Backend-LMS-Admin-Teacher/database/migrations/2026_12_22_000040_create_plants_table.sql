-- Create plants master table for Penempatan Plant dropdowns and Admin CRUD.
IF OBJECT_ID(N'dbo.plants', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.plants (
    plant_id INT IDENTITY(1,1) PRIMARY KEY,
    name NVARCHAR(80) NOT NULL UNIQUE,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.plants WHERE name = N'Bekasi')
  INSERT INTO dbo.plants (name, is_active) VALUES (N'Bekasi', 1);
IF NOT EXISTS (SELECT 1 FROM dbo.plants WHERE name = N'Fajar')
  INSERT INTO dbo.plants (name, is_active) VALUES (N'Fajar', 1);
IF NOT EXISTS (SELECT 1 FROM dbo.plants WHERE name = N'Sunter')
  INSERT INTO dbo.plants (name, is_active) VALUES (N'Sunter', 1);

