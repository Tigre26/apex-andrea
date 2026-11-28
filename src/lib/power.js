import { POWER_CURVE_DURATIONS } from './metrics';
/** Solo uscite in bici (strada, gravel, MTB, rulli…): niente corsa e niente e-bike, che falserebbero la potenza. */
export const isBike = (a) => a.sport === 'cycling' && !(a.subSport ?? '').startsWith('e_bike');
export const PERIODS = [
    { k: 'all', l: 'Sempre', color: '#9b5cff' },
    { k: 'weeks', l: '8 settimane', color: '#22d3ee' },
    { k: 'year', l: "Quest'anno", color: '#ffd400' },
];
/** Le uscite di ciascun periodo (rispetto a oggi). */
export function periodSets(acts, now = Date.now() / 1000) {
    const yearStart = new Date(new Date(now * 1000).getFullYear(), 0, 1).getTime() / 1000;
    const pick = (from) => acts.filter((a) => a.startTime >= from);
    return { all: acts, year: pick(yearStart), weeks: pick(now - 56 * 86400) };
}
/** Migliore potenza a ogni durata fra le uscite. */
export function bestCurve(acts) {
    const out = {};
    for (const a of acts) {
        const pc = a.powerCurve;
        if (!pc)
            continue;
        for (const d of POWER_CURVE_DURATIONS) {
            const w = pc[String(d)];
            if (w > 0 && (!out[d] || w > out[d].w))
                out[d] = { w, act: a };
        }
    }
    return out;
}
/** La curva di una sola uscita. */
export function rideCurve(a) {
    const out = {};
    for (const d of POWER_CURVE_DURATIONS) {
        const w = a.powerCurve?.[String(d)];
        if (w && w > 0)
            out[d] = { w };
    }
    return out;
}
/** "5s", "1m", "1h 30m". */
export function durLabel(d) {
    if (d < 60)
        return `${d}s`;
    if (d < 3600)
        return d % 60 ? `${Math.floor(d / 60)}m ${d % 60}s` : `${d / 60}m`;
    const h = Math.floor(d / 3600);
    const m = Math.round((d % 3600) / 60);
    return m ? `${h}h ${m}m` : `${h}h`;
}
