@echo off
cd /d "%~dp0"
echo ========================================
echo  Ki-Sabor V2 - Iniciando ambiente local
echo ========================================

echo.
echo [1/3] Verificando backend...
cd backend
if not exist node_modules (
    echo Instalando dependencias do backend...
    npm ci
)

echo.
echo [2/3] Iniciando backend na porta 3000...
start "backend" cmd /k "npm start"

timeout /t 5 >nul

echo.
echo [3/3] Iniciando frontend na porta 5173..
cd ..\frontend
if not exist node_modules (
    echo Instalando dependencias do frontend...
    npm ci
)
start "frontend" cmd /k "npm run dev -- --host 0.0.0.0"

echo.
echo ========================================
echo  AMBIENTE INICIADO
echo ========================================
echo.
echo Acesse no PC:
echo   Frontend: http://localhost:5173
echo   Backend:  http://localhost:3000/api/health
echo.
echo Acesse pelo celular (mesma Wi-Fi):
echo   Frontend: http://192.168.1.9:5173
echo   Backend:  http://192.168.1.9:3000/api/health
echo.
echo Para expor na internet (qualquer dispositivo):
echo   Rode: npx cloudflared tunnel --url http://localhost:5173
echo ========================================
pause
