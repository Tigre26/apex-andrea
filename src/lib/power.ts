import type { Activity } from './types';
import { POWER_CURVE_DURATIONS } from './metrics';
import { PALETTE } from './theme';

/** Solo uscite in bici (strada, gravel, MTB, rulli…): niente corsa e niente e-bike, che falserebbero la potenza. */
export const isBike = (a: Activity) => a.sport === 'cycling' && !(a.subSport ?? '').startsWith('e_bike');

export type PeriodKey = 'all' | 'weeks' | 'year';
/** Periodi di confronto; i colori vengono dal tema (personalizzabili). */
export const PERIODS: { k: PeriodKey; l: string; readonly color: string }[] = [
  { k: 'all', l: 'Sempre', get color() { return PALETTE.all; } },
  { k: 'weeks', l: '8 settimane', get color() { return PALETTE.weeks; } },
  { k: 'year', l: "Quest'anno", get color() { return PALETTE.year; } },
];

/** Le uscite di ciascun periodo (rispetto a oggi). */
export function periodSets(acts: Activity[], now = Date.now() / 1000): Record<PeriodKey, Activity[]> {
  const yearStart = new Date(new Date(now * 1000).getFullYear(), 0, 1).getTime() / 1000;
  const pick = (from: number) => acts.filter((a) => a.startTime >= from);
  return { all: acts, year: pick(yearStart), weeks: pick(now - 56 * 86400) };
}

export interface CurvePoint {
  w: number;
  act?: Activity;
}
/** Curva: durata (s) → watt (e l'uscita in cui sono stati fatti). */
export type Curve = Partial<Record<number, CurvePoint>>;

/** Migliore potenza a ogni durata fra le uscite. */
export function bestCurve(acts: Activity[]): Curve {
  const out: Curve = {};
  for (const a of acts) {
    const pc = a.powerCurve;
    if (!pc) continue;
    for (const d of POWER_CURVE_DURATIONS) {
      const w = pc[String(d)];
      if (w > 0 && (!out[d] || w > out[d]!.w)) out[d] = { w, act: a };
    }
  }
  return out;
}

/** La curva di una sola uscita. */
export function rideCurve(a: Activity): Curve {
  const out: Curve = {};
  for (const d of POWER_CURVE_DURATIONS) {
    const w = a.powerCurve?.[String(d)];
    if (w && w > 0) out[d] = { w };
  }
  return out;
}

/** "5s", "1m", "1h 30m". */
export function durLabel(d: number): string {
  if (d < 60) return `${d}s`;
  if (d < 3600) return d % 60 ? `${Math.floor(d / 60)}m ${d % 60}s` : `${d / 60}m`;
  const h = Math.floor(d / 3600);
  const m = Math.round((d % 3600) / 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}
