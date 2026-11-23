@echo off
setlocal
cd /d "%~dp0"

set "NODE=%~dp0.tools\node\node.exe"

if not exist "%NODE%" (
  where node >nul 2>nul
  if errorlevel 1 (
    echo Node.js nao encontrado.
    echo Coloque o Node portatil em .tools\node ou instale o Node.js LTS.
    pause
    exit /b 1
  )
  set "NODE=node"
)

echo.
echo Iniciando quiz ao vivo...
echo Apresentador: http://localhost:3000/presenter.html
echo Plateia:      http://localhost:3000/
echo.
"%NODE%" server.js
pause
