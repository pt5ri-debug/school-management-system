@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules" (
  echo ERROR: Dependencies are missing. Run: npm ci
  pause
  exit /b 1
)
call npm run verify:backup
if errorlevel 1 (
  echo Backup verification failed. Review the message above.
  pause
  exit /b 1
)
echo Backup verification completed successfully.
pause
endlocal
