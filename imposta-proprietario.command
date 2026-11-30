#!/bin/bash
# Apex - imposta il proprietario (versione Mac di imposta-proprietario.bat): doppio clic nel Finder.
cd "$(dirname "$0")" || exit 1

errore() {
  echo
  echo "===== Qualcosa è andato storto ====="
  echo "Copia il messaggio qui sopra e mandalo a chi ti ha dato l'app."
  echo
  read -r -p "Premi Invio per chiudere..."
  exit 1
}

echo
echo "===== Apex: imposta il proprietario ====="
echo "Apri l'app, accedi con Google, premi \"Copia UID\"."
echo
read -r -p "Incolla qui l'UID (Cmd+V) e premi Invio: " APEXUID
APEXUID="$(echo "$APEXUID" | tr -d '[:space:]')"
[ -z "$APEXUID" ] && errore

npm run set-owner -- "$APEXUID" || errore

echo "Pubblico le regole di sicurezza..."
npx firebase deploy --only firestore:rules || errore

echo
echo "===== Fatto! Torna all'app e premi \"Riprova\". ====="
echo
read -r -p "Premi Invio per chiudere..."
