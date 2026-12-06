$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $root

function Read-DotEnvValue([string]$Name) {
  $envPath = Join-Path $root '.env'
  if (-not (Test-Path $envPath)) { return $null }
  $line = Get-Content $envPath |
    Where-Object { $_ -match "^\s*$([regex]::Escape($Name))\s*=" } |
    Select-Object -Last 1
  if (-not $line) { return $null }
  $value = $line.Substring($line.IndexOf('=') + 1).Trim()
  if ($value.Length -ge 2 -and
      (($value.StartsWith('"') -and $value.EndsWith('"')) -or
       ($value.StartsWith("'") -and $value.EndsWith("'")))) {
    $value = $value.Substring(1, $value.Length - 2)
  }
  return $value
}

$portText = Read-DotEnvValue 'PORT'
if ([string]::IsNullOrWhiteSpace($portText)) { $portText = '3000' }
$portValue = 0
if (-not ([int]::TryParse($portText, [ref]$portValue)) -or $portValue -lt 1 -or $portValue -gt 65535) {
  Write-Host "Invalid PORT in .env: $portText" -ForegroundColor Red
  exit 1
}
$port = $portValue

$pidFile = Join-Path $root '.run\server.pid'
if (-not (Test-Path $pidFile)) {
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if ($listener) {
    Write-Host "Port $port is in use, but no managed PID file was found." -ForegroundColor Yellow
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
