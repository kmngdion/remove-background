@echo off
echo =======================================
echo  Magic Background Remover - Installer
echo =======================================
echo.
echo Menginstall dependencies (FastAPI, transparent-background, dll)...
pip install -r backend\requirements.txt

echo.
echo Menjalankan Backend FastAPI...
cd backend
start "FastAPI Server" cmd /k "python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000"

echo.
echo Menunggu server siap...
timeout /t 5 /nobreak

echo.
echo Membuka Frontend di Browser...
start http://localhost:8000
