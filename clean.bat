@echo off
REM ============================================
REM Flagsmith Experiment Starter - Clean Script
REM ============================================
REM WARNING: This removes ALL data including database!

echo.
echo ============================================
echo  Flagsmith Experiment Starter - CLEAN
echo ============================================
echo.
echo WARNING: This will remove ALL data including:
echo   - PostgreSQL database (all flags, experiments, users)
echo   - Docker volumes
echo.
echo Are you sure you want to continue? (y/N)
set /p confirm=
if /i not "%confirm%"=="y" (
    echo Cancelled.
    pause
    exit /b 0
)

echo.
echo [1/2] Stopping services...
docker compose down

echo [2/2] Removing volumes...
docker compose down -v

echo.
echo ============================================
echo  All data removed!
echo ============================================
echo.
pause