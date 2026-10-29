@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

where gh >nul 2>nul
if errorlevel 1 (
  winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
  echo.
  echo GitHub araci kuruldu. Bu pencereyi kapatin, yeni bir komut penceresi acip yayinla.bat dosyasini tekrar calistirin.
  pause
  exit /b
)

gh auth status >nul 2>nul
if errorlevel 1 gh auth login --web --git-protocol https

echo * text=auto eol=lf> .gitattributes
if not exist .git git init -b main
call :attach
git add .
git commit -m "guncelleme"

git remote | findstr /r "." >nul
if errorlevel 1 gh repo create tahta-kilit --private --source . --remote origin

git branch -M main
git push -u origin main
if errorlevel 1 (
  echo Yukleme basarisiz oldu. Yukaridaki hatayi bana gonderin.
  pause
  exit /b 1
)

if not exist "%USERPROFILE%\.tahtakilit" mkdir "%USERPROFILE%\.tahtakilit"
git remote get-url origin > "%USERPROFILE%\.tahtakilit\repo.txt"

echo Derleme baslatiliyor, birkac saniye bekleyin...
timeout /t 15 /nobreak >nul
for /f %%i in ('gh run list --limit 1 --json databaseId --jq ".[0].databaseId"') do set "RUN_ID=%%i"

echo Derleme basladi, yaklasik 15-30 dakika surer. Pencereyi kapatmayin.
gh run watch %RUN_ID% --exit-status
if errorlevel 1 (
  echo.
  echo Derleme basarisiz oldu. Hata kaydini gormek icin su komutu calistirin:
  echo gh run view %RUN_ID% --log-failed
  pause
  exit /b 1
)

if exist cikti rmdir /s /q cikti
gh run download %RUN_ID% --dir cikti
echo.
echo Bitti. APK ve exe dosyalari cikti klasorunde.
start "" cikti
pause
exit /b 0

:attach
git remote | findstr /r "." >nul
if not errorlevel 1 exit /b 0
set "REPO_URL="
if exist "%USERPROFILE%\.tahtakilit\repo.txt" set /p REPO_URL=<"%USERPROFILE%\.tahtakilit\repo.txt"
if "%REPO_URL%"=="" for /f "delims=" %%u in ('gh repo view tahta-kilit --json url --jq .url 2^>nul') do set "REPO_URL=%%u"
if "%REPO_URL%"=="" exit /b 0
git remote add origin %REPO_URL%
git fetch origin main
git update-ref refs/heads/main FETCH_HEAD
git reset -q
exit /b 0
