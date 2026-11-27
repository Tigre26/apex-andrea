// Pubblica il ponte Garmin su Cloudflare e scrive il suo indirizzo in src/garmin-config.json.
// Usato da collega-garmin.bat.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const child = spawn('npx wrangler deploy', {
  cwd: 'worker',
  shell: true,
  stdio: ['inherit', 'pipe', 'inherit'],
});
let out = '';
child.stdout.on('data', (d) => {
  process.stdout.write(d);
  out += d.toString();
});
child.on('close', (code) => {
  if (code !== 0) {
    console.error('\nPubblicazione del ponte non riuscita.');
    process.exit(code ?? 1);
  }
  const url = /https:\/\/[a-z0-9.-]+\.workers\.dev/i.exec(out)?.[0];
  if (!url) {
    console.error("\nPonte pubblicato, ma non trovo il suo indirizzo (…workers.dev) nell'output qui sopra.");
    process.exit(1);
  }
  const file = 'src/garmin-config.json';
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  cfg.proxyUrl = url;
  writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`\nIndirizzo del ponte salvato in ${file}: ${url}`);
});
