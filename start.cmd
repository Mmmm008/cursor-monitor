@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>&1 || goto fail
node scripts/launch.mjs
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check Node.js 22.18+ or 24 LTS and npm. See README.md.
pause
exit /b 1
