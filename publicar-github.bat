@echo off
setlocal
cd /d "%~dp0"

set "GIT=%~dp0.tools\git\cmd\git.exe"
set "GH=%~dp0.tools\gh\gh.exe"

if not exist "%GIT%" (
  echo Git portatil nao encontrado em .tools\git
  pause
  exit /b 1
)
if not exist "%GH%" (
  echo GitHub CLI nao encontrado em .tools\gh
  pause
  exit /b 1
)

echo.
echo === Login no GitHub (abra o navegador e autorize) ===
"%GH%" auth login --web --git-protocol https
if errorlevel 1 (
  echo Falha no login.
  pause
  exit /b 1
)

echo.
echo === Criando repositorio e enviando codigo ===
"%GH%" repo create quiz-agentes-ao-vivo --public --source=. --remote=origin --push
if errorlevel 1 (
  echo Se o repo ja existe, tentando so o push...
  "%GIT%" push -u origin main
)

echo.
echo Repo:
"%GH%" repo view --web
echo.
echo PROXIMO PASSO para o celular funcionar de qualquer rede:
echo 1. Abra https://render.com e faca login com GitHub
echo 2. New + Web Service
echo 3. Conecte o repo quiz-agentes-ao-vivo
echo 4. Start Command: node server.js
echo 5. Deploy — use a URL .onrender.com no QR / celular
echo.
pause
