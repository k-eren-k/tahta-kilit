@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.." || exit /b 1

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup bu dosyayi tekrar calistirin.
  pause
  exit /b 1
)

call npm install
set "TAHTA_VERCEL_PROJECT=smkcpanadolu"
node tools\deploy\index.js
if errorlevel 1 (
  echo.
  echo Kurulum yarida kaldi. Yukaridaki mesaji bana gonderin.
  pause
  exit /b 1
)

call "%~dp0yayinla.bat"
