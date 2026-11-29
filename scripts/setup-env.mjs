// Scarica la configurazione dell'app web dal progetto Firebase attivo e scrive .env.local.
// Usato da deploy.bat; si può lanciare anche a mano: node scripts/setup-env.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Copia dell'app su un altro progetto Firebase: il ponte Garmin va pubblicato di nuovo (collega-garmin.bat)
 * per quel progetto. Qui aggiorno progetto e indirizzi ammessi e stacco il ponte del vecchio progetto,
 * che non risponderebbe comunque. Sul progetto di sempre non cambia nulla.
 */
function adaptGarminBridge(projectId) {
  const wf = 'worker/wrangler.toml';
  let toml;
  try {
    toml = readFileSync(wf, 'utf8');
  } catch {
    return;
  }
  const cur = /FIREBASE_PROJECT_ID = "([^"]*)"/.exec(toml)?.[1];
  if (!cur || cur === projectId) return;
  toml = toml
    .replace(/FIREBASE_PROJECT_ID = "[^"]*"/, `FIREBASE_PROJECT_ID = "${projectId}"`)
    .replace(
      /ALLOWED_ORIGINS = "[^"]*"/,
      `ALLOWED_ORIGINS = "https://${projectId}.web.app,https://${projectId}.firebaseapp.com,http://localhost:5173"`,
    );
  writeFileSync(wf, toml);
  const gf = 'src/garmin-config.json';
  writeFileSync(gf, JSON.stringify({ ...JSON.parse(readFileSync(gf, 'utf8')), proxyUrl: '' }, null, 2) + '\n');
  console.log(`Ponte Garmin preparato per ${projectId}: per collegare Garmin lancia collega-garmin.bat.`);
}

function firebase(args) {
  const out = execSync(`npx firebase ${args} --json`, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] });
  const start = out.indexOf('{');
  if (start < 0) throw new Error('Risposta inattesa da Firebase:\n' + out);
  const res = JSON.parse(out.slice(start));
  if (res.status !== 'success') throw new Error(res.error || JSON.stringify(res));
  return res.result;
}

try {
  const apps = firebase('apps:list WEB');
  if (!apps || apps.length === 0) {
    console.error(
      'Nel progetto Firebase non c\'è nessuna app web.\n' +
        'Console Firebase → Impostazioni progetto → Le tue app → icona </> → registra "Apex web", poi rilancia.',
    );
    process.exit(1);
  }
  const app = apps[0];
  const result = firebase(`apps:sdkconfig WEB ${app.appId}`);
  const cfg = result.sdkConfig ?? JSON.parse(result.fileContents);
  const lines = {
    VITE_FIREBASE_API_KEY: cfg.apiKey,
    VITE_FIREBASE_AUTH_DOMAIN: cfg.authDomain,
    VITE_FIREBASE_PROJECT_ID: cfg.projectId,
    VITE_FIREBASE_STORAGE_BUCKET: cfg.storageBucket ?? '',
    VITE_FIREBASE_MESSAGING_SENDER_ID: cfg.messagingSenderId ?? '',
    VITE_FIREBASE_APP_ID: cfg.appId,
  };
  if (!lines.VITE_FIREBASE_API_KEY || !lines.VITE_FIREBASE_PROJECT_ID) throw new Error('Configurazione incompleta');
  const text =
    '# Generato automaticamente da scripts/setup-env.mjs\n' +
    Object.entries(lines)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') +
    '\n';
  writeFileSync('.env.local', text);
  console.log(`.env.local scritto per il progetto ${cfg.projectId} (app ${app.displayName ?? app.appId}).`);
  adaptGarminBridge(cfg.projectId);
} catch (e) {
  console.error('Non riesco a leggere la configurazione da Firebase:\n' + (e.stderr || e.message));
  process.exit(1);
}
