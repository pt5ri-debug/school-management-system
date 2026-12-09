@echo off
setlocal
cd /d "%~dp0"
if not defined HOST set HOST=127.0.0.1
if not defined PORT set PORT=3000
if not exist "SchoolData\logs" mkdir "SchoolData\logs"
echo [%date% %time%] Checking http://%HOST%:%PORT%/api/health>>"SchoolData\logs\health-check.log"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri ('http://' + $env:HOST + ':' + $env:PORT + '/api/health') -TimeoutSec 10; Write-Host ('Health status: ' + $r.StatusCode); Write-Host $r.Content; Add-Content -Path 'SchoolData\logs\health-check.log' -Value ('[OK] ' + $r.StatusCode + ' ' + $r.Content); exit 0 } catch { Write-Host ('Health check failed: ' + $_.Exception.Message); Add-Content -Path 'SchoolData\logs\health-check.log' -Value ('[FAIL] ' + $_.Exception.Message); exit 1 }"
if errorlevel 1 pause
endlocal
