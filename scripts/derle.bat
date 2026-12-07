@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.." || exit /b 1

echo === Smartboard Lock: bu bilgisayarda Windows tahta uygulamasi (exe) derleme ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js yok. https://nodejs.org adresinden LTS surumunu kurup tekrar calistirin.
  pause
  exit /b 1
)

set "API_URL="
if exist api-url.txt set /p API_URL=<api-url.txt
if "%API_URL%"=="" (
  echo UYARI: api-url.txt bos. Once kur.bat ile sunucuyu kurun; yoksa uygulama sunucuyu bulamaz.
  choice /m "Yine de devam edilsin mi"
  if errorlevel 2 exit /b 1
)

where cargo >nul 2>nul
if errorlevel 1 (
  echo Rust kuruluyor, birkac dakika surer...
  winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements
  echo.
  echo Rust kuruldu. Bu pencereyi kapatip yeni bir pencerede derle.bat dosyasini tekrar calistirin.
  pause
  exit /b 0
)

where link >nul 2>nul
if errorlevel 1 (
  if not exist "%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" (
    echo Visual Studio C++ derleme araclari kuruluyor, 10-20 dakika surebilir...
    winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
    echo.
    echo Kurulum bitti. Bilgisayari yeniden baslatip derle.bat dosyasini tekrar calistirin.
    pause
    exit /b 0
  )
)

call npm install
if errorlevel 1 goto :hata

pushd apps\board\ui
call npx tauri build --bundles nsis -- --features embedded
set "SONUC=%errorlevel%"
popd
if not "%SONUC%"=="0" goto :hata

if exist cikti-pc rmdir /s /q cikti-pc
mkdir cikti-pc
copy /y target\release\bundle\nsis\*.exe cikti-pc\ >nul
echo.
echo Bitti. Kurulum dosyasi cikti-pc klasorunde.
start "" cikti-pc
pause
exit /b 0

:hata
echo.
echo Derleme basarisiz oldu. Yukaridaki son satirlari (parolasiz) bana gonderin.
pause
exit /b 1
