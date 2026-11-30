#!/bin/bash
# Apex - aggiornamento senza Git e senza account GitHub (Mac).
# Scarica l'ultima versione dell'app, la copia in questa cartella tenendo la TUA configurazione, poi ripubblica.
cd "$(dirname "$0")" || exit 1

ZIP_URL="https://github.com/Tigre26/apex_app/archive/refs/heads/claude/bold-pasteur-avlvwd.zip"
# File con i dati del tuo progetto: non vengono mai sovrascritti
KEEP=(.firebaserc .env.local firestore.rules worker/wrangler.toml src/garmin-config.json)

errore() {
  echo
  echo "===== Qualcosa è andato storto ====="
  echo "Copia il messaggio qui sopra e mandalo a chi ti ha dato l'app."
  echo
  read -r -p "Premi Invio per chiudere..."
  exit 1
}

echo
echo "===== Apex: aggiornamento ====="
echo

if [ -d .git ]; then
  echo "Questa cartella usa Git: per aggiornare basta deploy.command."
  exec bash ./deploy.command
fi

TMP="$(mktemp -d)" || errore
trap 'rm -rf "$TMP"' EXIT

echo "[1/3] Scarico l'ultima versione..."
curl -fL --progress-bar -o "$TMP/apex.zip" "$ZIP_URL" || errore
unzip -q "$TMP/apex.zip" -d "$TMP" || errore
SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d -name 'apex_app-*' | head -n 1)"
[ -n "$SRC" ] || errore

echo "[2/3] Copio le novità (la tua configurazione resta com'è)..."
EXCL=()
for f in "${KEEP[@]}"; do
  [ -e "$f" ] && EXCL+=(--exclude "/$f")
done
rsync -a "${EXCL[@]}" "$SRC/" ./ || errore

echo "[3/3] Pubblico l'app aggiornata..."
bash ./deploy.command
