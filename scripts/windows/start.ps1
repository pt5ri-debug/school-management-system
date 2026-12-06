$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$appRoot = Join-Path $root 'apps\web'
Set-Location $root

function Fail($message) {
  Write-Host ""
  Write-Host "ERROR: $message" -ForegroundColor Red
  exit 1
}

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

function Get-LanAddress {
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike '127.*' -and
      $_.IPAddress -notlike '169.254.*'
    } |
    Select-Object -First 1 -ExpandProperty IPAddress
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Fail "Node.js was not found on PATH. Install Node.js 24 LTS and reopen PowerShell."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Fail "npm was not found on PATH. Install Node.js 24 LTS and reopen PowerShell."
}
if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Fail "Dependencies are missing. Run: npm ci"
}
if (-not (Test-Path (Join-Path $root '.env'))) {
  Fail "Configuration file .env is missing. Copy .env.example to .env and set the values."
}
if (-not (Test-Path (Join-Path $root 'apps\web\.next'))) {
  Fail "The application is not built. Run: npm run build"
}

$portText = Read-DotEnvValue 'PORT'
if ([string]::IsNullOrWhiteSpace($portText)) { $portText = '3000' }
$portValue = 0
if (-not ([int]::TryParse($portText, [ref]$portValue)) -or $portValue -lt 1 -or $portValue -gt 65535) {
  Fail "PORT must be an integer between 1 and 65535. Current value: $portText"
}
$port = $portValue

$hostName = Read-DotEnvValue 'HOST'
if ([string]::IsNullOrWhiteSpace($hostName)) { $hostName = '127.0.0.1' }
$hostName = $hostName.Trim().ToLowerInvariant()
$loopbackHosts = @('127.0.0.1', 'localhost', '::1')
$isLoopback = $loopbackHosts -contains $hostName
$allowLan = (Read-DotEnvValue 'ALLOW_UNAUTHENTICATED_LAN') -eq 'true'

if (-not $isLoopback -and -not $allowLan) {
  $message = "HOST=$hostName would expose the application on the LAN, but authentication is not implemented.`n" +
    "Use HOST=127.0.0.1 for local access. For isolated pre-authentication testing only, set ALLOW_UNAUTHENTICATED_LAN=true."
  Fail $message
}

$probeHost = if ($hostName -eq '0.0.0.0' -or $hostName -eq '::') { '127.0.0.1' } else { $hostName }
$localHost = if ($hostName -eq '0.0.0.0' -or $hostName -eq '::') { 'localhost' } else { $hostName }
$localUrl = "http://${localHost}:$port"

$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  Write-Host "The school system is already running on port $port." -ForegroundColor Yellow
  Write-Host "Local: $localUrl"
  if (-not $isLoopback) {
    $lanAddress = if ($hostName -eq '0.0.0.0' -or $hostName -eq '::') { Get-LanAddress } else { $hostName }
    if ($lanAddress) { Write-Host "LAN:   http://${lanAddress}:$port" }
  }
  exit 0
}

$pidFile = Join-Path $root '.run\server.pid'
if (Test-Path $pidFile) {
  $existingPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($existingPid -and (Get-Process -Id $existingPid -ErrorAction SilentlyContinue)) {
    Fail "A managed server process is already running (PID $existingPid). Run Stop-School-System.bat first."
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

$logDirValue = Read-DotEnvValue 'LOG_DIR'
if ([string]::IsNullOrWhiteSpace($logDirValue)) { $logDirValue = '../../SchoolData/logs' }
$logDir = if ([System.IO.Path]::IsPathRooted($logDirValue)) {
  $logDirValue
} else {
  [System.IO.Path]::GetFullPath((Join-Path $appRoot $logDirValue))
}
New-Item -ItemType Directory -Force $logDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $root '.run') | Out-Null

Write-Host "Applying database migrations..."
& npm run prisma:migrate:deploy
if ($LASTEXITCODE -ne 0) {
  Fail "Database migration failed. Review the output above."
}

$stdout = Join-Path $logDir 'server.out.log'
$stderr = Join-Path $logDir 'server.err.log'
$env:NODE_ENV = 'production'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:HOST = $hostName
$env:PORT = "$port"
if ($allowLan) {
  $env:ALLOW_UNAUTHENTICATED_LAN = 'true'
} else {
  $env:ALLOW_UNAUTHENTICATED_LAN = 'false'
}

$process = Start-Process -FilePath 'cmd.exe' `
  -ArgumentList '/d /c "npm run start:local"' `
  -WorkingDirectory $root `
  -WindowStyle Hidden `
  -RedirectStandardOutput $stdout `
  -RedirectStandardError $stderr `
  -PassThru

Set-Content -Path $pidFile -Value $process.Id -Encoding ascii

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 2
  if (Test-NetConnection -ComputerName $probeHost -Port $port -InformationLevel Quiet) {
    $ready = $true
    break
  }
  if ($process.HasExited) { break }
}

if (-not $ready) {
  Write-Host "The server did not start." -ForegroundColor Red
  if (Test-Path $stderr) { Get-Content $stderr -Tail 40 }
  if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  exit 1
}

Write-Host ""
Write-Host "School Management System is running." -ForegroundColor Green
Write-Host "Local: $localUrl"
if (-not $isLoopback) {
  $lanAddress = if ($hostName -eq '0.0.0.0' -or $hostName -eq '::') { Get-LanAddress } else { $hostName }
  if ($lanAddress) {
    Write-Host "LAN:   http://${lanAddress}:$port"
  } else {
    Write-Host "LAN:   no private IPv4 address was detected."
  }
  Write-Host ""
  Write-Host "WARNING: LAN access is unauthenticated until Task 004. Use only a trusted private network." -ForegroundColor Yellow
} else {
  Write-Host "LAN:   disabled (local-only default)."
  Write-Host ""
  Write-Host "LAN access is blocked until authentication is implemented and verified." -ForegroundColor Yellow
}
Write-Host "To stop: run Stop-School-System.bat"
