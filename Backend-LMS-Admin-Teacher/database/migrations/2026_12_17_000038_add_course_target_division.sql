-- Menambahkan kolom target_division pada dbo.courses untuk highlight course mandatory per divisi
IF COL_LENGTH('dbo.courses', 'target_division') IS NULL
BEGIN
    ALTER TABLE dbo.courses ADD target_division NVARCHAR(120) NULL;
END;
GO

