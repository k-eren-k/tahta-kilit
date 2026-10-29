@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup bu dosyayi tekrar calistirin.
  pause
  exit /b 1
)

call npm install
node tools\kur\index.js --guncelle
if errorlevel 1 (
  echo.
  echo Guncelleme yarida kaldi. Yukaridaki mesaji bana gonderin.
  pause
  exit /b 1
)

call yayinla.bat
