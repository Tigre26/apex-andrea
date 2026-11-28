import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUser } from '../auth';
import { deleteSegment, getSegment, listEfforts, listSegments, renameSegment, startScan, stopScan, watchScan, } from '../lib/segments';
import { duration, km, kmh, n0, n1 } from '../lib/format';
import { StaticMap } from '../components/StaticMap';
import { SegmentMap } from '../components/SegmentMap';
import { CHART_COLORS, ScrubChart } from '../components/ScrubChart';
import { getActivity, loadStream } from '../lib/db';
import { derive, smoothTime } from '../lib/metrics';
/** Elenco dei segmenti. */
export function SegmentsPage() {
    const user = useUser();
    const [segs, setSegs] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => {
        listSegments(user.uid)
            .then(setSegs)
            .catch((e) => setError(e.message));
    }, [user.uid]);
    if (error)
        return _jsx("p", { className: "error", children: error });
    if (!segs)
        return _jsx("div", { className: "spinner" });
    if (segs.length === 0)
        return (_jsxs("div", { className: "empty-state", children: [_jsx("h2", { children: "Nessun segmento" }), _jsxs("p", { className: "muted", children: ["Apri un'uscita, seleziona un tratto sul grafico (trascinando, o con \"Seleziona tratto\" sul telefono) e premi", _jsx("b", { children: " Crea segmento" }), ". Apex lo cercher\u00E0 in tutte le tue uscite."] }), _jsx(Link, { className: "btn primary", to: "/", children: "Vai alle uscite" })] }));
    return (_jsxs("div", { className: "feed", children: [_jsx("h1", { children: "Segmenti" }), _jsx("ul", { className: "feed-list", children: segs.map((s) => (_jsx("li", { children: _jsxs(Link, { to: `/segmento/${s.id}`, className: "feed-card", children: [_jsx("h2", { className: "feed-title", children: s.name }), _jsxs("div", { className: "feed-stats", children: [_jsxs("div", { children: [_jsx("span", { children: "Distanza" }), _jsxs("b", { children: [km(s.distance), " km"] })] }), _jsxs("div", { children: [_jsx("span", { children: "Pendenza" }), _jsxs("b", { children: [n1(s.avgGrade), "%"] })] }), _jsxs("div", { children: [_jsx("span", { children: "Record" }), _jsx("b", { children: s.bestTime ? duration(s.bestTime) : '–' })] }), _jsxs("div", { children: [_jsx("span", { children: "Passaggi" }), _jsx("b", { children: s.effortCount ?? 0 })] })] }), _jsx(StaticMap, { preview: s.points })] }) }, s.id))) })] }));
}
/** Dettaglio di un segmento con la classifica dei passaggi. */
export function SegmentPage() {
    const { id } = useParams();
    const user = useUser();
    const navigate = useNavigate();
    const [seg, setSeg] = useState(null);
    const [efforts, setEfforts] = useState(null);
    const [scan, setScan] = useState(null);
    const [scanning, setScanning] = useState(false);
    const [error, setError] = useState(null);
    const [pickedId, setPickedId] = useState(null);
    const [sort, setSort] = useState('date');
    async function reload() {
        const s = await getSegment(user.uid, id);
        if (!s) {
            setError('Segmento non trovato');
            return null;
        }
        setSeg(s);
        setEfforts(await listEfforts(user.uid, s.id));
        return s;
    }
    /** Avvia la ricerca (continua in sottofondo anche uscendo dalla pagina) e ne segue l'avanzamento. */
    const unwatch = useRef(null);
    function runScan(s, full = false) {
        const p = startScan(user.uid, s, full);
        unwatch.current?.();
        let lastFound = 0;
        unwatch.current = watchScan(s.id, (prog, running) => {
            setScan(prog);
            setScanning(running);
            // mostra i passaggi man mano che li trova
            if (prog && prog.found !== lastFound) {
                lastFound = prog.found;
                listEfforts(user.uid, s.id).then(setEfforts).catch(() => { });
            }
        });
        p.then(() => reload()).catch((e) => setError(e.message));
    }
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const s = await reload();
                // controlla subito le uscite importate dopo l'ultimo controllo
                if (alive && s)
                    runScan(s);
            }
            catch (e) {
                if (alive)
                    setError(e.message);
            }
        })();
        return () => {
            alive = false;
            unwatch.current?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.uid, id]);
    if (error)
        return (_jsxs("div", { className: "empty-state", children: [_jsx("p", { className: "error", children: error }), _jsx(Link, { to: "/segmenti", children: "Torna ai segmenti" })] }));
    if (!seg)
        return _jsx("div", { className: "spinner" });
    const best = efforts?.[0];
    const picked = efforts?.find((e) => e.id === pickedId) ?? best;
    const pickedRank = picked && efforts ? efforts.indexOf(picked) + 1 : 0;
    return (_jsxs("div", { className: "feed segment-page", children: [_jsxs("div", { className: "activity-header", children: [_jsxs("div", { className: "activity-header-main", children: [_jsx("h1", { children: seg.name }), _jsx("div", { className: "activity-tags", children: _jsxs("span", { children: ["Creato da ", _jsx(Link, { to: `/uscita/${seg.fromActivity}`, children: "un'uscita" })] }) })] }), _jsxs("div", { className: "activity-header-actions", children: [_jsx("button", { className: "btn ghost small", onClick: async () => {
                                    const n = prompt('Nuovo nome', seg.name)?.trim();
                                    if (n) {
                                        await renameSegment(user.uid, seg.id, n);
                                        setSeg({ ...seg, name: n });
                                    }
                                }, children: "Rinomina" }), _jsx("button", { className: "btn ghost small danger", onClick: async () => {
                                    if (!confirm(`Eliminare il segmento "${seg.name}"? Le uscite restano.`))
                                        return;
                                    stopScan(seg.id);
                                    await deleteSegment(user.uid, seg.id);
                                    navigate('/segmenti', { replace: true });
                                }, children: "Elimina" })] })] }), _jsx("div", { className: "card segment-map", children: _jsx(SegmentMap, { points: seg.points }) }), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { l: "Distanza", v: `${km(seg.distance)} km` }), _jsx(Stat, { l: "Pendenza media", v: `${n1(seg.avgGrade)}%` }), _jsx(Stat, { l: "Dislivello", v: `${n0(seg.elevGain)} m` }), _jsx(Stat, { l: "Record", v: best ? duration(best.elapsed) : '–' }), _jsx(Stat, { l: "Passaggi", v: String(efforts?.length ?? 0) }), best?.avgPower ? _jsx(Stat, { l: "Potenza nel record", v: `${best.avgPower} W` }) : null] }), scanning && scan && (_jsxs("div", { className: "card", children: [_jsxs("p", { children: ["Cerco il segmento nelle tue uscite\u2026 ", scan.done, " di ", scan.total, scan.found ? ` · ${scan.found} passaggi trovati` : ''] }), _jsx("div", { className: "progress", children: _jsx("div", { style: { width: `${scan.total ? Math.round((scan.done / scan.total) * 100) : 100}%` } }) })] })), picked && _jsx(EffortAnalysis, { seg: seg, effort: picked, rank: pickedRank }), _jsxs("section", { className: "act-section", children: [_jsxs("div", { className: "act-section-head", children: [_jsxs("h2", { children: ["I miei passaggi", efforts && efforts.length > 0 && _jsxs("span", { className: "lb-count", children: [" \u00B7 ", efforts.length] })] }), !scanning && (_jsx("button", { className: "btn ghost small", onClick: () => runScan(seg, true), children: "Ricontrolla tutte le uscite" }))] }), !efforts || efforts.length === 0 ? (_jsx("p", { className: "muted", children: scanning ? 'Ricerca in corso…' : 'Nessun passaggio trovato.' })) : (_jsxs(_Fragment, { children: [_jsx("ol", { className: "leaderboard", children: _jsx(EffortRow, { e: efforts[0], rank: 1, on: efforts[0].id === picked?.id, sort: sort, onPick: setPickedId }) }), efforts.length > 1 && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "lb-sort", children: [_jsx("span", { className: "muted", children: "Ordina per" }), _jsx("div", { className: "seg", children: SORTS.map((o) => (_jsx("button", { className: sort === o.v ? 'on' : '', onClick: () => setSort(o.v), children: o.l }, o.v))) })] }), _jsx("ol", { className: "leaderboard", children: sortEfforts(efforts.slice(1), sort).map((e) => (_jsx(EffortRow, { e: e, rank: efforts.indexOf(e) + 1, on: e.id === picked?.id, sort: sort, onPick: setPickedId }, e.id))) })] }))] }))] }), !scanning && seg.misses && seg.misses.length > 0 && (_jsx("section", { className: "act-section", children: _jsxs("details", { className: "misses", children: [_jsx("summary", { children: _jsxs("h2", { children: ["Uscite vicine non contate", _jsxs("span", { className: "lb-count", children: [" \u00B7 ", seg.misses.length] })] }) }), _jsx("p", { className: "muted section-hint", children: "Uscite che passano vicino al segmento ma senza un passaggio riconosciuto, con il motivo. Se Strava conta un passaggio che qui manca, cercalo in questo elenco." }), _jsx("ul", { className: "miss-list", children: [...seg.misses]
                                .sort((a, b) => b.startTime - a.startTime)
                                .map((m) => (_jsx("li", { children: _jsxs(Link, { to: `/uscita/${m.id}`, children: [_jsxs("span", { className: "miss-head", children: [_jsx("b", { children: shortDate(m.startTime, m.tzOffset) }), " ", _jsx("span", { className: "muted", children: m.name })] }), _jsx("small", { children: m.why })] }) }, m.id))) })] }) }))] }));
}
const SORTS = [
    { v: 'time', l: 'Tempo' },
    { v: 'date', l: 'Data' },
    { v: 'power', l: 'Potenza media' },
];
/** I passaggi arrivano già ordinati per tempo; qui li riordino per data (più recente prima) o per potenza media. */
function sortEfforts(list, sort) {
    if (sort === 'date')
        return [...list].sort((a, b) => b.startTime - a.startTime);
    if (sort === 'power')
        return [...list].sort((a, b) => (b.avgPower ?? -1) - (a.avgPower ?? -1) || a.elapsed - b.elapsed);
    return list;
}
export function EffortRow({ e, rank, on, sort, onPick }) {
    // Potenza media del passaggio; vuota se il passaggio non ha il misuratore (o lo registra a zero).
    const pow = e.avgPower != null && e.avgPower > 0 ? e.avgPower : null;
    return (_jsxs("li", { className: 'lb-item' + (on ? ' on' : ''), children: [_jsxs("button", { className: "lb-row", onClick: () => onPick(e.id), title: "Mostra nel grafico", children: [_jsx("span", { className: 'rank' + (rank === 1 ? ' pr' : rank <= 3 ? ' top' : ''), children: rank === 1 ? 'PR' : `${rank}°` }), _jsxs("span", { className: "lb-info", children: [_jsx("span", { className: 'lb-date' + (sort === 'date' ? ' lb-hl' : ''), children: shortDate(e.startTime, e.tzOffset) }), _jsxs("small", { children: [kmh(e.avgSpeed), " km/h"] })] }), _jsx("span", { className: 'lb-pow' + (sort === 'power' ? ' lb-hl' : ''), children: pow != null && (_jsxs(_Fragment, { children: [pow, _jsx("small", { children: " W" })] })) }), _jsx("b", { className: "lb-time", children: duration(e.elapsed) })] }), _jsx(Link, { className: "lb-open", to: `/uscita/${e.activityId}`, "aria-label": `Apri l'uscita ${e.activityName}`, children: "\u203A" })] }));
}
const shortDate = (sec, tz) => {
    const d = new Date((sec + (tz ?? -new Date(sec * 1000).getTimezoneOffset() * 60)) * 1000);
    const p = (x) => String(x).padStart(2, '0');
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
};
/** Grafico di un passaggio (come "Analizza prestazione" di Strava) con medie e massime. */
function EffortAnalysis({ seg, effort, rank }) {
    const user = useUser();
    const [data, setData] = useState(null);
    const [err, setErr] = useState(null);
    useEffect(() => {
        let alive = true;
        setData(null);
        setErr(null);
        (async () => {
            try {
                const act = await getActivity(user.uid, effort.activityId);
                if (!act)
                    throw new Error("L'uscita di questo passaggio non esiste più");
                const s = streamCache.get(act.id) ?? (await loadStream(user.uid, act));
                streamCache.set(act.id, s);
                if (alive)
                    setData({ s, d: derive(s) });
            }
            catch (e) {
                if (alive)
                    setErr(e.message);
            }
        })();
        return () => {
            alive = false;
        };
    }, [user.uid, effort.activityId]);
    const series = useMemo(() => {
        if (!data)
            return [];
        const { s, d } = data;
        const out = [];
        if (s.hr)
            out.push({ key: 'hr', label: 'FC', unit: 'bpm', color: CHART_COLORS.hr, values: smoothTime(s.t, s.hr, 3), fmt: n0, avg: effort.avgHr });
        if (s.spd)
            out.push({
                key: 'spd',
                label: 'Velocità',
                unit: 'km/h',
                color: CHART_COLORS.spd,
                values: smoothTime(s.t, s.spd.map((v) => v * 3.6), 3),
                fmt: n1,
                avg: effort.avgSpeed * 3.6,
            });
        if (s.pow)
            out.push({ key: 'pow', label: 'Potenza', unit: 'W', color: CHART_COLORS.pow, values: smoothTime(s.t, s.pow, 3), fmt: n0, avg: effort.avgPower, zero: true });
        if (s.cad)
            out.push({ key: 'cad', label: 'Cadenza', unit: 'rpm', color: CHART_COLORS.cad, values: smoothTime(s.t, s.cad, 3), fmt: n0, avg: effort.avgCad, zero: true });
        if (d.grade)
            out.push({ key: 'grade', label: 'Pendenza', unit: '%', color: CHART_COLORS.grade, values: d.grade, fmt: n1, fill: true, avg: seg.avgGrade });
        return out;
    }, [data, effort, seg]);
    return (_jsxs("section", { className: "act-section", children: [_jsxs("div", { className: "act-section-head", children: [_jsx("h2", { children: "Analizza prestazione" }), _jsxs("span", { className: "muted", children: [rank === 1 ? 'Record' : `${rank}° passaggio`, " \u00B7 ", shortDate(effort.startTime, effort.tzOffset)] })] }), err ? (_jsx("p", { className: "error", children: err })) : !data ? (_jsx("div", { className: "spinner" })) : (_jsxs(_Fragment, { children: [data.s.dist && (_jsx(ScrubChart, { x: data.s.dist, xFmt: (v) => `${km(v)} km`, from: effort.a, to: effort.b, series: series, panelHeight: 66 })), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { l: "Tempo", v: duration(effort.elapsed) }), _jsx(Stat, { l: "Velocit\u00E0 media", v: `${kmh(effort.avgSpeed)} km/h` }), effort.maxSpeed != null && _jsx(Stat, { l: "Velocit\u00E0 max", v: `${kmh(effort.maxSpeed)} km/h` }), effort.avgHr != null && _jsx(Stat, { l: "FC media", v: `${effort.avgHr} bpm` }), effort.maxHr != null && _jsx(Stat, { l: "FC max", v: `${effort.maxHr} bpm` }), effort.avgPower != null && _jsx(Stat, { l: "Potenza media", v: `${effort.avgPower} W` }), effort.maxPower != null && _jsx(Stat, { l: "Potenza max", v: `${effort.maxPower} W` }), effort.avgCad != null && _jsx(Stat, { l: "Cadenza media", v: `${effort.avgCad} rpm` }), effort.vam != null && seg.avgGrade >= 2 && _jsx(Stat, { l: "VAM", v: `${effort.vam} m/h` })] }), _jsxs("p", { className: "muted section-hint", children: ["Da ", _jsx(Link, { to: `/uscita/${effort.activityId}`, children: effort.activityName })] })] }))] }));
}
const streamCache = new Map();
function Stat({ l, v }) {
    return (_jsxs("div", { className: "stat", children: [_jsx("div", { className: "stat-l", children: l }), _jsx("div", { className: "stat-v", children: v })] }));
}
