@echo off
chcp 65001 >nul
title Apex - pubblicazione
cd /d "%~dp0"

echo.
echo ===== Apex: pubblicazione =====
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js non e' installato. Scaricalo da https://nodejs.org ^(versione LTS^), poi rilancia.
  goto :errore
)

where git >nul 2>nul
if not errorlevel 1 (
  echo [1/5] Scarico gli aggiornamenti del codice...
  git pull --ff-only
)

echo [2/5] Installo le dipendenze...
call npm install --no-audit --no-fund
if errorlevel 1 goto :errore

echo [3/5] Controllo l'accesso a Firebase...
call npx firebase projects:list >nul 2>nul
if errorlevel 1 (
  echo Si apre il browser: accedi con il tuo account Google.
  call npx firebase login
  if errorlevel 1 goto :errore
)
if not exist .firebaserc (
  echo Scegli il progetto Firebase di Apex e come alias scrivi: default
  call npx firebase use --add
  if errorlevel 1 goto :errore
)

echo [4/5] Scarico la configurazione dell'app web...
node scripts\setup-env.mjs
if errorlevel 1 goto :errore

echo [5/5] Costruisco e pubblico l'app...
call npm run deploy
if errorlevel 1 goto :errore

echo.
echo ===== Fatto! =====
echo Apri l'indirizzo "Hosting URL" qui sopra e ricarica la pagina due volte.
echo.
pause
exit /b 0

:errore
echo.
echo ===== Qualcosa e' andato storto =====
echo Copia il messaggio qui sopra e mandalo a Claude.
echo.
pause
exit /b 1
