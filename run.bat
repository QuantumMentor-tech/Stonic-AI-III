@echo off
setlocal
cd /d "%~dp0"

:: Clear ELECTRON_RUN_AS_NODE in case launched from an Electron-based IDE
set "ELECTRON_RUN_AS_NODE="

echo Starting Stonic AI Desktop App...

if not exist "node_modules" (
    echo Installing dependencies...
    call npm.cmd install
    if errorlevel 1 (
        echo Failed to install dependencies.
        pause
        exit /b 1
    )
)

call npm.cmd run electron:dev
if errorlevel 1 (
    echo.
    echo Stonic AI exited with an error.
    pause
    exit /b 1
)
