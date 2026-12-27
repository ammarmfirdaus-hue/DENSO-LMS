$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'Backend-LMS-Admin-Teacher'
$student = Join-Path $root 'NATIVE-LMS-Student'
$backendEnvPath = Join-Path $backend '.env'
$studentEnvPath = Join-Path $student '.env'

foreach ($commandName in @('node', 'npm', 'php')) {
    if (-not (Get-Command $commandName -ErrorAction SilentlyContinue)) {
        throw "$commandName not found in PATH. Install required runtimes and try again."
    }
}
if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
    throw 'Backend dependencies missing. Run npm install inside Backend-LMS-Admin-Teacher.'
}
if (-not (Test-Path $backendEnvPath)) { throw 'Backend config missing. Create Backend-LMS-Admin-Teacher\.env first.' }
if (-not (Test-Path $studentEnvPath)) { throw 'Student config missing. Create NATIVE-LMS-Student\.env first.' }

function Read-DotEnvValue([string]$Path, [string]$Key) {
    $line = Get-Content -LiteralPath $Path | Where-Object { $_ -match "^\s*$([regex]::Escape($Key))\s*=" } | Select-Object -Last 1
    if (-not $line) { return '' }
    $value = ($line -split '=', 2)[1].Trim()
    return $value.Trim('"', "'")
}

$adminDatabase = Read-DotEnvValue $backendEnvPath 'DB_NAME'
$backendStudentDatabase = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_NAME'
$studentDatabase = Read-DotEnvValue $studentEnvPath 'DB_NAME'
$backendStudentHost = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_HOST'
$backendStudentPort = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_PORT'
$studentHost = Read-DotEnvValue $studentEnvPath 'DB_HOST'
$studentPort = Read-DotEnvValue $studentEnvPath 'DB_PORT'
if (-not $backendStudentDatabase) { $backendStudentDatabase = 'dls_student' }
if (-not $studentDatabase) { $studentDatabase = 'dls_student' }
if (-not $backendStudentHost) { $backendStudentHost = '127.0.0.1' }
if (-not $studentHost) { $studentHost = '127.0.0.1' }
if (-not $backendStudentPort) { $backendStudentPort = '3306' }
if (-not $studentPort) { $studentPort = '3306' }
if (-not $adminDatabase) { throw 'Set DB_NAME in Backend-LMS-Admin-Teacher/.env before running the seeder.' }
if ($backendStudentDatabase -ne $studentDatabase) {
    throw "MySQL database mismatch: Backend STUDENT_DB_NAME='$backendStudentDatabase', Student DB_NAME='$studentDatabase'."
}
if ($backendStudentPort -ne $studentPort -or ($backendStudentHost -ne $studentHost -and !(($backendStudentHost -in @('localhost','127.0.0.1')) -and ($studentHost -in @('localhost','127.0.0.1'))))) {
    throw "MySQL connection mismatch: backend uses $backendStudentHost`:$backendStudentPort while Student uses $studentHost`:$studentPort."
}
foreach ($databaseName in @($adminDatabase, $studentDatabase)) {
    if ($databaseName -match '(?i)(^|[_-])(prod|production|live)([_-]|$)') {
        throw "Demo seeding is blocked on database '$databaseName'. Use a local or staging database."
    }
}

Write-Host "Target Admin/Teacher: $adminDatabase"
Write-Host "Target Student:       $studentDatabase"
$confirmation = Read-Host "Seeder only inserts/updates DLS-DEMO records. Type SEED DEMO to continue"
if ($confirmation -cne 'SEED DEMO') { throw 'Seeder cancelled.' }
$securePassword = Read-Host 'Enter demo account password (12-72 UTF-8 bytes)' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$demoPassword = $null

try {
    $demoPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $passwordBytes = [Text.Encoding]::UTF8.GetByteCount($demoPassword)
    if ($passwordBytes -lt 12 -or $passwordBytes -gt 72) {
        throw 'Demo password must be 12-72 UTF-8 bytes.'
    }

    $env:SEED_DEMO_PASSWORD = $demoPassword
    Push-Location $student
    try {
        php database/migrate.php seed
        if ($LASTEXITCODE -ne 0) { throw 'Student seeder failed. Check MySQL connectivity and .env configuration.' }
    }
    finally { Pop-Location }

    $env:SEED_DEMO_PASSWORD = $demoPassword
    Push-Location $backend
    try {
        npm run db:seed
        if ($LASTEXITCODE -ne 0) { throw 'Admin/Teacher/Reviewer seeder failed. Check SQL Server connectivity and .env configuration.' }
    }
    finally { Pop-Location }

    Remove-Item Env:SEED_DEMO -ErrorAction SilentlyContinue
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:STUDENT_PASSWORD -ErrorAction SilentlyContinue
    Write-Host 'Demo data seeding finished across SQL Server and MySQL. Servers were not started.'
}
finally {
    Remove-Item Env:SEED_DEMO -ErrorAction SilentlyContinue
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:STUDENT_PASSWORD -ErrorAction SilentlyContinue
    if ($passwordPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
    $demoPassword = $null
    $securePassword.Dispose()
}
