// Ricerca delle uscite per titolo o per data, tutta in memoria.
import type { Activity } from './types';

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** Minuscole e senza accenti, così "citta" trova "Città". */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Il testo in cui si cerca: titolo e la data scritta in vari modi (12/05/2022, 12-5-22, 12 maggio 2022, 2022-05-12…). */
export function searchText(a: Activity): string {
  // giorno nell'ora locale del dispositivo, se nota
  const d = a.tzOffset != null ? new Date((a.startTime + a.tzOffset) * 1000) : new Date(a.startTime * 1000 - new Date(a.startTime * 1000).getTimezoneOffset() * 60000);
  const day = d.getUTCDate();
  const m = d.getUTCMonth() + 1;
  const y = d.getUTCFullYear();
  const yy = String(y).slice(2);
  const p = (x: number) => String(x).padStart(2, '0');
  const dates = [
    `${p(day)}/${p(m)}/${y}`,
    `${day}/${m}/${y}`,
    `${p(day)}/${p(m)}/${yy}`,
    `${day}/${m}/${yy}`,
    `${p(day)}-${p(m)}-${y}`,
    `${day}-${m}-${y}`,
    `${p(day)}.${p(m)}.${y}`,
    `${y}-${p(m)}-${p(day)}`,
    `${day} ${MONTHS[m - 1]} ${y}`,
  ];
  return normalize(`${a.name} | ${dates.join(' | ')}`);
}

/** Tutte le parole cercate devono comparire (nel titolo o nella data). */
export function matches(query: string, text: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => text.includes(w));
}
