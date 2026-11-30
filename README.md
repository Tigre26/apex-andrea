# Apex · versione di Andrea

> Questa è la copia di Apex per Andrea, separata da quella originale. Per installarla o aggiornarla su Mac segui **[Guida-Apex-Andrea-Mac.pdf](Guida-Apex-Andrea-Mac.pdf)**: si scarica come ZIP da https://github.com/Tigre26/apex-andrea/archive/refs/heads/main.zip e si aggiorna con `bash aggiorna.command`.

# Apex

App personale in stile Strava Premium, per un solo utente. È una PWA (installabile su Android dal browser e usabile dal PC) su Firebase.

Stack: Vite + React + TypeScript, Firebase (Hosting, Auth Google, Firestore), Leaflet/OpenStreetMap, uPlot, SDK FIT di Garmin (decodifica nel browser, in un Web Worker).

## Cosa c'è (fase 1)

- Accesso solo con Google. Le regole di Firestore aprono lettura e scrittura solo al proprietario (il suo UID); tutti gli altri sono respinti.
- Importazione di file `.fit` / `.fit.gz` e degli **ZIP interi** dell'export di Garmin Connect (anche gli ZIP annidati) o di Strava (con i nomi delle uscite presi da `activities.csv`). Le uscite che iniziano a meno di 2 minuti da una già presente vengono saltate come doppioni.
- Elenco delle uscite con miniatura del percorso.
- Pagina dell'uscita: riepilogo (NP, IF, TSS, kJ, W/kg…), mappa (OSM, topografica, satellite) e grafico interattivo:
  - tracce allineate di potenza, cardio, cadenza, velocità e altimetria colorata per pendenza (pendenza calcolata su 50 m);
  - passando con mouse o dito compaiono i valori istantanei e il punto si sposta sulla mappa;
  - trascinando con il mouse (o con il dito dopo "Seleziona tratto") si seleziona un tratto: medie del tratto, tratto evidenziato in giallo sulla mappa, zoom;
  - asse in distanza o tempo, smussatura 1/3/10/30 s.
- Impostazioni: FTP, peso, FC massima.

## Una copia per un'altra persona

Vedi [GUIDA-COPIA.md](GUIDA-COPIA.md): progetto Firebase, ponte Garmin e dati tutti separati.

## Primo avvio

1. Nella [console Firebase](https://console.firebase.google.com) crea il progetto (piano Blaze) e poi:
   - **Authentication → Metodo di accesso**: attiva Google;
   - **Firestore Database**: crealo in modalità produzione (es. `eur3` o `europe-west8`);
   - **Impostazioni progetto → Le tue app**: aggiungi un'app web e copia la configurazione.
2. Configura in locale:
   ```bash
   npm install
   cp .env.example .env.local   # incolla i valori della configurazione
   npx firebase login
   npx firebase use --add       # scegli il progetto
   ```
3. Pubblica: `npm run deploy` (build, Hosting e regole).
4. Apri l'app (`https://<progetto>.web.app`) e accedi. La prima volta l'app risponde "Accesso non autorizzato" e mostra il tuo UID. Poi:
   ```bash
   npm run set-owner -- <UID>
   npx firebase deploy --only firestore:rules
   ```
   e premi "Riprova".
5. Sul telefono apri il sito in Chrome → menu → **Installa app**.

Consiglio: in Authentication → Impostazioni → Domini autorizzati lascia solo `localhost` e i domini dell'app.

## Sviluppo

```bash
npm run emulators   # Auth + Firestore in locale (serve Java)
npm run dev:emu     # app collegata agli emulatori, con "Accesso di prova"
npm test            # test di parsing, metriche e compressione
node scripts/make-sample-fit.mjs prova.fit 3600   # FIT sintetico per le prove
```

## Dati su Firestore

```
users/{uid}/activities/{id}   riepilogo (id = "a" + inizio in secondi epoch)
users/{uid}/streams/{id}[~n]  canali compressi (Int32 a differenze + gzip), divisi in parti se > 900 KB
users/{uid}/meta/settings     FTP, peso, FC max
```

Un'uscita di 3 ore occupa circa 200 KB. Firestore resta in cache sul dispositivo, quindi le uscite già aperte si vedono anche offline.

## Prossimi passi

- Cloud Functions per Strava: OAuth (`activity:read_all`), webhook con verifica del token, download degli stream, import dello storico. I token andranno in `/secrets`, illeggibile dal client.
- Curva di potenza, stima dell'FTP, zone.
- Segmenti: creazione, riconoscimento automatico, tabella dei passaggi, confronto.
- Forma e fatica (CTL/ATL/TSB), record, statistiche per periodo.
