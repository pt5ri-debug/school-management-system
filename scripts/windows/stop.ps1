$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$pidFile = Join-Path $root '.run\server.pid'

if (-not (Test-Path $pidFile)) {
  $listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
  if ($listener) {
    Write-Host "Port 3000 is in use, but no managed PID file was found." -ForegroundColor Yellow
    Write-Host "The application may have been started outside Start-School-System.bat."
    Write-Host "No process was stopped automatically. Close it from its own window or stop its PID explicitly."
    exit 1
  }
  Write-Host "The school system is not running." -ForegroundColor Green
  exit 0
}

$serverPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $serverPid) {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Host "The PID file was empty. No process was stopped."
  exit 1
}

$process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
if ($process) {
  & taskkill.exe /PID $serverPid /T /F | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Could not stop PID $serverPid. It may have already exited." -ForegroundColor Yellow
  } else {
    Write-Host "School Management System stopped (PID $serverPid)." -ForegroundColor Green
  }
} else {
  Write-Host "No running process was found for PID $serverPid." -ForegroundColor Yellow
}

Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
