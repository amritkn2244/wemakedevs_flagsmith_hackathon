@echo off
REM ============================================
REM Flagsmith Experiment Starter - Start Script
REM ============================================

echo.
echo ============================================
echo  Flagsmith Experiment Starter - Starting
echo ============================================
echo.

REM Check if Docker is running
docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker is not running. Please start Docker Desktop first.
    echo.
    pause
    exit /b 1
)

echo [1/4] Starting Flagsmith services...
docker compose up -d

echo.
echo [2/4] Waiting for Flagsmith to be healthy...
:wait_health
curl -sf http://localhost:8000/health/liveness/ >nul 2>&1
if errorlevel 1 (
    echo    Waiting for Flagsmith API...
    timeout /t 3 /nobreak >nul
    goto wait_health
)

echo [3/4] Flagsmith is ready at http://localhost:8000
echo.
echo [4/4] Next steps:
echo     Run 'make bootstrap' to set up experiment
echo     Run 'make dev' to start demo app
echo     Run 'make simulate' to send test traffic
echo.
echo ============================================
echo  All services started successfully!
echo ============================================
echo.
pause