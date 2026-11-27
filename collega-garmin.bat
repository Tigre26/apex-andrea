@echo off
chcp 65001 >nul
title Apex - collega Garmin
cd /d "%~dp0"

echo.
echo ===== Apex: collegamento a Garmin Connect =====
echo Serve un account Cloudflare gratuito e la tua chiave Garmin Personal API.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js non e' installato. Scaricalo da https://nodejs.org ^(versione LTS^), poi rilancia.
  goto :errore
)

echo [1/5] Installo gli strumenti di Cloudflare...
pushd worker
call npm install --no-audit --no-fund
if errorlevel 1 ( popd & goto :errore )

echo [2/5] Controllo l'accesso a Cloudflare...
call npx wrangler whoami 2>nul | findstr /i /c:"You are logged in" >nul
if errorlevel 1 (
  echo Si apre il browser: accedi a Cloudflare e premi "Allow".
  call npx wrangler login
  if errorlevel 1 ( popd & goto :errore )
)
popd

echo [3/5] Pubblico il ponte su Cloudflare...
echo Se chiede di scegliere un sottodominio workers.dev, scrivi un nome a piacere ^(es. il tuo nome^).
node scripts\garmin-deploy.mjs
if errorlevel 1 goto :errore

echo.
echo [4/5] Chiave Garmin
echo Copia la chiave da Garmin Connect, poi incollala qui sotto con il tasto destro e premi Invio.
echo ^(Mentre la incolli non si vede nulla: e' normale.^)
pushd worker
call npx wrangler secret put GARMIN_API_KEY
if errorlevel 1 ( popd & goto :errore )
popd

echo.
echo [5/5] Ricostruisco e pubblico l'app...
call npm run deploy
if errorlevel 1 goto :errore

echo.
echo ===== Fatto! =====
echo Apri l'app, vai su Importa e premi "Importa tutto lo storico".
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
