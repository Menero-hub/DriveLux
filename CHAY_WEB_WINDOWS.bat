@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22.13+ is required. Install from https://nodejs.org/
  pause
  exit /b 1
)
echo.
echo DriveLux local website
node --version
echo Open http://localhost:3000 in your browser.
echo.
node --env-file-if-exists=.env backend/server.mjs
pause
