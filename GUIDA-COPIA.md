# Apex: farsi una copia tutta propria

Questa guida serve a chi vuole la **sua** Apex, separata da quella dell'autore. Avrà il suo indirizzo web, il suo database Firebase e, se usa Garmin, il suo ponte Garmin. I dati restano solo suoi e non costa niente: bastano i piani gratuiti di Firebase (Spark) e di Cloudflare.

Ci vogliono circa 30–45 minuti. Va bene un PC Windows o un Mac.

> **Su Mac:** al posto dei file `.bat` usa quelli con lo stesso nome che finiscono in `.command` (`deploy.command`, `imposta-proprietario.command`, `collega-garmin.command`); al posto di PowerShell usa il Terminale, e per incollare usa Cmd+V. C'è anche il PDF `Guida-Apex-copia-Mac.pdf`, che non richiede nessun account GitHub: l'app si scarica come ZIP da https://github.com/Tigre26/apex_app/archive/refs/heads/claude/bold-pasteur-avlvwd.zip e si aggiorna con `bash aggiorna.command`, che tiene la propria configurazione.

---

## 0. Cosa serve

- Un **account Google**: sarà il proprietario dell'app e ci si accede.
- Un **account GitHub** (https://github.com/signup), per tenere il codice e ricevere gli aggiornamenti.
- Installati sul PC:
  - [Node.js](https://nodejs.org), la versione **LTS**;
  - [Git](https://git-scm.com/download/win), con le opzioni predefinite.
- Solo per la sincronizzazione automatica con Garmin:
  - un **account Cloudflare** gratuito (https://dash.cloudflare.com/sign-up);
  - la propria chiave **Garmin Connect Personal API**.

  Senza Garmin l'app funziona lo stesso: le uscite si importano dai file (FIT, GPX, ZIP dell'export Garmin o Strava).

## 1. Prendere il codice

1. Su GitHub apri `https://github.com/Tigre26/apex_app` e premi **Fork**. Così hai una copia del codice nel tuo account.
2. Sul PC apri un terminale (PowerShell) e scarica il tuo fork. Sostituisci `TUO-UTENTE` con il tuo nome GitHub:
   ```powershell
   git clone https://github.com/TUO-UTENTE/apex_app.git
   cd apex_app
   ```

## 2. Creare il progetto Firebase

Nella [console Firebase](https://console.firebase.google.com):

1. **Aggiungi progetto**, con un nome a piacere (es. `apex-mario`). Google Analytics non serve.
2. **Build → Authentication → Inizia → Metodo di accesso → Google → Attiva**, poi salva.
3. **Build → Firestore Database → Crea database**:
   - modalità **produzione**;
   - posizione in Europa (es. `eur3` o `europe-west8`).
4. **Impostazioni progetto** (rotellina) **→ Le tue app → icona `</>`**:
   - registra un'app web chiamata `Apex web`;
   - **non** attivare Firebase Hosting in questa schermata, lo fa lo script.
5. **Build → Hosting → Inizia**: basta premere avanti fino alla fine, i comandi mostrati non servono.

## 3. Pubblicare l'app

Nella cartella `apex_app` fai doppio clic su **`deploy.bat`**. Lo script:

1. installa le dipendenze;
2. apre il browser per accedere a Firebase: usa il tuo account Google;
3. chiede di **scegliere il progetto**: scegli quello appena creato e come alias scrivi `default`;
4. scarica da solo la configurazione dell'app (crea `.env.local`);
5. costruisce l'app e la pubblica.

Alla fine mostra l'indirizzo dell'app, **Hosting URL** (es. `https://apex-mario.web.app`).

## 4. Diventare il proprietario

1. Apri l'indirizzo dell'app e accedi con Google.
2. Compare "Accesso non autorizzato" con il tuo **UID**. È normale: le regole conoscono ancora il proprietario della copia originale. Premi **Copia UID**.
3. Fai doppio clic su **`imposta-proprietario.bat`**, incolla l'UID e premi Invio.
4. Torna all'app e premi **Riprova**. Da ora l'app risponde solo al tuo account.

Sul telefono apri l'indirizzo in Chrome → menu ⋮ → **Installa app**.

## 5. (Facoltativo) Collegare Garmin

1. Entra in Garmin Connect dal browser, apri https://connect.garmin.com/app/settings/personalApiToken, crea la chiave (se non c'è) e copiala. Non salvarla in nessun file della cartella.
2. Fai doppio clic su **`collega-garmin.bat`**. Lo script:
   - fa accedere a Cloudflare;
   - pubblica il ponte;
   - se lo chiede, fa scegliere un sottodominio `workers.dev` qualsiasi;
   - chiede la chiave: incollala con il tasto destro e premi Invio (non si vede nulla mentre la incolli, è normale);
   - ripubblica l'app.
3. Nell'app vai su **Importa → Importa tutto lo storico**.

## 6. Salvare le proprie modifiche

Lanciando gli script cambiano alcuni file con i dati del **tuo** progetto:

- `firestore.rules`, con il tuo UID;
- `worker/wrangler.toml`;
- `src/garmin-config.json`.

Salvali nel tuo fork:

```powershell
git add -A
git commit -m "Configurazione del mio progetto"
git push
```

## 7. Ricevere gli aggiornamenti

Quando la versione originale riceve migliorie:

1. Sulla pagina GitHub del tuo fork premi **Sync fork → Update branch**.
   - Se segnala un conflitto su quei tre file, tieni la **tua** versione.
2. Fai doppio clic su **`deploy.bat`**: scarica le novità e ripubblica l'app.

## Problemi frequenti

- **"Nel progetto Firebase non c'è nessuna app web"**: manca il punto 2.4.
- **Accesso con Google che si chiude subito**: controlla che Google sia attivo in Authentication (punto 2.2).
- **Garmin non risponde**: rilancia `collega-garmin.bat`, il ponte deve essere pubblicato **dopo** il punto 4.
- **L'app mostra ancora la versione vecchia**: chiudila e riaprila, o ricarica la pagina due volte.
