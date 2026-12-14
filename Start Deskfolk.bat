@echo off
cd /d "%~dp0"
if not exist node_modules\marked (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
node server.js --open
if not errorlevel 1 exit /b
:failed
pause
