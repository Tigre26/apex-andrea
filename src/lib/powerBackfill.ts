// Ricalcolo della curva di potenza delle uscite importate prima che ci fossero le durate da 8 e 16 minuti.
import { loadStream, updateActivity, saveActivityCells } from './db';
import { powerCurve, resample1Hz } from './metrics';
import { trackCells } from './cells';
import type { Activity } from './types';

export const PC_VERSION = 2;

/** L'uscita ha bisogno del ricalcolo? */
export const needsPowerBackfill = (a: Activity) =>
  !!a.hasPower && !!a.powerCurve && (a.pcV ?? 1) < PC_VERSION && a.elapsedTime >= 480;

export interface BackfillProgress {
  total: number;
  done: number;
}

let running: Promise<void> | null = null;
const listeners = new Set<(p: BackfillProgress | null) => void>();
let progress: BackfillProgress | null = null;
const emit = () => listeners.forEach((l) => l(progress));

/** Segue l'avanzamento (anche di un ricalcolo già partito). */
export function watchBackfill(cb: (p: BackfillProgress | null) => void) {
  listeners.add(cb);
  cb(progress);
  return () => listeners.delete(cb);
}

/** Ricalcola le uscite indicate, 6 alla volta. Continua anche se si cambia pagina. */
export function runPowerBackfill(uid: string, acts: Activity[]): Promise<void> {
  if (running) return running;
  const todo = acts.filter(needsPowerBackfill);
  if (!todo.length) return Promise.resolve();
  progress = { total: todo.length, done: 0 };
  emit();
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const a = todo[next++];
      try {
        const s = await loadStream(uid, a);
        if (s.pow) {
          const pc = powerCurve(resample1Hz(s.t, s.pow));
          await updateActivity(uid, a.id, { powerCurve: pc, pcV: PC_VERSION });
          a.powerCurve = pc;
          a.pcV = PC_VERSION;
        }
        if (!a.cells && s.lat && s.lng) saveActivityCells(uid, a.id, trackCells(s.lat, s.lng)).catch(() => {});
      } catch {
        /* uscita illeggibile: la salto */
      }
      progress = { total: todo.length, done: progress!.done + 1 };
      emit();
    }
  };
  running = Promise.all(Array.from({ length: Math.min(6, todo.length) }, worker)).then(() => {
    running = null;
    progress = null;
    emit();
  });
  return running;
}
