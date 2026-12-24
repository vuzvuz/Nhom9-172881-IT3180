
param(
    [string]$BackupFile
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $ProjectRoot ".env"
$BackupDir = Join-Path $ProjectRoot "backups"

if (-not (Test-Path $EnvFile)) {
    throw "Cannot find .env file"
}

$Config = @{}

Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^\s*([^#=\s]+)\s*=(.*)$') {
        $key = $matches[1].Trim()
        $value = $matches[2].Trim()

        if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
            $value = $value.Substring(1, $value.Length - 2)
        }

        $Config[$key] = $value
    }
}

$DB_HOST = if ($Config.DB_HOST) { $Config.DB_HOST } else { "127.0.0.1" }
$DB_PORT = if ($Config.DB_PORT) { $Config.DB_PORT } else { "3306" }
$DB_NAME = if ($Config.DB_NAME) { $Config.DB_NAME } else { "bluemoon" }
$DB_USER = $Config.DB_USER
$DB_PASSWORD = $Config.DB_PASSWORD

if ([string]::IsNullOrWhiteSpace($DB_USER)) {
    throw "Missing DB_USER in .env file"
}

if ($null -eq $DB_PASSWORD) {
    throw "Missing DB_PASSWORD in .env file"
}

$MySql = Get-Command mysql.exe -ErrorAction SilentlyContinue

if (-not $MySql) {
    throw "mysql.exe not found. Add MySQL bin directory to PATH."
}

if ([string]::IsNullOrWhiteSpace($BackupFile)) {
    $LatestBackup = Get-ChildItem $BackupDir -Filter "$($DB_NAME)_*.sql" -File |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if (-not $LatestBackup) {
        throw "No backup file found in $BackupDir"
    }

    $BackupFile = $LatestBackup.FullName
}

if (-not (Test-Path $BackupFile -PathType Leaf)) {
    throw "Backup file not found: $BackupFile"
}

$BackupFile = (Resolve-Path $BackupFile).Path

Write-Host "`nDatabase will be deleted and recreated: $DB_NAME" -ForegroundColor Red
Write-Host "Backup file: $BackupFile"

$Confirmation = Read-Host "Enter exactly '$DB_NAME' to confirm restore"

if ($Confirmation -cne $DB_NAME) {
    Write-Host "Restore cancelled." -ForegroundColor Yellow
    exit 0
}

$PreviousPassword = $env:MYSQL_PWD

try {
    $env:MYSQL_PWD = $DB_PASSWORD

    & $MySql.Source "--host=$DB_HOST" "--port=$DB_PORT" "--user=$DB_USER" "--default-character-set=utf8mb4" "--execute=SOURCE $($BackupFile.Replace('\', '/').Replace(' ', '\ '))"

    if ($LASTEXITCODE -ne 0) {
        throw "Restore failed. Exit code: $LASTEXITCODE"
    }

    Write-Host "`nRestore completed successfully!" -ForegroundColor Green
    Write-Host "Database: $DB_NAME"
    Write-Host "Backend will recreate the sessions table when it starts."
}
finally {
    $env:MYSQL_PWD = $PreviousPassword
}
