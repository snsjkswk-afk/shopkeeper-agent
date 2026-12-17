@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
docker info >nul 2>&1
if errorlevel 1 start "" "D:\Docker\Docker Desktop.exe"
for /l %%i in (1,1,60) do (
  docker info >nul 2>&1 && goto ready
  timeout /t 2 >nul
)
echo Docker Desktop unavailable
pause
exit /b 1
:ready
docker start mysql elasticsearch qdrant embedding || (pause & exit /b 1)
curl.exe -fsS http://127.0.0.1:8000/openapi.json >nul 2>&1 || start "Shopkeeper API" ".venv\Scripts\python.exe" local_api.py
cd frontend
curl.exe -fsS http://127.0.0.1:5173/ >nul 2>&1 || start "Shopkeeper UI" cmd.exe /k npm run dev -- --host 127.0.0.1 --strictPort
for /l %%i in (1,1,60) do (
  curl.exe -fsS http://127.0.0.1:8000/openapi.json >nul 2>&1 && curl.exe -fsS http://127.0.0.1:5173/ >nul 2>&1 && goto open
  timeout /t 1 >nul
)
echo Check API and UI windows
pause
exit /b 1
:open
start "" http://127.0.0.1:5173/
