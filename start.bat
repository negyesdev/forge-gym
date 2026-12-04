@echo off
chcp 65001 >nul
title Forge Gym szerver
cd /d "%~dp0"

rem ------------------------------------------------------------
rem  Forge Gym inditasa Windowson (pendriverol is)
rem  1. Ha van hordozhato Node a "node" mappaban, azt hasznalja
rem  2. Ha van kicsomagolt "node-v...-win-x64" mappa, azt hasznalja
rem  3. Kulonben a gepre telepitett Node.js-t
rem  Készítette: Kovács Norbert, Sánta Norbert, László Csanád
rem ------------------------------------------------------------

set "NODEDIR="
if exist "%~dp0node\node.exe" set "NODEDIR=%~dp0node"
if not defined NODEDIR for /d %%D in ("%~dp0node-v*-win-x64") do if exist "%%~fD\node.exe" set "NODEDIR=%%~fD"
if defined NODEDIR set "PATH=%NODEDIR%;%PATH%"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo  HIBA: Nem talalhato Node.js.
  echo  Telepitsd a gepre: https://nodejs.org
  echo  vagy toltsd le a Windows .zip valtozatot es csomagold ki
  echo  ebbe a mappaba "node" neven. Reszletek: README.md
  echo.
  pause
  exit /b 1
)

echo  Node.js verzio:
node -v

if not exist "node_modules\" (
  echo.
  echo  Fuggosegek telepitese, ehhez internet kell - csak az elso inditaskor...
  call npm install --omit=dev
  if errorlevel 1 (
    echo  HIBA: az npm install nem sikerult.
    pause
    exit /b 1
  )
)

if "%PORT%"=="" set "PORT=3000"

rem Bongeszo megnyitasa 2 masodperc mulva, amikor a szerver mar fut
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"

node server.js
pause
