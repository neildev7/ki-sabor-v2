@echo off
chcp 65001 >nul
title Tunel Cloudflare - Auto-reinicio a cada 6 horas

echo ========================================
echo  Tunel Cloudflare com auto-reinicio
echo ========================================
echo.
echo Porta: 5173 (frontend Vite)
echo Intervalo de reinicio: 6 horas
echo.
echo Pressione CTRL+C para parar.
echo.

:loop
echo [%date% %time%] Iniciando tunel Cloudflare...
npx cloudflared tunnel --url http://localhost:5173

echo [%date% %time%] Tunel encerrou ou caiu.
echo [%date% %time%] Aguardando 6 horas antes de reiniciar...
timeout /t 21600 /nobreak >nul
echo [%date% %time%] Reiniciando tunel...
goto loop
