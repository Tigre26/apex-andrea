// Uso: npm run set-owner -- <UID>
// Scrive il tuo UID di Firebase Auth nelle regole di sicurezza.
import { readFileSync, writeFileSync } from 'node:fs';

const uid = process.argv[2];
if (!uid || !/^[A-Za-z0-9]{20,40}$/.test(uid)) {
  console.error('Uso: npm run set-owner -- <UID>   (l\'UID è mostrato dall\'app dopo il primo accesso)');
  process.exit(1);
}
const file = 'firestore.rules';
const src = readFileSync(file, 'utf8');
const out = src.replace(/return '[^']*';(\s*\}\s*\n\s*function isOwner)/, `return '${uid}';$1`);
if (out === src && !src.includes(`'${uid}'`)) {
  console.error(`Non ho trovato la funzione ownerUid() in ${file}`);
  process.exit(1);
}
writeFileSync(file, out);
// anche il ponte Garmin deve conoscere il proprietario
try {
  const wf = 'worker/wrangler.toml';
  writeFileSync(wf, readFileSync(wf, 'utf8').replace(/OWNER_UID = "[^"]*"/, `OWNER_UID = "${uid}"`));
} catch {
  /* ponte non presente */
}
console.log(`${file}: proprietario impostato a ${uid}. Ora: npx firebase deploy --only firestore:rules`);
