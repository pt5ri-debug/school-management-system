$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path $root 'SchoolData\logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$logFile = Join-Path $logDir 'backup-task.log'

Set-Location $root
"[$(Get-Date -Format o)] Starting scheduled backup" | Add-Content $logFile
& npm run backup *>> $logFile
if ($LASTEXITCODE -ne 0) {
  "[$(Get-Date -Format o)] Backup failed with exit code $LASTEXITCODE" | Add-Content $logFile
  throw "Scheduled backup failed. See $logFile"
}
"[$(Get-Date -Format o)] Scheduled backup completed" | Add-Content $logFile
