@echo off
setlocal
cd /d "%~dp0"
title DeskFlow CRM - Startup

echo.
echo  ==========================================
echo       DeskFlow CRM - Customer Support System
echo  ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed.
  echo Please install Node.js LTS version 20 or newer from https://nodejs.org/
  echo Then run START.bat again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js LTS and try again.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo ERROR: This project requires Node.js 20 or newer.
  echo Your installed version is:
  node -v
  pause
  exit /b 1
)

if not exist node_modules (
  echo First-time setup: installing project packages...
  echo An internet connection is required for this one-time step.
  call npm install
  if errorlevel 1 (
    echo.
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Building the application...
call npm run build
if errorlevel 1 (
  echo.
  echo Build failed. Please check the error above.
  pause
  exit /b 1
)

echo.
echo Starting DeskFlow CRM...
echo The browser will open at http://localhost:5050
echo Keep this window open while using the application.
echo.
start "" http://localhost:5050
call npm start

echo.
echo DeskFlow CRM has stopped.
pause
endlocal