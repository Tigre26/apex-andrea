import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { smoothTime } from '../lib/metrics';
import { duration, km, n0, n1 } from '../lib/format';
import { gradeColor } from '../lib/colors';
const PANELS = [
    { key: 'pow', label: 'Potenza', unit: 'W', color: '#b16cff', height: 96, smoothable: true, get: (s) => s.pow, fmt: n0 },
    { key: 'hr', label: 'Cardio', unit: 'bpm', color: '#ff5a5f', height: 80, smoothable: true, get: (s) => s.hr, fmt: n0 },
    { key: 'cad', label: 'Cadenza', unit: 'rpm', color: '#2ec4d6', height: 72, smoothable: true, get: (s) => s.cad, fmt: n0 },
    {
        key: 'spd',
        label: 'Velocità',
        unit: 'km/h',
        color: '#4c8dff',
        height: 80,
        smoothable: true,
        get: (s) => (s.spd ? s.spd.map((v) => v * 3.6) : undefined),
        fmt: n1,
    },
    { key: 'alt', label: 'Altitudine', unit: 'm', color: '#9aa4b2', height: 110, smoothable: false, get: (_s, d) => d.altS, fmt: n0 },
];
const Y_AXIS = 46;
export function ActivityChart(props) {
    const { stream, derived, xMode, smoothing, selection, touchSelect, zoom } = props;
    const wrapRef = useRef(null);
    const plotsRef = useRef([]);
    const cbRef = useRef(props);
    cbRef.current = props;
    const [hoverIdx, setHoverIdx] = useState(null);
    const x = useMemo(() => (xMode === 'dist' && stream.dist ? stream.dist.map((v) => v / 1000) : derived.mt), [stream, derived, xMode]);
    const panels = useMemo(() => {
        return PANELS.map((p) => {
            let y = p.get(stream, derived);
            if (!y)
                return null;
            if (p.smoothable && smoothing > 1)
                y = smoothTime(stream.t, y, smoothing);
            return { def: p, y };
        }).filter((p) => p !== null);
    }, [stream, derived, smoothing]);
    // creazione dei grafici
    useEffect(() => {
        const wrap = wrapRef.current;
        const width = wrap.clientWidth;
        const grade = derived.grade;
        const plots = [];
        const noop = () => null;
        const xIsDist = xMode === 'dist' && !!stream.dist;
        panels.forEach(({ def, y }, i) => {
            const last = i === panels.length - 1;
            const el = document.createElement('div');
            el.className = 'chart-panel';
            const label = document.createElement('div');
            label.className = 'chart-label';
            label.textContent = `${def.label} (${def.unit})`;
            label.style.color = def.color;
            el.appendChild(label);
            wrap.appendChild(el);
            const isAlt = def.key === 'alt';
            const fill = isAlt && grade
                ? (u) => {
                    const ctx = u.ctx;
                    const { left, width: w } = u.bbox;
                    const g = ctx.createLinearGradient(left, 0, left + w, 0);
                    const cssW = w / uPlot.pxRatio;
                    const step = 3;
                    for (let px = 0; px <= cssW; px += step) {
                        const idx = u.posToIdx(px);
                        if (idx == null || idx < 0)
                            continue;
                        g.addColorStop(Math.min(1, px / cssW), gradeColor(grade[idx]));
                    }
                    return g;
                }
                : def.color + '26';
            const opts = {
                width,
                height: def.height + (last ? 28 : 0),
                padding: [8, 10, 0, 0],
                legend: { show: false },
                cursor: {
                    x: true,
                    y: false,
                    points: { show: true, size: 7, fill: def.color, stroke: '#fff', width: 1 },
                    drag: { x: false, y: false, setScale: false },
                    bind: { mousedown: noop, mouseup: noop, mousemove: noop, mouseleave: noop, mouseenter: noop, dblclick: noop },
                },
                select: { show: true, over: true, left: 0, top: 0, width: 0, height: 0 },
                scales: { x: { time: false } },
                axes: [
                    {
                        stroke: '#8b93a1',
                        grid: { stroke: 'rgba(255,255,255,0.06)', width: 1 },
                        ticks: { show: last, stroke: 'rgba(255,255,255,0.15)' },
                        size: last ? 28 : 0,
                        values: last
                            ? (_u, splits) => splits.map((v) => (xIsDist ? n1(v) : axisTime(v, x[x.length - 1] >= 3600)))
                            : (_u, splits) => splits.map(() => ''),
                        space: xIsDist ? 50 : 60,
                    },
                    {
                        stroke: '#8b93a1',
                        size: Y_AXIS,
                        grid: { stroke: 'rgba(255,255,255,0.06)', width: 1 },
                        ticks: { show: false },
                        space: 28,
                        // niente etichetta sul minimo: verrebbe tagliata a metà
                        values: (u, splits) => splits.map((v) => (v === u.scales.y.min ? '' : n0(v))),
                    },
                ],
                series: [
                    {},
                    {
                        stroke: isAlt ? 'rgba(230,235,245,0.7)' : def.color,
                        width: isAlt ? 1 : 1.2,
                        fill,
                        fillTo: (u) => u.scales.y.min ?? 0,
                        points: { show: false },
                    },
                ],
            };
            if (isAlt) {
                opts.scales.y = {
                    range: (_u, min, max) => {
                        const pad = Math.max(10, (max - min) * 0.08);
                        return [Math.floor((min - pad) / 10) * 10, Math.ceil((max + pad) / 10) * 10];
                    },
                };
            }
            else {
                opts.scales.y = { range: (_u, _min, max) => [0, max > 0 ? max * 1.05 : 1] };
            }
            const u = new uPlot(opts, [Array.from(x), Array.from(y)], el);
            plots.push(u);
        });
        plotsRef.current = plots;
        // allinea zoom e selezione correnti
        applyZoom(plots, x, cbRef.current.zoom);
        drawSelection(plots, x, cbRef.current.selection);
        const ro = new ResizeObserver(() => {
            const w = wrap.clientWidth;
            plots.forEach((u) => u.setSize({ width: w, height: u.height }));
            drawSelection(plots, x, cbRef.current.selection);
        });
        ro.observe(wrap);
        return () => {
            ro.disconnect();
            plots.forEach((u) => u.destroy());
            wrap.querySelectorAll('.chart-panel').forEach((e) => e.remove());
            plotsRef.current = [];
        };
    }, [panels, x, stream, derived, xMode]);
    useEffect(() => applyZoom(plotsRef.current, x, zoom), [zoom, x]);
    useEffect(() => drawSelection(plotsRef.current, x, selection), [selection, x, zoom]);
    // gestione del puntatore (mouse e dito) su tutti i pannelli
    useEffect(() => {
        const wrap = wrapRef.current;
        let down = null;
        const plotLeft = (clientX) => {
            const u = plotsRef.current[0];
            if (!u)
                return null;
            const r = u.over.getBoundingClientRect();
            return { left: Math.max(0, Math.min(r.width, clientX - r.left)), inside: clientX >= r.left && clientX <= r.right };
        };
        const setCursor = (left) => {
            const plots = plotsRef.current;
            if (left == null) {
                plots.forEach((u) => u.setCursor({ left: -10, top: -10 }));
                setHoverIdx(null);
                cbRef.current.onHover(null);
                return;
            }
            let idx = null;
            plots.forEach((u) => {
                u.setCursor({ left, top: u.over.clientHeight / 2 });
                idx = u.cursor.idx ?? idx;
            });
            if (idx == null && plots[0])
                idx = plots[0].posToIdx(left);
            setHoverIdx(idx);
            cbRef.current.onHover(idx);
        };
        const selecting = (type) => type === 'mouse' || cbRef.current.touchSelect;
        const onDown = (e) => {
            const p = plotLeft(e.clientX);
            if (!p || !p.inside || e.button > 0)
                return;
            const u = plotsRef.current[0];
            down = { id: e.pointerId, startLeft: p.left, startIdx: u.posToIdx(p.left), type: e.pointerType, moved: false };
            if (e.pointerType !== 'mouse')
                setCursor(p.left);
            if (selecting(e.pointerType)) {
                wrap.setPointerCapture(e.pointerId);
                if (e.pointerType !== 'mouse')
                    e.preventDefault();
            }
        };
        const onMove = (e) => {
            const p = plotLeft(e.clientX);
            if (!p)
                return;
            if (down && down.id === e.pointerId) {
                if (Math.abs(p.left - down.startLeft) > 4)
                    down.moved = true;
                if (down.moved && selecting(down.type)) {
                    const u = plotsRef.current[0];
                    const i2 = u.posToIdx(p.left);
                    const a = Math.min(down.startIdx, i2);
                    const b = Math.max(down.startIdx, i2);
                    if (b > a)
                        cbRef.current.onSelect({ a, b });
                }
                setCursor(p.left);
                return;
            }
            if (e.pointerType === 'mouse') {
                if (p.inside)
                    setCursor(p.left);
                else
                    setCursor(null);
            }
        };
        const onUp = (e) => {
            if (!down || down.id !== e.pointerId)
                return;
            if (!down.moved && (down.type === 'mouse' || cbRef.current.touchSelect))
                cbRef.current.onSelect(null);
            down = null;
        };
        const onLeave = (e) => {
            if (e.pointerType === 'mouse' && !down)
                setCursor(null);
        };
        const onCancel = () => {
            down = null;
        };
        wrap.addEventListener('pointerdown', onDown);
        wrap.addEventListener('pointermove', onMove);
        wrap.addEventListener('pointerup', onUp);
        wrap.addEventListener('pointercancel', onCancel);
        wrap.addEventListener('pointerleave', onLeave);
        return () => {
            wrap.removeEventListener('pointerdown', onDown);
            wrap.removeEventListener('pointermove', onMove);
            wrap.removeEventListener('pointerup', onUp);
            wrap.removeEventListener('pointercancel', onCancel);
            wrap.removeEventListener('pointerleave', onLeave);
        };
    }, []);
    return (_jsxs("div", { className: "chart", children: [_jsx(Readout, { stream: stream, derived: derived, idx: hoverIdx, panels: panels }), _jsx("div", { ref: wrapRef, className: 'chart-wrap' + (touchSelect ? ' touch-select' : '') })] }));
}
function Readout({ stream, derived, idx, panels, }) {
    const has = idx != null && idx >= 0 && idx < stream.n;
    return (_jsxs("div", { className: 'readout' + (has ? '' : ' readout-idle'), children: [_jsxs("span", { className: "ro-item", children: [_jsx("b", { children: has ? duration(derived.mt[idx]) : '–' }), " ", _jsx("small", { children: "tempo" })] }), stream.dist && (_jsxs("span", { className: "ro-item", children: [_jsx("b", { children: has ? km(stream.dist[idx]) : '–' }), " ", _jsx("small", { children: "km" })] })), panels.map(({ def, y }) => (_jsxs("span", { className: "ro-item", style: { color: def.color }, children: [_jsx("b", { children: has ? def.fmt(y[idx]) : '–' }), " ", _jsx("small", { children: def.unit })] }, def.key))), derived.grade && (_jsxs("span", { className: "ro-item", style: { color: has ? gradeColor(derived.grade[idx]) : undefined }, children: [_jsx("b", { children: has ? n1(derived.grade[idx]) : '–' }), " ", _jsx("small", { children: "%" })] })), !has && _jsx("span", { className: "ro-hint", children: "Passa sul grafico per i valori istantanei \u00B7 trascina per selezionare un tratto" })] }));
}
function axisTime(v, hours) {
    const h = Math.floor(v / 3600);
    const m = Math.floor((v % 3600) / 60);
    const sec = Math.floor(v % 60);
    const pad = (n) => String(n).padStart(2, '0');
    return hours ? `${h}:${pad(m)}` : `${m}:${pad(sec)}`;
}
function applyZoom(plots, x, zoom) {
    const min = zoom ? x[zoom.a] : x[0];
    const max = zoom ? x[zoom.b] : x[x.length - 1];
    plots.forEach((u) => u.setScale('x', { min, max }));
}
function drawSelection(plots, x, sel) {
    plots.forEach((u) => {
        if (!sel) {
            u.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
            return;
        }
        const l = Math.max(0, u.valToPos(x[sel.a], 'x'));
        const r = Math.min(u.over.clientWidth, u.valToPos(x[sel.b], 'x'));
        u.setSelect({ left: l, top: 0, width: Math.max(0, r - l), height: u.over.clientHeight }, false);
    });
}
