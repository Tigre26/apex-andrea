import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUser } from '../auth';
import { allActivities, deleteActivity, getActivity, loadStream, renameActivity } from '../lib/db';
import { derive, rangeStats, smoothTime, tss } from '../lib/metrics';
import { DASH, dateAt, duration, km, kmh, n0, n1, n2, prettyDevice, sportFull } from '../lib/format';
import { Avatar, SportIcon } from '../components/Avatar';
import { effortsForActivity } from '../lib/segments';
import { ActivityChart } from '../components/ActivityChart';
import { ActivityMap } from '../components/ActivityMap';
import { CHART_COLORS, ScrubChart } from '../components/ScrubChart';
import { StaticMap } from '../components/StaticMap';
import { useSettings } from '../settings';
import { GRADE_LEGEND } from '../lib/colors';
import { PowerCurve } from '../components/PowerCurve';
import { bestCurve, isBike, periodSets, PERIODS, rideCurve } from '../lib/power';
export function ActivityPage() {
    const { id } = useParams();
    const user = useUser();
    const navigate = useNavigate();
    const [act, setAct] = useState(null);
    const [stream, setStream] = useState(null);
    const [error, setError] = useState(null);
    const [selection, setSelection] = useState(null);
    const mapRef = useRef(null);
    const mapBoxRef = useRef(null);
    useEffect(() => {
        let alive = true;
        window.scrollTo(0, 0); // l'uscita si apre sempre dall'alto (mappa)
        setSelection(null);
        (async () => {
            try {
                const a = await getActivity(user.uid, id);
                if (!alive)
                    return;
                if (!a)
                    return setError('Uscita non trovata');
                setAct(a);
                const s = await loadStream(user.uid, a);
                if (alive)
                    setStream(s);
            }
            catch (e) {
                if (alive)
                    setError(e.message);
            }
        })();
        return () => {
            alive = false;
        };
    }, [user.uid, id]);
    const derived = useMemo(() => (stream ? derive(stream) : null), [stream]);
    if (error)
        return (_jsxs("div", { className: "empty-state", children: [_jsx("p", { className: "error", children: error }), _jsx(Link, { to: "/", children: "Torna alle uscite" })] }));
    if (!act)
        return _jsx("div", { className: "spinner" });
    const hover = (i) => mapRef.current?.setHover(i);
    const showOnMap = (r) => {
        setSelection(r);
        mapBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return (_jsxs("div", { className: "activity-page", children: [_jsxs("div", { ref: mapBoxRef, className: "act-top-map", children: [stream ? (_jsx(ActivityMap, { ref: mapRef, stream: stream, selection: selection })) : act.preview ? (_jsx(StaticMap, { preview: act.preview })) : null, selection && (_jsx("button", { className: "btn small act-map-clear", onClick: () => setSelection(null), children: "Mostra tutta l'uscita" }))] }), _jsx(ActivityHeader, { act: act, onRename: async (name) => {
                    await renameActivity(user.uid, act.id, name);
                    setAct({ ...act, name });
                }, onDelete: async () => {
                    await deleteActivity(user.uid, act);
                    navigate('/', { replace: true });
                } }), _jsx(MainStats, { act: act }), stream && derived ? (_jsxs(_Fragment, { children: [_jsx(ActivitySegments, { act: act, stream: stream, onPick: showOnMap }), _jsx(Sections, { act: act, stream: stream, derived: derived, onScrub: hover }), act.hasPower && act.powerCurve && _jsx(ActivityPowerCurve, { act: act }), _jsx(Analysis, { act: act, stream: stream, derived: derived, selection: selection, setSelection: setSelection, onHover: hover }), _jsx(OtherStats, { act: act })] })) : (_jsx("div", { className: "spinner" }))] }));
}
function DeviceIcon() {
    return (_jsxs("svg", { className: "sport-icon", viewBox: "0 0 24 24", "aria-hidden": "true", children: [_jsx("rect", { x: "4", y: "9", width: "10", height: "12", rx: "2", fill: "none", stroke: "currentColor", strokeWidth: "1.8" }), _jsx("circle", { cx: "9", cy: "17", r: "1.3", fill: "currentColor" }), _jsx("path", { d: "M15 7a5 5 0 0 1 4 4M15 3a9 9 0 0 1 8 8", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round" })] }));
}
function ActivityHeader({ act, onRename, onDelete, }) {
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(act.name);
    const user = useUser();
    return (_jsxs("div", { className: "activity-header", children: [_jsxs("div", { className: "activity-header-main", children: [_jsxs("div", { className: "feed-head", children: [_jsx(Avatar, { user: user, size: 52 }), _jsxs("div", { className: "feed-who", children: [_jsx("div", { className: "feed-name", children: user.displayName ?? 'Io' }), _jsxs("div", { className: "feed-meta", children: [_jsx(SportIcon, { sport: act.sport }), " ", dateAt(act.startTime, act.tzOffset)] })] })] }), editing ? (_jsxs("form", { className: "rename", onSubmit: async (e) => {
                            e.preventDefault();
                            if (name.trim())
                                await onRename(name.trim());
                            setEditing(false);
                        }, children: [_jsx("input", { autoFocus: true, value: name, onChange: (e) => setName(e.target.value), maxLength: 120 }), _jsx("button", { className: "btn primary", children: "Salva" }), _jsx("button", { type: "button", className: "btn ghost", onClick: () => setEditing(false), children: "Annulla" })] })) : (_jsx("h1", { onClick: () => setEditing(true), title: "Tocca per rinominare", children: act.name })), _jsxs("div", { className: "activity-tags", children: [_jsxs("span", { children: [_jsx(SportIcon, { sport: act.sport }), " ", sportFull(act.sport, act.subSport)] }), act.device && (_jsxs("span", { children: [_jsx(DeviceIcon, {}), " ", prettyDevice(act.device)] }))] })] }), _jsxs("div", { className: "activity-header-actions", children: [_jsx("button", { className: "btn ghost small", onClick: () => setEditing(true), children: "Rinomina" }), _jsx("button", { className: "btn ghost small danger", onClick: () => {
                            if (confirm(`Eliminare "${act.name}"?`))
                                onDelete();
                        }, children: "Elimina" })] })] }));
}
function Stat({ v, u, l }) {
    return (_jsxs("div", { className: "stat", children: [_jsx("div", { className: "stat-l", children: l }), _jsxs("div", { className: "stat-v", children: [v, u && v !== DASH && _jsxs("small", { children: [" ", u] })] })] }));
}
/** I dati principali, subito sotto la mappa (come Strava). */
function MainStats({ act }) {
    return (_jsxs("div", { className: "stat-grid main-stats", children: [_jsx(Stat, { v: km(act.distance), u: "km", l: "Distanza" }), _jsx(Stat, { v: n0(act.elevGain), u: "m", l: "Dislivello positivo" }), _jsx(Stat, { v: duration(act.movingTime), l: "Tempo in movimento" }), act.hasPower ? _jsx(Stat, { v: n0(act.avgPower), u: "W", l: "Potenza media" }) : _jsx(Stat, { v: kmh(act.maxSpeed), u: "km/h", l: "Velocit\u00E0 max" }), _jsx(Stat, { v: kmh(act.avgSpeed), u: "km/h", l: "Velocit\u00E0 media" }), act.hasHr ? _jsx(Stat, { v: n0(act.avgHr), u: "bpm", l: "FC media" }) : _jsx(Stat, { v: duration(act.elapsedTime), l: "Tempo totale" }), act.avgCad != null && _jsx(Stat, { v: n0(act.avgCad), u: "rpm", l: "Cadenza media" }), act.hasPower && _jsx(Stat, { v: n0(act.kj), u: "kJ", l: "Lavoro" })] }));
}
/** Dati secondari, in fondo. */
function OtherStats({ act }) {
    return (_jsx(Section, { title: "Altri dati", children: _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { v: duration(act.elapsedTime), l: "Tempo totale" }), act.avgTemp != null && _jsx(Stat, { v: n0(act.avgTemp), u: "\u00B0C", l: "Temperatura media" }), act.device && _jsx(Stat, { v: prettyDevice(act.device) ?? DASH, l: "Dispositivo" })] }) }));
}
function Section({ title, children, extra }) {
    return (_jsxs("section", { className: "act-section", children: [_jsxs("div", { className: "act-section-head", children: [_jsx("h2", { children: title }), extra] }), children] }));
}
/** Curva di potenza dell'uscita, a confronto con i migliori di sempre, delle ultime 8 settimane e di quest'anno. */
function ActivityPowerCurve({ act }) {
    const user = useUser();
    const [others, setOthers] = useState(null);
    useEffect(() => {
        let alive = true;
        // stesso tipo di attività: le uscite in bici con le bici, la corsa con la corsa
        const same = (a) => a.hasPower && !!a.powerCurve && a.sport === act.sport && isBike(a) === isBike(act);
        allActivities(user.uid)
            .then((l) => alive && setOthers(l.filter(same)))
            .catch(() => alive && setOthers([]));
        return () => {
            alive = false;
        };
    }, [user.uid, act]);
    const lines = useMemo(() => {
        const out = [{ k: 'ride', label: 'Questa uscita', color: '#fc5200', curve: rideCurve(act), main: true }];
        if (!others)
            return out;
        // l'uscita stessa conta nei migliori (se è un record, la percentuale è 100%)
        const list = others.some((a) => a.id === act.id) ? others : [...others, act];
        const sets = periodSets(list);
        for (const p of PERIODS)
            out.push({ k: p.k, label: p.l, color: p.color, curve: bestCurve(sets[p.k]), dash: p.k === 'weeks' ? '6 4' : undefined });
        return out;
    }, [act, others]);
    return (_jsxs(Section, { title: "Curva di potenza", children: [_jsx(PowerCurve, { lines: lines, pct: others ? { of: 'ride', vs: 'all' } : undefined }), _jsx("p", { className: "muted section-hint", children: "Per ogni durata, la migliore potenza media di questa uscita e i tuoi migliori di sempre, delle ultime 8 settimane e di quest'anno. La colonna % confronta l'uscita con il migliore di sempre." })] }));
}
/** Segmenti percorsi in questa uscita (ogni passaggio); toccandone uno si mostra il tratto sulla mappa. */
function ActivitySegments({ act, stream, onPick }) {
    const user = useUser();
    const [list, setList] = useState(null);
    useEffect(() => {
        if (!stream.lat)
            return;
        let alive = true;
        effortsForActivity(user.uid, act, stream)
            .then((l) => alive && setList(l))
            .catch(() => alive && setList([]));
        return () => {
            alive = false;
        };
    }, [user.uid, act, stream]);
    if (!stream.lat)
        return null;
    return (_jsx(Section, { title: "Segmenti", extra: _jsx(Link, { className: "btn small primary", to: `/uscita/${act.id}/nuovo-segmento`, children: "+ Crea segmento" }), children: !list ? (_jsx("p", { className: "muted", children: "Cerco i segmenti\u2026" })) : list.length === 0 ? (_jsxs("p", { className: "muted", children: ["Nessun segmento in questa uscita. Premi ", _jsx("b", { children: "Crea segmento" }), " per sceglierne uno sulla mappa."] })) : (_jsx("ul", { className: "act-segments", children: list.map(({ segment, effort, rank, of }) => (_jsxs("li", { children: [_jsxs("button", { className: "act-seg-row", onClick: () => onPick({ a: effort.a, b: effort.b }), title: "Mostra il tratto sulla mappa", children: [_jsx("span", { className: 'rank' + (rank === 1 ? ' pr' : rank <= 3 ? ' top' : ''), children: rank === 1 ? 'PR' : `${rank}°` }), _jsxs("span", { className: "act-seg-name", children: [_jsx("b", { children: segment.name }), _jsxs("small", { className: "muted", children: [km(segment.distance), " km \u00B7 ", n1(segment.avgGrade), "% \u00B7 ", rank, "\u00B0 di ", of] })] }), _jsxs("span", { className: "act-seg-time", children: [_jsx("b", { children: duration(effort.elapsed) }), _jsxs("small", { className: "muted", children: [kmh(effort.avgSpeed), " km/h", effort.avgPower ? ` · ${effort.avgPower} W` : ''] })] })] }), _jsx(Link, { className: "act-seg-link", to: `/segmento/${segment.id}`, "aria-label": `Classifica di ${segment.name}`, children: "\u203A" })] }, effort.id))) })) }));
}
/** Asse x dei grafici: distanza se c'è, altrimenti tempo. */
export function xAxis(s) {
    if (s.dist)
        return { x: s.dist, fmt: (v) => `${km(v)} km` };
    return { x: s.t, fmt: (v) => duration(v) };
}
/** Sezioni Potenza, Dislivello, Velocità e FC: grafico scorribile e, sotto, media e massima. */
function Sections({ act, stream, derived, onScrub }) {
    const { settings } = useSettings();
    const all = useMemo(() => rangeStats(stream, derived), [stream, derived]);
    const { x, fmt } = useMemo(() => xAxis(stream), [stream]);
    const sm = (a, sec) => smoothTime(stream.t, a, sec);
    const power = useMemo(() => (stream.pow ? sm(stream.pow, 5) : null), [stream]);
    const speed = useMemo(() => (stream.spd ? sm(stream.spd.map((v) => v * 3.6), 5) : null), [stream]);
    const hr = useMemo(() => (stream.hr ? sm(stream.hr, 3) : null), [stream]);
    const alt = derived.altS ?? stream.alt;
    const altRange = useMemo(() => {
        if (!alt)
            return null;
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of alt) {
            if (v < lo)
                lo = v;
            if (v > hi)
                hi = v;
        }
        return { lo, hi };
    }, [alt]);
    const chart = (s) => _jsx(ScrubChart, { x: x, xFmt: fmt, series: [s], panelHeight: 130, onScrub: onScrub });
    const t = tss(all.np, all.moving, settings.ftp ?? 0);
    return (_jsxs(_Fragment, { children: [power && (_jsxs(Section, { title: "Potenza", children: [chart({ key: 'pow', label: 'Potenza', unit: 'W', color: CHART_COLORS.pow, values: power, fmt: n0, avg: all.avgPower, zero: true }), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { v: n0(all.avgPower), u: "W", l: "Media" }), _jsx(Stat, { v: n0(all.maxPower), u: "W", l: "Massima" }), _jsx(Stat, { v: n0(all.np), u: "W", l: "Normalizzata" }), settings.weightKg ? _jsx(Stat, { v: n2(all.np / settings.weightKg), u: "W/kg", l: "NP per kg" }) : null, settings.ftp ? _jsx(Stat, { v: n2(t.if), l: "Intensit\u00E0 (IF)" }) : null, settings.ftp ? _jsx(Stat, { v: n0(t.tss), l: "Carico (TSS)" }) : null] })] })), alt && altRange && (_jsxs(Section, { title: "Dislivello", children: [chart({ key: 'alt', label: 'Quota', unit: 'm', color: CHART_COLORS.alt, values: alt, fmt: n0, fill: true }), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { v: n0(act.elevGain), u: "m", l: "Salita" }), _jsx(Stat, { v: n0(all.elevLoss), u: "m", l: "Discesa" }), _jsx(Stat, { v: n0(altRange.hi), u: "m", l: "Quota massima" }), _jsx(Stat, { v: n0(altRange.lo), u: "m", l: "Quota minima" })] })] })), speed && (_jsxs(Section, { title: "Velocit\u00E0", children: [chart({ key: 'spd', label: 'Velocità', unit: 'km/h', color: CHART_COLORS.spd, values: speed, fmt: n1, avg: all.avgSpeed * 3.6, zero: true }), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { v: kmh(all.avgSpeed), u: "km/h", l: "Media" }), _jsx(Stat, { v: kmh(all.maxSpeed), u: "km/h", l: "Massima" }), _jsx(Stat, { v: duration(all.moving), l: "In movimento" })] })] })), hr && (_jsxs(Section, { title: "Frequenza cardiaca", children: [chart({ key: 'hr', label: 'FC', unit: 'bpm', color: CHART_COLORS.hr, values: hr, fmt: n0, avg: all.avgHr }), _jsxs("div", { className: "stat-grid", children: [_jsx(Stat, { v: n0(all.avgHr), u: "bpm", l: "Media" }), _jsx(Stat, { v: n0(all.maxHr), u: "bpm", l: "Massima" }), settings.maxHr ? _jsx(Stat, { v: n0((all.avgHr / settings.maxHr) * 100), u: "%", l: "Della FC max" }) : null] })] }))] }));
}
const SMOOTHING = [
    { v: 1, l: '1s' },
    { v: 3, l: '3s' },
    { v: 10, l: '10s' },
    { v: 30, l: '30s' },
];
/** Analisi dettagliata: tutti i canali insieme, selezione di un tratto e creazione dei segmenti. */
function Analysis({ act, stream, derived, selection, setSelection, onHover, }) {
    const [xMode, setXMode] = useState(stream.dist ? 'dist' : 'time');
    const [smoothing, setSmoothing] = useState(3);
    const [zoom, setZoom] = useState(null);
    const [touchSelect, setTouchSelect] = useState(false);
    const coarse = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
    const navigate = useNavigate();
    const stats = useMemo(() => (selection ? rangeStats(stream, derived, selection.a, selection.b) : rangeStats(stream, derived)), [stream, derived, selection]);
    /** Apre l'editor del segmento partendo dal tratto selezionato. */
    function createFromSelection(sel) {
        const a = Math.min(sel.a, sel.b);
        const b = Math.max(sel.a, sel.b);
        navigate(`/uscita/${act.id}/nuovo-segmento?a=${a}&b=${b}`);
    }
    return (_jsxs(Section, { title: "Analisi", children: [_jsxs("p", { className: "muted section-hint", children: ["Seleziona un tratto sul grafico (", coarse ? 'premi "Seleziona tratto" e trascina' : 'trascina col mouse', ") per vederne le medie o crearne un segmento."] }), _jsxs("div", { className: "analysis-chart", children: [_jsx(AveragesBar, { stats: stats, selection: !!selection, act: act }), _jsxs("div", { className: "chart-controls", children: [stream.dist && (_jsxs("div", { className: "seg", children: [_jsx("button", { className: xMode === 'dist' ? 'on' : '', onClick: () => setXMode('dist'), children: "Distanza" }), _jsx("button", { className: xMode === 'time' ? 'on' : '', onClick: () => setXMode('time'), children: "Tempo" })] })), _jsx("div", { className: "seg", title: "Smussatura delle tracce", children: SMOOTHING.map((s) => (_jsx("button", { className: smoothing === s.v ? 'on' : '', onClick: () => setSmoothing(s.v), children: s.l }, s.v))) }), coarse && (_jsx("button", { className: 'btn small' + (touchSelect ? ' primary' : ''), onClick: () => setTouchSelect(!touchSelect), children: touchSelect ? 'Selezione attiva' : 'Seleziona tratto' })), selection && (_jsxs(_Fragment, { children: [_jsx("button", { className: "btn small", onClick: () => setZoom(selection), children: "Zoom sul tratto" }), stream.lat && (_jsx("button", { className: "btn small primary", onClick: () => createFromSelection(selection), children: "Crea segmento" })), _jsx("button", { className: "btn small ghost", onClick: () => setSelection(null), children: "Annulla selezione" })] })), zoom && (_jsx("button", { className: "btn small ghost", onClick: () => setZoom(null), children: "Vista intera" }))] }), _jsx(ActivityChart, { stream: stream, derived: derived, xMode: xMode, smoothing: smoothing, selection: selection, zoom: zoom, touchSelect: touchSelect, onHover: onHover, onSelect: setSelection }), derived.grade && (_jsxs("div", { className: "grade-legend", children: [_jsx("span", { className: "muted", children: "Pendenza" }), GRADE_LEGEND.map((g) => (_jsxs("span", { children: [_jsx("i", { style: { background: g.color } }), g.label] }, g.label)))] }))] })] }));
}
function AveragesBar({ stats, selection, act }) {
    const { settings } = useSettings();
    const w = settings.weightKg;
    const items = [];
    items.push([duration(selection ? stats.elapsed : stats.moving), '', selection ? 'Tempo' : 'In movimento']);
    if (stats.distance)
        items.push([km(stats.distance), 'km', 'Distanza']);
    items.push([kmh(stats.avgSpeed), 'km/h', 'Velocità']);
    if (act.hasPower) {
        items.push([n0(stats.avgPower), 'W', 'Potenza']);
        items.push([n0(stats.np), 'W', 'NP']);
        if (w)
            items.push([n2(stats.avgPower / w), 'W/kg', 'W/kg']);
    }
    if (act.hasHr)
        items.push([n0(stats.avgHr), 'bpm', 'Cardio']);
    if (Number.isFinite(stats.avgCad))
        items.push([n0(stats.avgCad), 'rpm', 'Cadenza']);
    if (stats.elevGain || selection)
        items.push([n0(stats.elevGain), 'm', 'Salita']);
    if (selection && stats.distance)
        items.push([n1(stats.avgGrade), '%', 'Pendenza']);
    if (selection && stats.vam > 0)
        items.push([n0(stats.vam), 'm/h', 'VAM']);
    return (_jsxs("div", { className: 'averages' + (selection ? ' is-selection' : ''), children: [_jsx("div", { className: "averages-title", children: selection ? 'Tratto selezionato' : 'Medie uscita' }), _jsx("div", { className: "averages-items", children: items.map(([v, u, l]) => (_jsxs("div", { className: "avg", children: [_jsx("b", { children: v }), u && v !== DASH && _jsxs("small", { children: [" ", u] }), _jsx("span", { children: l })] }, l))) })] }));
}
