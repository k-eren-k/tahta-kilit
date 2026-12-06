@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.." || exit /b 1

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
git config user.name >nul 2>nul || git config user.name "Smartboard Lock"
git config user.email >nul 2>nul || git config user.email "tahta-kilit@users.noreply.github.com"
call :attach
git add .
git commit -m "guncelleme"

git remote | findstr /r "." >nul
if errorlevel 1 gh repo create tahta-kilit --private --source . --remote origin

where node >nul 2>nul
if not errorlevel 1 node tools\android-key\index.js

git branch -M main
set "REMOTE_MAIN="
set "REMOTE_REF_FILE=%TEMP%\tahta-kilit-remote-main-%RANDOM%.txt"
git ls-remote --heads origin main > "%REMOTE_REF_FILE%" 2>nul
if errorlevel 1 (
  del "%REMOTE_REF_FILE%" >nul 2>nul
  goto :push_error
)
for /f "tokens=1" %%i in ('type "%REMOTE_REF_FILE%"') do set "REMOTE_MAIN=%%i"
del "%REMOTE_REF_FILE%" >nul 2>nul
if defined REMOTE_MAIN (
  git fetch origin main
  if errorlevel 1 goto :push_error
  git rebase origin/main
  if errorlevel 1 goto :rebase_error
)

git push -u origin main
if errorlevel 1 (
  echo Uzak depoda yeni bir commit var, degisiklikler yeniden siralaniyor...
  git fetch origin main
  if errorlevel 1 goto :push_error
  git rebase origin/main
  if errorlevel 1 goto :rebase_error
  git push -u origin main
  if errorlevel 1 goto :push_error
)

if not exist "%USERPROFILE%\.tahtakilit" mkdir "%USERPROFILE%\.tahtakilit"
git remote get-url origin > "%USERPROFILE%\.tahtakilit\repo.txt"

for /f %%i in ('git rev-parse HEAD') do set "SHA=%%i"
echo Derleme baslatiliyor, birkac saniye bekleyin...
set "RUN_ID="
for /l %%n in (1,1,24) do if not defined RUN_ID call :findrun
if not defined RUN_ID (
  echo.
  echo GitHub derlemeyi baslatmadi. Depodaki Actions sekmesine bakin: gh repo view --web
  pause
  exit /b 1
)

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

:findrun
for /f %%i in ('gh run list --commit %SHA% --limit 1 --json databaseId --jq ".[0].databaseId // empty" 2^>nul') do set "RUN_ID=%%i"
if not defined RUN_ID timeout /t 5 /nobreak >nul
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

:rebase_error
echo.
echo Uzak degisikliklerle bir cakisma olustu. Dosyalari duzeltip "git add ." ve "git rebase --continue" calistirin.
echo Vazgecmek icin "git rebase --abort" kullanabilirsiniz. Ardindan yayinla.bat dosyasini tekrar calistirin.
pause
exit /b 1

:push_error
echo Yukleme basarisiz oldu. Internet, GitHub yetkisi ve "git status" ciktisini kontrol edin.
pause
exit /b 1
