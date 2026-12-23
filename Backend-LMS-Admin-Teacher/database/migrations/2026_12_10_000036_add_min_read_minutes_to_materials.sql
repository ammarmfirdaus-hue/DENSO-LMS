-- Add min_read_minutes (minimum reading/understanding time in minutes) to course_materials & material_submissions
IF COL_LENGTH('dbo.course_materials', 'min_read_minutes') IS NULL
BEGIN
  ALTER TABLE dbo.course_materials
    ADD min_read_minutes INT NOT NULL
      CONSTRAINT DF_course_materials_min_read_minutes DEFAULT 1;
END
GO

IF COL_LENGTH('dbo.material_submissions', 'min_read_minutes') IS NULL
BEGIN
  ALTER TABLE dbo.material_submissions
    ADD min_read_minutes INT NOT NULL
      CONSTRAINT DF_material_submissions_min_read_minutes DEFAULT 1;
END
GO

