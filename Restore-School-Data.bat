@echo off
setlocal
cd /d "%~dp0"

echo WARNING: Restore replaces the current database and uploaded documents.
echo A verified safety backup of the current data is created first.
set /p CONFIRM=Type RESTORE to continue: 
if /I not "%CONFIRM%"=="RESTORE" (
  echo Restore cancelled.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo ERROR: Dependencies are missing. Run: npm ci
  pause
  exit /b 1
)

if "%~1"=="" (
  call npm run restore -- --confirm RESTORE
) else (
  call npm run restore -- --backup "%~1" --confirm RESTORE
)
if errorlevel 1 (
  echo Restore failed. Review the message above.
  pause
  exit /b 1
)

echo Restore completed successfully.
pause
endlocal
