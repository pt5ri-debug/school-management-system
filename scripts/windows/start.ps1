$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $root

function Fail($message) {
  Write-Host ""
  Write-Host "ERROR: $message" -ForegroundColor Red
  exit 1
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

$listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($listener) {
  $lan = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    Select-Object -First 1 -ExpandProperty IPAddress
  Write-Host "The school system is already running." -ForegroundColor Yellow
  Write-Host "Local: http://localhost:3000"
  if ($lan) { Write-Host "LAN:   http://${lan}:3000" }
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

New-Item -ItemType Directory -Force (Join-Path $root 'logs') | Out-Null
New-Item -ItemType Directory -Force (Join-Path $root '.run') | Out-Null

Write-Host "Applying database migrations..."
& npm run prisma:migrate:deploy
if ($LASTEXITCODE -ne 0) {
  Fail "Database migration failed. Review the output above."
}

$stdout = Join-Path $root 'logs\server.out.log'
$stderr = Join-Path $root 'logs\server.err.log'
$env:NODE_ENV = 'production'
$env:NEXT_TELEMETRY_DISABLED = '1'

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
  if (Test-NetConnection -ComputerName 127.0.0.1 -Port 3000 -InformationLevel Quiet) {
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

$lan = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object -First 1 -ExpandProperty IPAddress

Write-Host ""
Write-Host "School Management System is running." -ForegroundColor Green
Write-Host "Local: http://localhost:3000"
if ($lan) {
  Write-Host "LAN:   http://${lan}:3000"
} else {
  Write-Host "LAN:   no private IPv4 address was detected."
}
Write-Host ""
Write-Host "LAN access is unauthenticated until Task 004. Use a trusted private school network only." -ForegroundColor Yellow
Write-Host "To stop: run Stop-School-System.bat"
