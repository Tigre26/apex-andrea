#!/bin/bash
# Apex - collegamento a Garmin Connect (versione Mac di collega-garmin.bat): doppio clic nel Finder.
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
echo "===== Apex: collegamento a Garmin Connect ====="
echo "Serve un account Cloudflare gratuito e la tua chiave Garmin Personal API."
echo

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js non è installato. Scaricalo da https://nodejs.org (versione LTS), poi rilancia."
  errore
fi

echo "[1/5] Installo gli strumenti di Cloudflare..."
(cd worker && npm install --no-audit --no-fund) || errore

echo "[2/5] Controllo l'accesso a Cloudflare..."
if ! (cd worker && npx wrangler whoami 2>/dev/null | grep -qi "You are logged in"); then
  echo "Si apre il browser: accedi a Cloudflare e premi \"Allow\"."
  (cd worker && npx wrangler login) || errore
fi

echo "[3/5] Pubblico il ponte su Cloudflare..."
echo "Se chiede di scegliere un sottodominio workers.dev, scrivi un nome a piacere (es. il tuo nome)."
node scripts/garmin-deploy.mjs || errore

echo
echo "[4/5] Chiave Garmin"
echo "Copia la chiave da Garmin Connect, poi incollala qui sotto con Cmd+V e premi Invio."
echo "(Mentre la incolli non si vede nulla: è normale.)"
(cd worker && npx wrangler secret put GARMIN_API_KEY) || errore

echo
echo "[5/5] Ricostruisco e pubblico l'app..."
npm run deploy || errore

echo
echo "===== Fatto! ====="
echo "Apri l'app, vai su Importa e premi \"Importa tutto lo storico\"."
echo
read -r -p "Premi Invio per chiudere..."
