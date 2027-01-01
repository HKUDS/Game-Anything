@echo off
setlocal
set "game=%~dp0game\index.html"
if not exist "%game%" (
    echo Hoflabor nicht gefunden: "%game%"
    pause
    exit /b 1
)
start "" "%game%"
