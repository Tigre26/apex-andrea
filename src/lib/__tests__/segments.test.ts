import { expect, it } from 'vitest';
import { buildSegment, effortsIn, findEfforts, mayContain, missReason, type Segment } from '../segments';
import { trackCells } from '../cells';
import type { Stream } from '../stream';
import type { Activity } from '../types';

/** Percorso finto: punti [lat, lng] percorsi a velocità costante (m/s), un campione al secondo. */
function track(path: [number, number][], speed = 8, jitter = 0): Stream {
  const lat: number[] = [];
  const lng: number[] = [];
  const dist: number[] = [];
  let d = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (let k = 0; k < path.length - 1; k++) {
    const [la1, lo1] = path[k];
    const [la2, lo2] = path[k + 1];
    const legM = Math.hypot((la2 - la1) * 111195, (lo2 - lo1) * 111195 * Math.cos((la1 * Math.PI) / 180));
    const steps = Math.max(1, Math.round(legM / speed));
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      lat.push(la1 + (la2 - la1) * f + rnd() * jitter);
      lng.push(lo1 + (lo2 - lo1) * f + rnd() * jitter);
      dist.push(d);
      d += legM / steps;
    }
  }
  const last = path[path.length - 1];
  lat.push(last[0]);
  lng.push(last[1]);
  dist.push(d);
  const n = lat.length;
  return {
    n,
    t: Float64Array.from({ length: n }, (_, i) => i),
    lat: Float64Array.from(lat),
    lng: Float64Array.from(lng),
    dist: Float64Array.from(dist),
    alt: Float64Array.from(dist, (x) => 100 + x * 0.05),
    spd: new Float64Array(n).fill(speed),
  };
}

const act = (id: string): Activity =>
  ({ id, name: id, startTime: 1_700_000_000, hasGps: true, bbox: [45, 10, 46, 11], importedAt: 1 }) as unknown as Activity;

// strada nord: da Brescia verso la valle (~5,5 km)
const ROAD: [number, number][] = [
  [45.54, 10.215],
  [45.56, 10.212],
  [45.575, 10.21],
  [45.59, 10.205],
];

function makeSegment(): Segment {
  const s = track(ROAD);
  // tratto centrale: dal 20% al 70% della traccia
  const a = Math.round(s.n * 0.2);
  const b = Math.round(s.n * 0.7);
  return { ...buildSegment('Salita prova', act('origine'), s, a, b), id: 'seg1' };
}

it('crea un segmento con punti, lunghezza e riquadro', () => {
  const seg = makeSegment();
  expect(seg.distance).toBeGreaterThan(2500);
  expect(seg.distance).toBeLessThan(3200);
  expect(seg.points.length).toBeGreaterThan(20);
  expect(seg.bbox[0]).toBeLessThan(seg.bbox[2]);
});

it('riconosce il passaggio sulla stessa strada, anche con errori GPS e a velocità diversa', () => {
  const seg = makeSegment();
  const other = track([[45.53, 10.216], ...ROAD, [45.6, 10.2]], 5, 0.00008);
  const found = findEfforts(seg, other);
  expect(found).toHaveLength(1);
  const e = effortsIn(seg, act("altra"), other)[0];
  // ~2,8 km a 5 m/s ≈ 560 s
  expect(e.elapsed).toBeGreaterThan(450);
  expect(e.elapsed).toBeLessThan(700);
});

it('registra tutti i passaggi della stessa uscita, ognuno col suo id', () => {
  const seg = makeSegment();
  const back: [number, number][] = [...ROAD].reverse();
  // su, giù (in senso opposto: non vale), di nuovo su
  const s = track([...ROAD, ...back.slice(1), ...ROAD.slice(1)]);
  expect(findEfforts(seg, s)).toHaveLength(2);
  const list = effortsIn(seg, act('doppia'), s);
  expect(list).toHaveLength(2);
  expect(new Set(list.map((e) => e.id)).size).toBe(2);
  expect(list[0].a).toBeLessThan(list[1].a);
});

it('non riconosce un percorso che parte e arriva vicino ma passa altrove', () => {
  const seg = makeSegment();
  const s0 = track(ROAD);
  const a = Math.round(s0.n * 0.2);
  const b = Math.round(s0.n * 0.7);
  const start: [number, number] = [s0.lat![a], s0.lng![a]];
  const end: [number, number] = [s0.lat![b], s0.lng![b]];
  // deviazione di ~800 m verso est a metà
  const detour = track([start, [(start[0] + end[0]) / 2, start[1] + 0.01], end]);
  expect(findEfforts(seg, detour)).toHaveLength(0);
});

it('non riconosce il segmento percorso al contrario', () => {
  const seg = makeSegment();
  const s = track([...ROAD].reverse());
  expect(findEfforts(seg, s)).toHaveLength(0);
});

it("scarta subito, con l'indice delle celle, le uscite che non passano dal segmento", () => {
  const seg = makeSegment();
  const same = track(ROAD, 6, 0.00005);
  const other = track([
    [45.54, 10.3],
    [45.59, 10.29],
  ]);
  const withCells = (s: Stream): Activity => ({ ...act('x'), cells: trackCells(s.lat!, s.lng!) });
  expect(mayContain(seg, withCells(same))).toBe(true);
  expect(mayContain(seg, withCells(other))).toBe(false);
  // senza indice si controlla solo il riquadro
  expect(mayContain(seg, act('vecchia'))).toBe(true);
});

it('riconosce il passaggio anche con la registrazione "smart" (un punto ogni 60-90 m)', () => {
  const seg = makeSegment();
  for (const gap of [60, 75, 90]) {
    // traccia spostata di mezzo intervallo: nessun punto cade vicino alla partenza del segmento
    const dense = track([[45.535, 10.2155], ...ROAD, [45.6, 10.2]], 1, 0.00002);
    const keep: number[] = [];
    let next = gap / 2;
    for (let i = 0; i < dense.n; i++) if (dense.dist![i] >= next) { keep.push(i); next += gap; }
    const pick = (arr: Float64Array) => Float64Array.from(keep, (i) => arr[i]);
    const sparse: Stream = { n: keep.length, t: pick(dense.t), lat: pick(dense.lat!), lng: pick(dense.lng!), dist: pick(dense.dist!), alt: pick(dense.alt!), spd: pick(dense.spd!) };
    expect(findEfforts(seg, sparse), `intervallo ${gap} m`).toHaveLength(1);
  }
});

it('riconosce il passaggio anche se la distanza del sensore di velocità è sbagliata del 25%', () => {
  const seg = makeSegment();
  const s = track([[45.535, 10.2155], ...ROAD, [45.6, 10.2]], 6);
  const wrong: Stream = { ...s, dist: s.dist!.map((d) => d * 0.75) };
  expect(findEfforts(seg, wrong)).toHaveLength(1);
});

it('riconosce il passaggio con il GPS spostato di 40 m, ma non una strada a 150 m', () => {
  const seg = makeSegment();
  const shift = (dLng: number): [number, number][] => [[45.535, 10.2155], ...ROAD, [45.6, 10.2]].map(([a, b]) => [a, b + dLng] as [number, number]);
  // 0,0005° di longitudine ≈ 39 m a questa latitudine
  expect(findEfforts(seg, track(shift(0.0005), 6))).toHaveLength(1);
  expect(findEfforts(seg, track(shift(0.0019), 6))).toHaveLength(0);
});

it('spiega perché un passaggio vicino non è stato contato', () => {
  const seg = makeSegment();
  const road: [number, number][] = [[45.535, 10.2155], ...ROAD, [45.6, 10.2]];
  // contato: nessun motivo da segnalare
  expect(missReason(seg, track(road, 6), 1)).toBeNull();
  // al contrario
  expect(missReason(seg, track([...road].reverse(), 6), 0)).toMatch(/senso opposto/);
  // strada parallela a ~80 m
  const shifted = road.map(([a, b]) => [a, b + 0.001] as [number, number]);
  expect(missReason(seg, track(shifted, 6), 0)).toMatch(/dalla partenza/);
  // lontano: non c'entra
  expect(missReason(seg, track([[45.7, 10.5], [45.75, 10.5]], 6), 0)).toBeNull();
});
