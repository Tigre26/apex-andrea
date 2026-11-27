// Indice geografico leggero: le "celle" (circa 550 × 390 m) attraversate da un'uscita.
// Serve a capire subito, senza scaricare la traccia, se un'uscita può passare su un segmento.

const CELL = 0.005; // gradi

const key = (y: number, x: number) => (y + 20000) * 100000 + (x + 40000);
export const cellOf = (lat: number, lng: number) => key(Math.floor(lat / CELL), Math.floor(lng / CELL));

/** Celle toccate dalla traccia, ordinate e senza ripetizioni. */
export function trackCells(lat: Float64Array, lng: Float64Array): number[] {
  const set = new Set<number>();
  for (let i = 0; i < lat.length; i++) if (Number.isFinite(lat[i]) && Number.isFinite(lng[i])) set.add(cellOf(lat[i], lng[i]));
  return [...set].sort((a, b) => a - b);
}

/** La cella del punto e le 8 intorno (copre i punti vicini al bordo). */
export function cellsAround(lat: number, lng: number): number[] {
  const y = Math.floor(lat / CELL);
  const x = Math.floor(lng / CELL);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push(key(y + dy, x + dx));
  return out;
}
