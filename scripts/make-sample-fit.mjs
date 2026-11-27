// Genera un file FIT di prova (uscita sintetica con salita, potenza, cardio, cadenza).
// Uso: node scripts/make-sample-fit.mjs [file.fit] [durata_s] [inizio ISO]
import { Encoder, Profile } from '@garmin/fitsdk';
import { writeFileSync } from 'node:fs';

const out = process.argv[2] ?? 'sample.fit';
const N = Number(process.argv[3] ?? 3 * 3600);
const start = new Date(process.argv[4] ?? '2026-06-14T07:12:00Z');
const enc = new Encoder();
const SEMI = 2 ** 31 / 180;

enc.onMesg(Profile.MesgNum.FILE_ID, {
  type: 'activity', manufacturer: 'garmin', product: 3843, timeCreated: start, serialNumber: 1234,
});
enc.onMesg(Profile.MesgNum.EVENT, { timestamp: start, event: 'timer', eventType: 'start' });

let lat = 45.8, lng = 9.1, alt = 250, dist = 0, heading = 0.3;
let rng = 42;
const rand = () => ((rng = (rng * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
let ascent = 0;
let t = 0;
for (let i = 0; i < N; i++) {
  // pausa caffè di 10 minuti a metà
  if (i === Math.floor(N / 2)) t += 600;
  const phase = (i % 3600) / 3600;
  const grade = phase < 0.35 ? 0.07 : phase < 0.55 ? -0.06 : 0.01 * Math.sin(i / 200);
  const power = Math.max(0, Math.round((grade > 0.03 ? 290 : grade < -0.03 ? 40 : 190) + (rand() - 0.5) * 60));
  const speed = grade > 0.03 ? 4.2 : grade < -0.03 ? 13 : 9;
  heading += (rand() - 0.5) * 0.08;
  const d = speed;
  dist += d;
  lat += (Math.cos(heading) * d) / 111320;
  lng += (Math.sin(heading) * d) / (111320 * Math.cos((lat * Math.PI) / 180));
  const dAlt = grade * d;
  if (dAlt > 0) ascent += dAlt;
  alt += dAlt;
  enc.onMesg(Profile.MesgNum.RECORD, {
    timestamp: new Date(start.getTime() + t * 1000),
    positionLat: Math.round(lat * SEMI),
    positionLong: Math.round(lng * SEMI),
    enhancedAltitude: alt,
    distance: dist,
    enhancedSpeed: speed,
    heartRate: Math.round(120 + power / 6 + (rand() - 0.5) * 4),
    cadence: power > 60 ? Math.round(85 + (rand() - 0.5) * 10) : 0,
    power,
    temperature: 21,
  });
  t++;
}
const end = new Date(start.getTime() + t * 1000);
enc.onMesg(Profile.MesgNum.EVENT, { timestamp: end, event: 'timer', eventType: 'stopAll' });
enc.onMesg(Profile.MesgNum.SESSION, {
  timestamp: end, startTime: start, sport: 'cycling', subSport: 'road',
  totalElapsedTime: t, totalTimerTime: N, totalDistance: dist, totalAscent: Math.round(ascent),
});
enc.onMesg(Profile.MesgNum.ACTIVITY, {
  timestamp: end, numSessions: 1, type: 'manual', localTimestamp: Math.round(end.getTime() / 1000) - 631065600 + 7200,
});
writeFileSync(out, enc.close());
console.log(`${out}: ${N} campioni, ${(dist / 1000).toFixed(1)} km, +${Math.round(ascent)} m`);
