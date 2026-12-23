-- Idempotent SQL Server bootstrap for DENSO-LMS.
-- Creates the Admin/Teacher database, migrator login/user, and runtime app login/user.
-- Expected sqlcmd variables (-v):
--   DB_NAME, APP_USER, APP_PASSWORD, MIGRATOR_USER, MIGRATOR_PASSWORD

USE master;
GO

IF DB_ID(N'$(DB_NAME)') IS NULL
BEGIN
  DECLARE @createDbSql NVARCHAR(MAX) = N'CREATE DATABASE ' + QUOTENAME(N'$(DB_NAME)') + N';';
  EXEC sp_executesql @createDbSql;
END
GO

DECLARE @migratorUser SYSNAME = N'$(MIGRATOR_USER)';
DECLARE @migratorPass NVARCHAR(256) = N'$(MIGRATOR_PASSWORD)';
IF LEN(@migratorUser) > 0 AND LOWER(@migratorUser) <> N'sa' AND SUSER_ID(@migratorUser) IS NULL
BEGIN
  DECLARE @createMigratorLoginSql NVARCHAR(MAX) =
    N'CREATE LOGIN ' + QUOTENAME(@migratorUser) +
    N' WITH PASSWORD = ' + QUOTENAME(@migratorPass, '''') +
    N', CHECK_POLICY = ON;';
  EXEC sp_executesql @createMigratorLoginSql;
END
GO

DECLARE @appUser SYSNAME = N'$(APP_USER)';
DECLARE @appPass NVARCHAR(256) = N'$(APP_PASSWORD)';
IF LEN(@appUser) > 0 AND LOWER(@appUser) <> N'sa' AND SUSER_ID(@appUser) IS NULL
BEGIN
  DECLARE @createAppLoginSql NVARCHAR(MAX) =
    N'CREATE LOGIN ' + QUOTENAME(@appUser) +
    N' WITH PASSWORD = ' + QUOTENAME(@appPass, '''') +
    N', CHECK_POLICY = ON;';
  EXEC sp_executesql @createAppLoginSql;
END
GO

USE [$(DB_NAME)];
GO

DECLARE @migratorUser SYSNAME = N'$(MIGRATOR_USER)';
IF LEN(@migratorUser) > 0 AND LOWER(@migratorUser) <> N'sa'
BEGIN
  IF DATABASE_PRINCIPAL_ID(@migratorUser) IS NULL
  BEGIN
    DECLARE @createMigratorUserSql NVARCHAR(MAX) =
      N'CREATE USER ' + QUOTENAME(@migratorUser) + N' FOR LOGIN ' + QUOTENAME(@migratorUser) + N';';
    EXEC sp_executesql @createMigratorUserSql;
  END

  DECLARE @grantMigratorSql NVARCHAR(MAX) =
    N'GRANT CREATE TABLE TO ' + QUOTENAME(@migratorUser) + N';' +
    N'GRANT ALTER, REFERENCES, SELECT, INSERT, UPDATE ON SCHEMA::dbo TO ' + QUOTENAME(@migratorUser) + N';';
  EXEC sp_executesql @grantMigratorSql;

  IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NOT NULL
  BEGIN
    DECLARE @grantTrackingSql NVARCHAR(MAX) =
      N'GRANT SELECT, INSERT ON dbo.schema_migrations TO ' + QUOTENAME(@migratorUser) + N';';
    EXEC sp_executesql @grantTrackingSql;
  END
END
GO

DECLARE @appUser SYSNAME = N'$(APP_USER)';
IF LEN(@appUser) > 0 AND LOWER(@appUser) <> N'sa'
BEGIN
  IF DATABASE_PRINCIPAL_ID(@appUser) IS NULL
  BEGIN
    DECLARE @createAppUserSql NVARCHAR(MAX) =
      N'CREATE USER ' + QUOTENAME(@appUser) + N' FOR LOGIN ' + QUOTENAME(@appUser) + N';';
    EXEC sp_executesql @createAppUserSql;
  END

  DECLARE @grantAppRolesSql NVARCHAR(MAX) =
    N'ALTER ROLE db_datareader ADD MEMBER ' + QUOTENAME(@appUser) + N';' +
    N'ALTER ROLE db_datawriter ADD MEMBER ' + QUOTENAME(@appUser) + N';';
  EXEC sp_executesql @grantAppRolesSql;
END
GO

