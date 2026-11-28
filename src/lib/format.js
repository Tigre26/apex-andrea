const nf0 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ok = (v) => v != null && Number.isFinite(v);
export const DASH = '–';
export const n0 = (v) => (ok(v) ? nf0.format(v) : DASH);
export const n1 = (v) => (ok(v) ? nf1.format(v) : DASH);
export const n2 = (v) => (ok(v) ? nf2.format(v) : DASH);
export const km = (m) => (ok(m) ? nf2.format(m / 1000) : DASH);
export const kmh = (ms) => (ok(ms) ? nf1.format(ms * 3.6) : DASH);
export function duration(sec) {
    if (!ok(sec))
        return DASH;
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export function shortDuration(sec) {
    if (sec < 60)
        return `${sec}s`;
    if (sec < 3600)
        return sec % 60 ? `${Math.floor(sec / 60)}m${sec % 60}s` : `${sec / 60} min`;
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
export const date = (epochSec) => dateFmt.format(new Date(epochSec * 1000));
export const dateLong = (epochSec) => dateLongFmt.format(new Date(epochSec * 1000));
export const SPORT_LABEL = {
    cycling: 'Bici',
    running: 'Corsa',
    walking: 'Camminata',
    hiking: 'Escursione',
    swimming: 'Nuoto',
    training: 'Allenamento',
    e_biking: 'E-bike',
    generic: 'Attività',
};
export const sportLabel = (s) => SPORT_LABEL[s] ?? s;
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
/** "5 novembre 2026 alle ore 14:35", nell'ora locale del dispositivo se nota. */
export function dateAt(epochSec, tzOffset) {
    let d;
    let get;
    if (tzOffset != null) {
        d = new Date((epochSec + tzOffset) * 1000);
        get = (k) => ({ D: d.getUTCDate(), M: d.getUTCMonth(), Y: d.getUTCFullYear(), h: d.getUTCHours(), m: d.getUTCMinutes() })[k];
    }
    else {
        d = new Date(epochSec * 1000);
        get = (k) => ({ D: d.getDate(), M: d.getMonth(), Y: d.getFullYear(), h: d.getHours(), m: d.getMinutes() })[k];
    }
    const p = (x) => String(x).padStart(2, '0');
    return `${get('D')} ${MONTHS[get('M')]} ${get('Y')} alle ore ${p(get('h'))}:${p(get('m'))}`;
}
/** "garmin edge530" → "Garmin Edge 530" */
export function prettyDevice(dev) {
    if (!dev)
        return undefined;
    return dev
        .replace(/_/g, ' ')
        .replace(/([a-z])(\d)/gi, '$1 $2')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1)))
        .join(' ');
}
const SUB_SPORT = {
    road: 'Strada',
    mountain: 'Mountain bike',
    gravel_cycling: 'Gravel',
    cyclocross: 'Ciclocross',
    indoor_cycling: 'Rulli',
    virtual_activity: 'Virtuale',
    e_bike_fitness: 'E-bike',
    e_bike_mountain: 'E-MTB',
    commuting: 'Spostamento',
    track_cycling: 'Pista',
    trail: 'Trail',
    treadmill: 'Tapis roulant',
};
/** "Bici · Gravel" */
export function sportFull(sport, subSport) {
    const sub = subSport && subSport !== 'generic' ? SUB_SPORT[subSport] : undefined;
    return sub ? `${sportLabel(sport)} · ${sub}` : sportLabel(sport);
}
