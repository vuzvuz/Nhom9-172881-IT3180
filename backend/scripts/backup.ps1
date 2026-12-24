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
$MySqlDump = Get-Command mysqldump.exe -ErrorAction SilentlyContinue

if (-not $MySql -or -not $MySqlDump) {
    throw "mysql.exe or mysqldump.exe not found. Add MySQL bin directory to PATH."
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$PreviousPassword = $env:MYSQL_PWD

try {
    $env:MYSQL_PWD = $DB_PASSWORD

    # Check whether the sessions table exists.
    $Tables = & $MySql.Source "--host=$DB_HOST" "--port=$DB_PORT" "--user=$DB_USER" "--default-character-set=utf8mb4" "--batch" "--skip-column-names" $DB_NAME "--execute=SHOW TABLES LIKE 'sessions';"

    if ($LASTEXITCODE -ne 0) {
        throw "Cannot check database tables."
    }

    $Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $BackupFile = Join-Path $BackupDir "$($DB_NAME)_$Timestamp.sql"

    $Arguments = @(
        "--host=$DB_HOST"
        "--port=$DB_PORT"
        "--user=$DB_USER"
        "--default-character-set=utf8mb4"
        "--single-transaction"
        "--routines"
        "--triggers"
        "--events"
        "--hex-blob"
        "--no-tablespaces"
        "--add-drop-database"
    )

    if ($Tables -contains "sessions") {
        $Arguments += "--ignore-table=$DB_NAME.sessions"
    }

    $Arguments += @("--databases", $DB_NAME, "--result-file=$BackupFile")

    & $MySqlDump.Source @Arguments

    if ($LASTEXITCODE -ne 0) {
        Remove-Item $BackupFile -ErrorAction SilentlyContinue
        throw "Backup failed. Exit code: $LASTEXITCODE"
    }

    if (-not (Test-Path $BackupFile) -or (Get-Item $BackupFile).Length -eq 0) {
        throw "Backup file does not exist or is empty."
    }

    Write-Host "`nBackup successful!" -ForegroundColor Green
    Write-Host "Database: $DB_NAME"
    Write-Host "File: $BackupFile"
    Write-Host "Size: $((Get-Item $BackupFile).Length) bytes"
}
finally {
    $env:MYSQL_PWD = $PreviousPassword
}