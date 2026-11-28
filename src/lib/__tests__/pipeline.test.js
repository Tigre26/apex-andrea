import { describe, expect, it, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseFit } from '../fit';
import { summarize } from '../summarize';
import { decodeStream, encodeStream } from '../stream';
import { derive, gradeOf, normalizedPower, powerCurve, rangeStats, resample1Hz } from '../metrics';
import { parseCsv } from '../importer';
let bytes;
beforeAll(() => {
    const dir = mkdtempSync(join(tmpdir(), 'apex-'));
    const file = join(dir, 'sample.fit');
    execFileSync('node', ['scripts/make-sample-fit.mjs', file, '7200']);
    bytes = new Uint8Array(readFileSync(file));
});
describe('FIT → riepilogo', () => {
    it('legge canali e metadati', () => {
        const p = parseFit(bytes);
        expect(p.sport).toBe('cycling');
        expect(p.stream.n).toBe(7200);
        for (const k of ['lat', 'lng', 'alt', 'hr', 'cad', 'pow', 'spd', 'dist'])
            expect(p.stream[k]).toBeDefined();
        expect(p.tzOffset).toBe(7200);
        expect(p.startTime).toBe(Date.parse('2026-06-14T07:12:00Z') / 1000);
    });
    it('calcola le statistiche dell\'uscita', () => {
        const p = parseFit(bytes);
        const a = summarize({ ...p, source: 'fit' });
        expect(a.id).toBe(`a${p.startTime}`);
        expect(a.name).toBe('Giro mattutino');
        expect(a.movingTime).toBeGreaterThan(7100);
        expect(a.movingTime).toBeLessThanOrEqual(7200);
        expect(a.elapsedTime).toBeGreaterThan(7700); // include la pausa di 10 minuti
        expect(a.distance).toBeGreaterThan(50000);
        expect(a.np).toBeGreaterThan(a.avgPower);
        expect(a.powerCurve['1']).toBeGreaterThanOrEqual(a.powerCurve['60']);
        expect(a.powerCurve['3600']).toBeGreaterThan(0);
        expect(a.preview.length).toBeGreaterThan(100);
    });
});
describe('stream compresso', () => {
    it('codifica e decodifica senza perdite oltre la quantizzazione', async () => {
        const p = parseFit(bytes);
        const enc = await encodeStream(p.stream);
        expect(enc.length).toBeLessThan(400_000);
        const dec = await decodeStream(enc);
        expect(dec.n).toBe(p.stream.n);
        for (let i = 0; i < dec.n; i += 97) {
            expect(dec.t[i]).toBe(p.stream.t[i]);
            expect(dec.lat[i]).toBeCloseTo(p.stream.lat[i], 6);
            expect(dec.alt[i]).toBeCloseTo(p.stream.alt[i], 1);
            expect(dec.pow[i]).toBe(p.stream.pow[i]);
            expect(dec.spd[i]).toBeCloseTo(p.stream.spd[i], 2);
        }
    });
});
describe('metriche', () => {
    it('NP di una potenza costante è uguale alla potenza', () => {
        const p = new Float64Array(600).fill(250);
        expect(normalizedPower(p)).toBeCloseTo(250, 6);
    });
    it('curva di potenza', () => {
        const p = new Float64Array(400).fill(100);
        for (let i = 100; i < 160; i++)
            p[i] = 400;
        const c = powerCurve(p, [1, 60, 120]);
        expect(c['1']).toBe(400);
        expect(c['60']).toBe(400);
        expect(c['120']).toBe(250);
    });
    it('ricampionamento a 1 Hz esclude le pause', () => {
        const t = Float64Array.from([0, 1, 3, 4, 100, 101]);
        const v = Float64Array.from([10, 20, 30, 40, 50, 60]);
        expect(Array.from(resample1Hz(t, v))).toEqual([10, 20, 30, 30, 40, 50, 60]);
    });
    it('pendenza su finestra di distanza', () => {
        const n = 500;
        const dist = new Float64Array(n);
        const alt = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            dist[i] = i * 5;
            alt[i] = i * 5 * 0.08;
        }
        const g = gradeOf(dist, alt, 50);
        expect(g[250]).toBeCloseTo(8, 6);
    });
    it('statistiche di un tratto', () => {
        const p = parseFit(bytes);
        const d = derive(p.stream);
        const climb = rangeStats(p.stream, d, 60, 1200);
        expect(climb.avgGrade).toBeGreaterThan(5);
        expect(climb.vam).toBeGreaterThan(700);
        expect(climb.avgPower).toBeGreaterThan(250);
    });
});
it('CSV di Strava', () => {
    const rows = parseCsv('Activity ID,Activity Name,Filename\n1,"Giro, con virgola",activities/1.fit.gz\n');
    expect(rows[1]).toEqual(['1', 'Giro, con virgola', 'activities/1.fit.gz']);
});
