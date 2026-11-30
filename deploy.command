#!/bin/bash
# Apex - pubblicazione (versione Mac di deploy.bat): doppio clic nel Finder.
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
echo "===== Apex: pubblicazione ====="
echo

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js non è installato. Scaricalo da https://nodejs.org (versione LTS), poi rilancia."
  errore
fi

if [ -d .git ] && command -v git >/dev/null 2>&1; then
  echo "[1/5] Scarico gli aggiornamenti del codice..."
  git pull --ff-only
fi

echo "[2/5] Installo le dipendenze..."
npm install --no-audit --no-fund || errore

echo "[3/5] Controllo l'accesso a Firebase..."
if ! npx firebase projects:list >/dev/null 2>&1; then
  echo "Si apre il browser: accedi con il tuo account Google."
  npx firebase login || errore
fi
if [ ! -f .firebaserc ]; then
  echo "Scegli il progetto Firebase di Apex e come alias scrivi: default"
  npx firebase use --add || errore
fi

echo "[4/5] Scarico la configurazione dell'app web..."
node scripts/setup-env.mjs || errore

echo "[5/5] Costruisco e pubblico l'app..."
npm run deploy || errore

echo
echo "===== Fatto! ====="
echo "Apri l'indirizzo \"Hosting URL\" qui sopra e ricarica la pagina due volte."
echo
read -r -p "Premi Invio per chiudere..."
