@echo off
cd /d "%~dp0"
echo ========================================
echo  Ki-Sabor V2 - Tunel LocalTunnel
echo ========================================
echo.
echo Este script expoe o frontend na internet.
echo Mantenha o backend e o frontend rodando.
echo.
echo Acesse no celular de qualquer lugar:
echo   (URL sera exibida abaixo pelo LocalTunnel)
echo.
echo Pressione Ctrl+C para encerrar o tunel.
echo ========================================
echo.

npx localtunnel --port 5173
