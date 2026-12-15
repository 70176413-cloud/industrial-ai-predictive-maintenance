@echo off
setlocal
chcp 65001 >nul
set PYTHONUTF8=1
set "ROOT=%~dp0"
cd /d "%ROOT%"
title Industrial AI - Setup

echo ==================================================
echo   INDUSTRIAL AI - Predictive Maintenance Platform
echo ==================================================
echo.

rem ---------- 1. check Python ----------
set "PY="
py -3 --version >nul 2>&1 && set "PY=py -3"
if not defined PY ( python --version >nul 2>&1 && set "PY=python" )
if not defined PY goto :nopython

rem ---------- 2. check Node.js ----------
node --version >nul 2>&1
if errorlevel 1 goto :nonode
call npm --version >nul 2>&1
if errorlevel 1 goto :nonode

rem ---------- 3. backend environment ----------
if not exist "backend\.venv\Scripts\python.exe" (
  echo [1/5] Creating Python environment - first run only...
  %PY% -m venv backend\.venv
  if errorlevel 1 goto :fail
)
set "VPY=%ROOT%backend\.venv\Scripts\python.exe"

if not exist "backend\.venv\.deps_installed" (
  echo [2/5] Installing Python packages - first run only, can take a few minutes...
  "%VPY%" -m pip install --upgrade pip >nul
  "%VPY%" -m pip install -r backend\requirements.txt
  if errorlevel 1 goto :fail
  echo ok> "backend\.venv\.deps_installed"
) else (
  echo [2/5] Python packages already installed.
)

rem ---------- 4. run the notebook + export models (skipped if nothing changed) ----------
echo [3/5] Running your notebook and exporting the trained models...
pushd backend
"%VPY%" notebook_runner.py
set "NBRC=%errorlevel%"
popd
if not "%NBRC%"=="0" goto :nbfail

rem ---------- 5. frontend packages ----------
if not exist "frontend\node_modules" (
  echo [4/5] Installing frontend packages - first run only...
  pushd frontend
  call npm install --no-audit --no-fund
  set "NPMRC=%errorlevel%"
  popd
  if not "%NPMRC%"=="0" goto :fail
) else (
  echo [4/5] Frontend packages already installed.
)

rem ---------- 6. start everything ----------
echo [5/5] Starting the servers...
start "Industrial AI - Backend API" /D "%ROOT%backend" cmd /k ""%VPY%" -m uvicorn main:app --host 127.0.0.1 --port 8000"
start "Industrial AI - Frontend" /D "%ROOT%frontend" cmd /k "npm run dev -- --host 127.0.0.1"
echo Waiting for the servers to start...
timeout /t 8 /nobreak >nul
start "" "http://127.0.0.1:5173"
echo.
echo The app is opening in your browser: http://127.0.0.1:5173
echo To stop it, close the two black server windows.
echo.
pause
exit /b 0

:nopython
echo ERROR: Python 3.10 or newer was not found.
echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH", then run start.bat again.
pause
exit /b 1

:nonode
echo ERROR: Node.js was not found.
echo Install the LTS version from https://nodejs.org/ then run start.bat again.
pause
exit /b 1

:nbfail
echo.
echo ERROR: the notebook could not be executed. See the message above for the failing cell.
echo Details are also saved in backend\artifacts\error.json
pause
exit /b 1

:fail
echo.
echo ERROR: setup failed. Read the messages above, fix the problem, then run start.bat again.
pause
exit /b 1
