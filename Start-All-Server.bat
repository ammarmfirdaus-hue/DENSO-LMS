@echo off
setlocal EnableExtensions

set "ROOT=%~dp0"
set "BACKEND=%ROOT%Backend-LMS-Admin-Teacher"
set "FRONTEND=%ROOT%Frontend-LMS-Admin-Teacher"
set "STUDENT=%ROOT%NATIVE-LMS-Student"
set "CONFIG_CREATED=0"

where.exe node >nul 2>&1 || goto :missing_node
where.exe npm >nul 2>&1 || goto :missing_npm
where.exe php >nul 2>&1 || goto :missing_php

if not exist "%BACKEND%\node_modules" goto :missing_backend_deps
if not exist "%FRONTEND%\node_modules" goto :missing_frontend_deps

if not exist "%BACKEND%\.env" (
  copy /Y "%BACKEND%\.env.example" "%BACKEND%\.env" >nul
  set "CONFIG_CREATED=1"
)
if not exist "%FRONTEND%\.env" (
  copy /Y "%FRONTEND%\.env.example" "%FRONTEND%\.env" >nul
  set "CONFIG_CREATED=1"
)
if not exist "%STUDENT%\.env" (
  copy /Y "%STUDENT%\.env.example" "%STUDENT%\.env" >nul
  set "CONFIG_CREATED=1"
)

if "%CONFIG_CREATED%"=="1" goto :configure_env
findstr /C:"generate-a-random-secret-at-least-32-bytes" "%BACKEND%\.env" >nul && goto :configure_env
findstr /C:"change-this-password" "%STUDENT%\.env" >nul && goto :configure_env
findstr /R /C:"^DB_USER=." "%BACKEND%\.env" >nul || goto :configure_sql_auth
findstr /R /C:"^DB_PASSWORD=." "%BACKEND%\.env" >nul || goto :configure_sql_auth

echo Starting DENSO-LMS Unified Development Runtime Manager in this terminal...
echo Press Ctrl+C at any time to stop managed runtimes.
echo.

node "%ROOT%runtime-manager\manager.js" %*
exit /b %errorlevel%

:configure_env
echo .env configuration was newly created or still uses sample placeholders.
echo Edit credentials and secrets in these files before starting runtimes:
echo   %BACKEND%\.env
echo   %STUDENT%\.env
echo Ensure SQL Server and MySQL are running, schemas are created,
echo and database credentials match your .env configuration.
echo Then run Start-All-Server.bat again.
pause
exit /b 1

:configure_sql_auth
echo Backend .env is missing SQL Server DB_USER or DB_PASSWORD.
echo Set both to match your SQL Server login, then run Start-All-Server.bat again.
echo DB_PASSWORD may remain empty only if your SQL Server login uses no password.
pause
exit /b 1

:missing_node
echo Node.js was not found in PATH. Install Node.js 20 or newer.
pause
exit /b 1
:missing_npm
echo npm was not found in PATH. Verify your Node.js installation.
pause
exit /b 1
:missing_php
echo PHP was not found in PATH. Install PHP CLI and add it to PATH.
pause
exit /b 1
:missing_backend_deps
echo Backend dependencies are missing. Run: cd Backend-LMS-Admin-Teacher ^&^& npm install
pause
exit /b 1
:missing_frontend_deps
echo Frontend dependencies are missing. Run: cd Frontend-LMS-Admin-Teacher ^&^& npm install
pause
exit /b 1
