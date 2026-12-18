@echo off
cd /d "%~dp0app" || exit /b 1
if not exist "node_modules\electron\dist\electron.exe" (
  call npm.cmd ci --no-fund --no-audit
  if not errorlevel 1 call node "node_modules\electron\install.js"
  if errorlevel 1 (
    echo Verifique a instalacao do Node.js e a conexao com a internet.
    pause
    exit /b 1
  )
)
start "" "%~dp0app\node_modules\electron\dist\electron.exe" "%~dp0app"
exit /b
