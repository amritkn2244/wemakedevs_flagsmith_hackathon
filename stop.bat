@echo off
REM ============================================
REM Flagsmith Experiment Starter - Stop Script
REM ============================================

echo.
echo ============================================
echo  Flagsmith Experiment Starter - Stopping
echo ============================================
echo.

REM Check if Docker is running
docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker is not running.
    echo.
    pause
    exit /b 1
)

echo [1/2] Stopping Next.js dev server (if running)...
taskkill /f /im node.exe /fi "windowtitle eq *next*" >nul 2>&1
taskkill /f /im node.exe /fi "commandline eq *pnpm*dev*" >nul 2>&1

echo [2/2] Stopping Flagsmith services...
docker compose down

echo.
echo ============================================
echo  All services stopped successfully!
echo ============================================
echo.
pause