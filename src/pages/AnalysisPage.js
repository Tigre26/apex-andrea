import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../auth';
import { allActivities } from '../lib/db';
import { needsPowerBackfill, runPowerBackfill, watchBackfill } from '../lib/powerBackfill';
import { useSettings } from '../settings';
import { n0, n1, n2 } from '../lib/format';
import { PowerCurve } from '../components/PowerCurve';
import { bestCurve, isBike, periodSets, PERIODS } from '../lib/power';
const shortDay = (sec) => new Date(sec * 1000).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' });
/** Durate del grafico (s), in senso orario partendo dall'alto. */
const AXES = [
    { d: 15, l: '15s' },
    { d: 30, l: '30s' },
    { d: 60, l: '1m' },
    { d: 120, l: '2m' },
    { d: 180, l: '3m' },
    { d: 300, l: '5m' },
    { d: 600, l: '10m' },
    { d: 900, l: '15m' },
    { d: 1200, l: '20m' },
    { d: 1800, l: '30m' },
    { d: 2700, l: '45m' },
    { d: 3600, l: '60m' },
];
/** Gruppi di durate sull'anello esterno (indici di AXES inclusi). */
const GROUPS = [
    { from: 0, to: 2, label: 'Sprint', color: '#2f7cf6' },
    { from: 3, to: 6, label: 'Fuori soglia', color: '#43a83a' },
    { from: 7, to: 11, label: 'Resistenza', color: '#f07a35' },
];
/**
 * Profilo di riferimento: potenza tipica a ogni durata in rapporto all'FTP.
 * Ogni asse è scalato su questo profilo, così la forma mostra i punti forti (sprint o fondo),
 * non solo che i watt calano con la durata.
 */
const REF = {
    15: 2.6, 30: 1.95, 60: 1.6, 120: 1.35, 180: 1.25, 300: 1.15, 600: 1.07, 900: 1.04, 1200: 1.03, 1800: 1.0, 2700: 0.97, 3600: 0.95,
};
function bestsOf(acts) {
    const out = {};
    for (const a of acts) {
        const pc = a.powerCurve;
        if (!pc)
            continue;
        for (const { d } of AXES) {
            const w = pc[String(d)];
            if (w > 0 && (!out[d] || w > out[d].w))
                out[d] = { w, act: a };
        }
    }
    return out;
}
/**
 * Potenza migliore di un'uscita a una durata. Le uscite importate prima che esistessero le durate da 8 e 16 minuti
 * non le hanno: le stimo dalle durate vicine (interpolazione sul logaritmo del tempo).
 */
function curveAt(pc, d) {
    const exact = pc[String(d)];
    if (exact > 0)
        return { w: exact, est: false };
    let lo = 0;
    let hi = Infinity;
    for (const k of Object.keys(pc)) {
        const t = Number(k);
        if (!(pc[k] > 0))
            continue;
        if (t < d && t > lo)
            lo = t;
        if (t > d && t < hi)
            hi = t;
    }
    if (!lo || hi === Infinity)
        return null;
    const f = Math.log(d / lo) / Math.log(hi / lo);
    return { w: Math.round(pc[String(lo)] + (pc[String(hi)] - pc[String(lo)]) * f), est: true };
}
function bestAt(acts, d) {
    let best = null;
    for (const a of acts) {
        const v = a.powerCurve && curveAt(a.powerCurve, d);
        if (v && (!best || v.w > best.w))
            best = { ...v, act: a };
    }
    return best;
}
/**
 * FTP dai migliori 8 e 16 minuti, in modo prudente: la più bassa fra
 *  - 90% del CP8 (come nel test da 8 minuti),
 *  - 93% del CP16 (fra il 90% degli 8 minuti e il 95% dei 20),
 *  - potenza critica del modello a due punti: CP = (P16·960 − P8·480) / 480 = 2·P16 − P8.
 * Il modello da solo esagera quando il miglior 8 minuti non è uno sforzo massimo (8 e 16 quasi uguali):
 * in quel caso darebbe un'FTP pari al 16 minuti. Non scendo sotto l'85% del CP16.
 */
function ftpFrom(p8, p16) {
    const cpModel = 2 * p16 - p8;
    const ftp = Math.max(0.85 * p16, Math.min(0.9 * p8, 0.93 * p16, cpModel));
    const wPrime = Math.max(0, (p8 - ftp) * 480);
    return { ftp: Math.round(ftp), wPrime };
}
export function AnalysisPage() {
    const user = useUser();
    const [acts, setActs] = useState(null);
    const [error, setError] = useState(null);
    const [bf, setBf] = useState(null);
    useEffect(() => {
        let alive = true;
        const load = () => allActivities(user.uid).then((l) => l.filter((a) => a.hasPower && a.powerCurve && isBike(a)));
        load()
            .then((l) => {
            if (!alive)
                return;
            setActs(l);
            // uscite vecchie senza i valori esatti di 8 e 16 minuti: li ricalcolo in sottofondo
            if (l.some(needsPowerBackfill))
                runPowerBackfill(user.uid, l)
                    .then(load)
                    .then((l2) => alive && setActs(l2))
                    .catch(() => { });
        })
            .catch((e) => setError(e.message));
        const stop = watchBackfill(setBf);
        return () => {
            alive = false;
            stop();
        };
    }, [user.uid]);
    if (error)
        return _jsx("p", { className: "error", children: error });
    if (!acts)
        return _jsx("div", { className: "spinner" });
    return (_jsxs(_Fragment, { children: [bf && (_jsxs("div", { className: "card backfill", children: [_jsxs("p", { children: ["Ricalcolo i valori esatti di 8 e 16 minuti\u2026 ", bf.done, " di ", bf.total] }), _jsx("div", { className: "progress", children: _jsx("div", { style: { width: `${Math.round((bf.done / bf.total) * 100)}%` } }) }), _jsx("p", { className: "muted", children: "Puoi usare l'app nel frattempo: alla fine la pagina si aggiorna da sola." })] })), _jsx(AnalysisView, { acts: acts })] }));
}
/** Il contenuto della pagina, date le uscite con la potenza. */
export function AnalysisView({ acts }) {
    const { settings } = useSettings();
    const [shown, setShown] = useState({ all: true, weeks: true, year: true });
    const data = useMemo(() => {
        const sets = periodSets(acts);
        const bests = {
            all: bestsOf(sets.all),
            year: bestsOf(sets.year),
            weeks: bestsOf(sets.weeks),
        };
        const counts = { all: sets.all.length, year: sets.year.length, weeks: sets.weeks.length };
        const cp = Object.keys(sets).reduce((o, k) => {
            const p8 = bestAt(sets[k], 480);
            const p16 = bestAt(sets[k], 960);
            o[k] = { p8, p16, model: p8 && p16 ? ftpFrom(p8.w, p16.w) : null };
            return o;
        }, {});
        const curves = PERIODS.map((p) => ({
            k: p.k,
            label: p.l,
            color: p.color,
            curve: bestCurve(sets[p.k]),
            main: p.k === 'all',
            dash: p.k === 'weeks' ? '6 4' : undefined,
        }));
        return { bests, counts, cp, curves };
    }, [acts]);
    if (acts.length === 0)
        return (_jsxs("div", { className: "empty-state", children: [_jsx("h2", { children: "Nessuna uscita con la potenza" }), _jsx("p", { className: "muted", children: "L'analisi della potenza usa le uscite in bici registrate con un misuratore di potenza." }), _jsx(Link, { className: "btn primary", to: "/importa", children: "Importa uscite" })] }));
    // FTP: quello delle impostazioni, altrimenti stimato dal miglior 20 minuti.
    const best20 = data.bests.all[1200]?.w;
    const ftp = settings.ftp || (best20 ? best20 * 0.95 : data.bests.all[600]?.w ?? 250);
    const weight = settings.weightKg;
    return (_jsxs("div", { className: "analysis-page", children: [_jsx("h1", { children: "Analisi" }), _jsxs("section", { className: "act-section", children: [_jsx("div", { className: "act-section-head", children: _jsx("h2", { children: "Profilo di potenza" }) }), _jsx("div", { className: "pw-legend", role: "group", "aria-label": "Periodi da mostrare", children: PERIODS.map((p) => (_jsxs("button", { className: 'pw-chip' + (shown[p.k] ? ' on' : ''), "aria-pressed": shown[p.k], onClick: () => setShown({ ...shown, [p.k]: !shown[p.k] }), style: { ['--c']: p.color }, children: [_jsx("i", {}), p.l, _jsx("small", { children: data.counts[p.k] })] }, p.k))) }), _jsx(PowerRadar, { bests: data.bests, shown: shown, ftp: ftp }), _jsxs("p", { className: "muted section-hint", children: ["Ogni raggio \u00E8 una durata. Pi\u00F9 la forma \u00E8 larga su un lato, pi\u00F9 sei forte l\u00EC: in alto a destra gli sprint, in basso a destra gli sforzi da 2-10 minuti, a sinistra il fondo. Ogni asse \u00E8 confrontato con un profilo tipico rispetto alla tua FTP (", n0(ftp), " W", settings.ftp ? '' : ', stimata dal miglior 20 minuti', ")."] })] }), _jsxs("section", { className: "act-section", children: [_jsx("div", { className: "act-section-head", children: _jsx("h2", { children: "Curva di potenza" }) }), _jsx(PowerCurve, { lines: data.curves }), _jsx("p", { className: "muted section-hint", children: "Per ogni durata, la migliore potenza media nel periodo. Tocca un valore in tabella per aprire l'uscita." })] }), _jsxs("section", { className: "act-section", children: [_jsx("div", { className: "act-section-head", children: _jsx("h2", { children: "FTP" }) }), _jsxs("table", { className: "pw-table ftp-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", {}), PERIODS.map((p) => (_jsx("th", { style: { color: p.color }, children: p.l }, p.k)))] }) }), _jsxs("tbody", { children: [_jsxs("tr", { className: "ftp-main", children: [_jsx("td", { children: "FTP" }), PERIODS.map((p) => {
                                                const m = data.cp[p.k].model;
                                                return _jsx("td", { children: m ? _jsxs("b", { children: [m.ftp, " W"] }) : _jsx("span", { className: "muted", children: "\u2013" }) }, p.k);
                                            })] }), weight ? (_jsxs("tr", { children: [_jsx("td", { children: "W/kg" }), PERIODS.map((p) => {
                                                const m = data.cp[p.k].model;
                                                return _jsx("td", { children: m ? n2(m.ftp / weight) : _jsx("span", { className: "muted", children: "\u2013" }) }, p.k);
                                            })] })) : null, ['p8', 'p16'].map((key) => (_jsxs("tr", { children: [_jsx("td", { children: key === 'p8' ? 'CP8' : 'CP16' }), PERIODS.map((p) => {
                                                const b = data.cp[p.k][key];
                                                return (_jsx("td", { children: b ? (_jsxs(Link, { to: `/uscita/${b.act.id}`, title: b.act.name, children: [_jsxs("span", { children: [b.est ? '≈' : '', b.w, " W"] }), _jsx("small", { children: shortDay(b.act.startTime) })] })) : (_jsx("span", { className: "muted", children: "\u2013" })) }, p.k));
                                            })] }, key))), _jsxs("tr", { children: [_jsx("td", { children: "W'" }), PERIODS.map((p) => {
                                                const m = data.cp[p.k].model;
                                                return _jsx("td", { children: m ? `${n1(m.wPrime / 1000)} kJ` : _jsx("span", { className: "muted", children: "\u2013" }) }, p.k);
                                            })] })] })] }), _jsx("p", { className: "muted section-hint", children: "CP8 e CP16 sono le migliori potenze medie su 8 e 16 minuti nel periodo. L'FTP \u00E8 la stima pi\u00F9 prudente fra 90% del CP8, 93% del CP16 e la potenza critica calcolata da entrambi (2 \u00D7 CP16 \u2212 CP8); W' \u00E8 la riserva di energia sopra la soglia. Il simbolo \u2248 indica un valore stimato da uscite importate prima di questa funzione. Le stime sono affidabili solo se nel periodo hai fatto sforzi al massimo di 8 e 16 minuti. Tocca un valore per aprire l'uscita." })] }), _jsxs("section", { className: "act-section", children: [_jsx("div", { className: "act-section-head", children: _jsx("h2", { children: "Migliori potenze" }) }), _jsxs("table", { className: "pw-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Durata" }), PERIODS.map((p) => (_jsx("th", { style: { color: p.color }, children: p.l }, p.k)))] }) }), _jsx("tbody", { children: AXES.map(({ d, l }) => (_jsxs("tr", { children: [_jsx("td", { className: "pw-dur", children: l }), PERIODS.map((p) => {
                                            const b = data.bests[p.k][d];
                                            return (_jsx("td", { children: b ? (_jsxs(Link, { to: `/uscita/${b.act.id}`, title: b.act.name, children: [_jsxs("span", { children: [_jsx("b", { children: b.w }), " W"] }), weight ? _jsxs("small", { children: [n2(b.w / weight), " W/kg"] }) : null] })) : (_jsx("span", { className: "muted", children: "\u2013" })) }, p.k));
                                        })] }, d))) })] }), _jsx("p", { className: "muted section-hint", children: "Tocca un valore per aprire l'uscita in cui l'hai fatto." })] })] }));
}
const S = 400; // lato del disegno
const C = S / 2;
const R = 118; // raggio dell'area dei valori
const RING_IN = 128;
const RING_OUT = 150;
const LABEL = 172;
const ang = (k) => (k / AXES.length) * Math.PI * 2 - Math.PI / 2;
const pt = (k, r) => [C + Math.cos(ang(k)) * r, C + Math.sin(ang(k)) * r];
function arc(r1, r2, a1, a2) {
    const p = (r, a) => `${(C + Math.cos(a) * r).toFixed(2)},${(C + Math.sin(a) * r).toFixed(2)}`;
    const large = a2 - a1 > Math.PI ? 1 : 0;
    return `M${p(r2, a1)}A${r2},${r2} 0 ${large} 1 ${p(r2, a2)}L${p(r1, a2)}A${r1},${r1} 0 ${large} 0 ${p(r1, a1)}Z`;
}
function PowerRadar({ bests, shown, ftp }) {
    const step = (Math.PI * 2) / AXES.length;
    // il profilo tipico cade al 75% del raggio; oltre il 133% si esce dal bordo
    const radius = (d, w) => Math.max(0.04, Math.min(1, (w / (REF[d] * ftp)) * 0.75)) * R;
    const vertices = (b) => AXES.map(({ d }, k) => pt(k, b[d]?.w ? radius(d, b[d].w) : R * 0.04));
    const poly = (b) => vertices(b)
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');
    const has = (b) => AXES.some(({ d }) => b[d]);
    const color = (k) => PERIODS.find((p) => p.k === k).color;
    // valore mostrato toccando un apice (solo 8 settimane e quest'anno: i migliori di sempre sono già fuori dal cerchio)
    const [tip, setTip] = useState(null);
    useEffect(() => {
        if (tip && !shown[tip.p])
            setTip(null);
    }, [shown, tip]);
    const lines = [
        { p: 'year' },
        { p: 'weeks', dash: '6 4' },
    ];
    let tipEl = null;
    if (tip) {
        const b = bests[tip.p][AXES[tip.k].d];
        if (b) {
            const [x, y] = pt(tip.k, radius(AXES[tip.k].d, b.w));
            const label = PERIODS.find((p) => p.k === tip.p).l;
            const w = 118;
            const h = 40;
            const bx = Math.max(4, Math.min(S - w - 4, x - w / 2));
            const by = y - h - 12 < 4 ? y + 12 : y - h - 12;
            tipEl = (_jsxs("g", { className: "pw-tip", pointerEvents: "none", children: [_jsx("rect", { x: bx, y: by, width: w, height: h, rx: 8, stroke: color(tip.p) }), _jsxs("text", { x: bx + w / 2, y: by + 16, textAnchor: "middle", className: "pw-tip-l", children: [label, " \u00B7 ", AXES[tip.k].l] }), _jsxs("text", { x: bx + w / 2, y: by + 33, textAnchor: "middle", className: "pw-tip-v", children: [b.w, " W"] })] }));
        }
    }
    return (_jsxs("div", { className: "pw-radar", children: [_jsxs("svg", { viewBox: `0 0 ${S} ${S}`, role: "img", "aria-label": "Profilo di potenza", onClick: () => setTip(null), children: [GROUPS.map((g) => (_jsx("path", { d: arc(RING_IN, RING_OUT, ang(g.from) - step / 2, ang(g.to) + step / 2), fill: g.color }, g.label))), [0.25, 0.5, 0.75, 1].map((f) => (_jsx("circle", { cx: C, cy: C, r: R * f, className: 'pw-grid' + (f === 0.75 ? ' ref' : '') }, f))), AXES.map((_, k) => {
                        const [x, y] = pt(k, RING_IN);
                        return _jsx("line", { x1: C, y1: C, x2: x, y2: y, className: "pw-grid" }, k);
                    }), shown.all && has(bests.all) && (_jsx("polygon", { points: poly(bests.all), fill: color('all'), fillOpacity: 0.55, stroke: color('all'), strokeWidth: 2, strokeLinejoin: "round" })), lines.map(({ p, dash }) => shown[p] &&
                        has(bests[p]) && (_jsx("polygon", { points: poly(bests[p]), fill: "none", stroke: color(p), strokeWidth: 2.5, strokeDasharray: dash, strokeLinejoin: "round" }, p))), lines.map(({ p }) => shown[p] &&
                        vertices(bests[p]).map(([x, y], k) => bests[p][AXES[k].d] ? (_jsxs("g", { className: "pw-dot", onClick: (e) => {
                                e.stopPropagation();
                                setTip(tip && tip.p === p && tip.k === k ? null : { p, k });
                            }, children: [_jsx("circle", { cx: x, cy: y, r: 13, fill: "transparent" }), _jsx("circle", { cx: x, cy: y, r: tip && tip.p === p && tip.k === k ? 5.5 : 3.5, fill: color(p), stroke: "#0f1115", strokeWidth: 1.5 })] }, `${p}-${k}`)) : null)), AXES.map(({ d, l }, k) => {
                        const [x, y] = pt(k, (RING_IN + RING_OUT) / 2);
                        // sui lati l'etichetta parte dal bordo dell'anello (allineata a sinistra o a destra)
                        const cos = Math.cos(ang(k));
                        const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
                        const [lx, ly] = pt(k, anchor === 'middle' ? LABEL : RING_OUT + 8);
                        const w = bests.all[d]?.w;
                        return (_jsxs("g", { children: [_jsx("text", { x: x, y: y + 4, textAnchor: "middle", className: "pw-dur-label", children: l }), _jsx("text", { x: lx, y: ly + 5, textAnchor: anchor, className: "pw-w-label", children: w ? `${w} W` : '–' })] }, d));
                    }), tipEl] }), _jsx("div", { className: "pw-groups", children: GROUPS.map((g) => (_jsxs("span", { children: [_jsx("i", { style: { background: g.color } }), g.label] }, g.label))) }), _jsx("p", { className: "muted pw-note", children: "I numeri intorno al cerchio sono i tuoi migliori di sempre. Tocca un puntino per vedere il valore." })] }));
}
