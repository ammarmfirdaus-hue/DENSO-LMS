[CmdletBinding()]
param(
    [ValidateSet('all', 'admin', 'student')]
    [string]$Target = 'all',

    [ValidateSet('up', 'status')]
    [string]$Action = 'up',

    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backend = Join-Path $root 'Backend-LMS-Admin-Teacher'
$student = Join-Path $root 'NATIVE-LMS-Student'
$migrateScript = Join-Path $root 'database\migrate.js'
$backendEnvPath = Join-Path $backend '.env'
$studentEnvPath = Join-Path $student '.env'

# 1. Validate required runtimes
if (-not (Get-Command 'node' -ErrorAction SilentlyContinue)) {
    throw 'Node.js not found in PATH. Install Node.js 20+ and try again.'
}

if (-not (Test-Path (Join-Path $backend 'node_modules'))) {
    throw 'Backend dependencies missing. Run npm install inside Backend-LMS-Admin-Teacher.'
}

if (-not (Test-Path $migrateScript)) {
    throw "Migration script not found at '$migrateScript'."
}

if (-not (Test-Path $backendEnvPath)) {
    throw 'Backend config missing. Create Backend-LMS-Admin-Teacher\.env first.'
}

# 2. Helper to parse .env values
function Read-DotEnvValue([string]$Path, [string]$Key) {
    if (-not (Test-Path $Path)) { return '' }
    $line = Get-Content -LiteralPath $Path | Where-Object { $_ -match "^\s*$([regex]::Escape($Key))\s*=" } | Select-Object -Last 1
    if (-not $line) { return '' }
    $value = ($line -split '=', 2)[1].Trim()
    return $value.Trim('"', "'")
}

# 3. Read database configuration
$adminServer = Read-DotEnvValue $backendEnvPath 'DB_SERVER'
$adminPort = Read-DotEnvValue $backendEnvPath 'DB_PORT'
$adminDatabase = Read-DotEnvValue $backendEnvPath 'DB_NAME'
$adminUser = Read-DotEnvValue $backendEnvPath 'MIGRATION_DB_USER'
if (-not $adminUser) { $adminUser = Read-DotEnvValue $backendEnvPath 'DB_USER' }
if (-not $adminServer) { $adminServer = 'localhost' }
if (-not $adminPort) { $adminPort = '1433' }

$backendStudentDatabase = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_NAME'
$backendStudentHost = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_HOST'
$backendStudentPort = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_PORT'
$backendStudentUser = Read-DotEnvValue $backendEnvPath 'MIGRATION_STUDENT_DB_USER'
if (-not $backendStudentUser) { $backendStudentUser = Read-DotEnvValue $backendEnvPath 'STUDENT_DB_USER' }
if (-not $backendStudentDatabase) { $backendStudentDatabase = 'dls_student' }
if (-not $backendStudentHost) { $backendStudentHost = '127.0.0.1' }
if (-not $backendStudentPort) { $backendStudentPort = '3306' }

$studentDatabase = ''
$studentHost = ''
$studentPort = ''
$studentUser = ''

if (Test-Path $studentEnvPath) {
    $studentDatabase = Read-DotEnvValue $studentEnvPath 'DB_NAME'
    $studentHost = Read-DotEnvValue $studentEnvPath 'DB_HOST'
    $studentPort = Read-DotEnvValue $studentEnvPath 'DB_PORT'
    $studentUser = Read-DotEnvValue $studentEnvPath 'DB_USER'
    if (-not $studentDatabase) { $studentDatabase = 'dls_student' }
    if (-not $studentHost) { $studentHost = '127.0.0.1' }
    if (-not $studentPort) { $studentPort = '3306' }
}

# 4. Validate target configuration consistency
if ($Target -in @('all', 'admin')) {
    if (-not $adminDatabase) {
        throw 'Set DB_NAME in Backend-LMS-Admin-Teacher/.env before running SQL Server migrations.'
    }
}

if ($Target -in @('all', 'student')) {
    if (Test-Path $studentEnvPath) {
        if ($backendStudentDatabase -ne $studentDatabase) {
            throw "MySQL database mismatch: Backend STUDENT_DB_NAME='$backendStudentDatabase', Student DB_NAME='$studentDatabase'."
        }
        $isHostEquivalent = (($backendStudentHost -in @('localhost', '127.0.0.1')) -and ($studentHost -in @('localhost', '127.0.0.1'))) -or ($backendStudentHost -eq $studentHost)
        if ($backendStudentPort -ne $studentPort -or -not $isHostEquivalent) {
            throw "MySQL connection mismatch: backend uses $backendStudentHost`:$backendStudentPort while Student uses $studentHost`:$studentPort."
        }
    }
}

# 5. Guard against accidental production migration
$isProduction = $false
$targetDbs = @()
if ($Target -in @('all', 'admin')) { $targetDbs += $adminDatabase }
if ($Target -in @('all', 'student')) { $targetDbs += $backendStudentDatabase }

foreach ($db in $targetDbs) {
    if ($db -match '(?i)(^|[_-])(prod|production|live)([_-]|$)') {
        $isProduction = $true
        Write-Warning "Target database '$db' looks like a PRODUCTION environment."
    }
}

# 6. Print connection summary
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '          DENSO LMS DATABASE MIGRATION            ' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host "Action Mode   : $($Action.ToUpper())" -ForegroundColor Yellow
Write-Host "Target Schema : $($Target.ToUpper())" -ForegroundColor Yellow

if ($Target -in @('all', 'admin')) {
    Write-Host "Target Admin/Teacher (SQL Server) : $adminServer`:$adminPort / $adminDatabase (User: $adminUser)"
}
if ($Target -in @('all', 'student')) {
    Write-Host "Target Student (MySQL)            : $backendStudentHost`:$backendStudentPort / $backendStudentDatabase (User: $backendStudentUser)"
}
Write-Host '--------------------------------------------------' -ForegroundColor DarkGray

# 7. Show current migration status
Write-Host "Checking current migration status ($Target)...`n" -ForegroundColor Cyan
Push-Location $root
try {
    & node $migrateScript status $Target
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to read migration status for target '$Target'. Check database connectivity and .env credentials."
    }
}
finally {
    Pop-Location
}

if ($Action -eq 'status') {
    Write-Host "`nStatus check completed." -ForegroundColor Green
    return
}

# 8. Confirm before applying migrations
Write-Host ''
if (-not $Force) {
    if ($isProduction) {
        $confirm = Read-Host "WARNING: Production database detected! Type 'MIGRATE PRODUCTION' to continue"
        if ($confirm -cne 'MIGRATE PRODUCTION') {
            throw 'Production migration cancelled.'
        }
    } else {
        $confirm = Read-Host "Type 'MIGRATE' to run $Target migrations (or Enter/Ctrl+C to cancel)"
        if ($confirm -cne 'MIGRATE') {
            throw 'Migration cancelled.'
        }
    }
}

# 9. Run migrations
Write-Host "`nRunning database migrations ($Target)..." -ForegroundColor Cyan
Push-Location $root
try {
    & node $migrateScript up $Target
    if ($LASTEXITCODE -ne 0) {
        throw "Database migration failed for target '$Target'. Review errors above and verify DDL privileges."
    }
}
finally {
    Pop-Location
}

# 10. Print final status
Write-Host "`n--------------------------------------------------" -ForegroundColor DarkGray
Write-Host "Final migration status ($Target):" -ForegroundColor Cyan
Push-Location $root
try {
    & node $migrateScript status $Target
}
finally {
    Pop-Location
}

Write-Host "`n==================================================" -ForegroundColor Green
Write-Host " Database schema migration completed!             " -ForegroundColor Green
Write-Host " History recorded in schema_migrations.           " -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
