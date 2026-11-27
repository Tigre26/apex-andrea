@echo off
chcp 65001 >nul
title Apex - imposta proprietario
cd /d "%~dp0"

echo.
echo ===== Apex: imposta il proprietario =====
echo Apri l'app, accedi con Google, premi "Copia UID".
echo.
set "APEXUID="
set /p "APEXUID=Incolla qui l'UID (tasto destro) e premi Invio: "
if "%APEXUID%"=="" goto :errore

call npm run set-owner -- %APEXUID%
if errorlevel 1 goto :errore

echo Pubblico le regole di sicurezza...
call npx firebase deploy --only firestore:rules
if errorlevel 1 goto :errore

echo.
echo ===== Fatto! Torna all'app e premi "Riprova". =====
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
