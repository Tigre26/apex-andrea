const nf0 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ok = (v: number | undefined | null): v is number => v != null && Number.isFinite(v);
export const DASH = '–';

export const n0 = (v?: number | null) => (ok(v) ? nf0.format(v) : DASH);
export const n1 = (v?: number | null) => (ok(v) ? nf1.format(v) : DASH);
export const n2 = (v?: number | null) => (ok(v) ? nf2.format(v) : DASH);

export const km = (m?: number | null) => (ok(m) ? nf2.format(m / 1000) : DASH);
export const kmh = (ms?: number | null) => (ok(ms) ? nf1.format(ms * 3.6) : DASH);

export function duration(sec?: number | null): string {
  if (!ok(sec)) return DASH;
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function shortDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return sec % 60 ? `${Math.floor(sec / 60)}m${sec % 60}s` : `${sec / 60} min`;
  return sec % 3600 ? `${Math.floor(sec / 3600)}h${Math.round((sec % 3600) / 60)}m` : `${sec / 3600} h`;
}

const dateFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const dateLongFmt = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const date = (epochSec: number) => dateFmt.format(new Date(epochSec * 1000));
export const dateLong = (epochSec: number) => dateLongFmt.format(new Date(epochSec * 1000));

export const SPORT_LABEL: Record<string, string> = {
  cycling: 'Bici',
  running: 'Corsa',
  walking: 'Camminata',
  hiking: 'Escursione',
  swimming: 'Nuoto',
  training: 'Allenamento',
  e_biking: 'E-bike',
  generic: 'Attività',
};
export const sportLabel = (s: string) => SPORT_LABEL[s] ?? s;
