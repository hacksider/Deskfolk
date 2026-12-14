@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\Deskfolk.ps1" Install
set "result=%errorlevel%"
pause
exit /b %result%
