import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { POWER_CURVE_DURATIONS } from '../lib/metrics';
import { durLabel } from '../lib/power';
/** Durate mostrate nella tabella sotto il grafico. */
const TABLE = [5, 15, 30, 60, 120, 300, 480, 600, 960, 1200, 1800, 3600, 5400, 7200, 10800, 18000];
/** Tacche dell'asse orizzontale. */
const TICKS = [1, 5, 30, 60, 300, 1200, 3600, 7200, 18000];
const W = 400;
const H = 210;
const PAD = { l: 34, r: 10, t: 10, b: 22 };
/**
 * Curva di potenza: per ogni durata la migliore potenza media. Più linee a confronto (questa uscita, periodi),
 * con un cursore da trascinare e la tabella dei valori sotto.
 * `pct`: aggiunge in tabella la colonna "%" della linea `pct.of` rispetto a `pct.vs`.
 */
export function PowerCurve({ lines, pct }) {
    const [hidden, setHidden] = useState({});
    const [cur, setCur] = useState(null);
    const svgRef = useRef(null);
    const visible = lines.filter((l) => !hidden[l.k]);
    const durs = useMemo(() => POWER_CURVE_DURATIONS.filter((d) => lines.some((l) => l.curve[d])), [lines]);
    const chart = useMemo(() => {
        if (durs.length < 2)
            return null;
        const dMin = durs[0];
        const dMax = durs[durs.length - 1];
        let wMax = 0;
        for (const l of visible)
            for (const d of durs)
                wMax = Math.max(wMax, l.curve[d]?.w ?? 0);
        if (!wMax)
            wMax = 100;
        const step = wMax > 1000 ? 250 : wMax > 500 ? 100 : 50;
        const top = Math.ceil((wMax * 1.05) / step) * step;
        const lx = (d) => PAD.l + ((Math.log(d) - Math.log(dMin)) / (Math.log(dMax) - Math.log(dMin))) * (W - PAD.l - PAD.r);
        const ly = (w) => H - PAD.b - (w / top) * (H - PAD.t - PAD.b);
        const yTicks = [];
        for (let v = 0; v <= top; v += step)
            yTicks.push(v);
        // non troppe tacche verticali
        const every = Math.ceil(yTicks.length / 6);
        return { dMin, dMax, top, lx, ly, yTicks: yTicks.filter((_, i) => i % every === 0) };
    }, [durs, visible]);
    if (!chart)
        return _jsx("p", { className: "muted", children: "Servono uscite con la potenza per disegnare la curva." });
    const { lx, ly } = chart;
    const path = (c) => durs
        .filter((d) => c[d])
        .map((d, i) => `${i ? 'L' : 'M'}${lx(d).toFixed(1)},${ly(c[d].w).toFixed(1)}`)
        .join('');
    const pick = (e) => {
        const r = svgRef.current.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        let best = durs[0];
        for (const d of durs)
            if (Math.abs(lx(d) - x) < Math.abs(lx(best) - x))
                best = d;
        setCur(best);
    };
    const ordered = [...visible].sort((a, b) => Number(!!a.main) - Number(!!b.main));
    const tableDurs = TABLE.filter((d) => lines.some((l) => l.curve[d]));
    const ofLine = pct && lines.find((l) => l.k === pct.of);
    const vsLine = pct && lines.find((l) => l.k === pct.vs);
    let tip = null;
    if (cur != null) {
        const rows = visible.filter((l) => l.curve[cur]);
        const x = lx(cur);
        const bw = 132;
        const bh = 20 + rows.length * 16;
        const bx = x > W / 2 ? x - bw - 8 : x + 8;
        tip = (_jsxs("g", { className: "pc-tip", pointerEvents: "none", children: [_jsx("line", { x1: x, x2: x, y1: PAD.t, y2: H - PAD.b, className: "pc-cursor" }), rows.map((l) => (_jsx("circle", { cx: x, cy: ly(l.curve[cur].w), r: 3.5, fill: l.color, stroke: "#0f1115", strokeWidth: 1.5 }, l.k))), _jsx("rect", { x: bx, y: PAD.t, width: bw, height: bh, rx: 7 }), _jsx("text", { x: bx + 8, y: PAD.t + 15, className: "pc-tip-h", children: durLabel(cur) }), rows.map((l, i) => (_jsxs("text", { x: bx + 8, y: PAD.t + 32 + i * 16, className: "pc-tip-r", children: [_jsx("tspan", { fill: l.color, children: "\u25CF " }), l.label, _jsxs("tspan", { x: bx + bw - 8, textAnchor: "end", fontWeight: 700, children: [l.curve[cur].w, " W"] })] }, l.k)))] }));
    }
    return (_jsxs("div", { className: "power-curve", children: [_jsx("div", { className: "pw-legend", role: "group", "aria-label": "Linee da mostrare", children: lines.map((l) => (_jsxs("button", { className: 'pw-chip' + (hidden[l.k] ? '' : ' on'), "aria-pressed": !hidden[l.k], onClick: () => setHidden({ ...hidden, [l.k]: !hidden[l.k] }), style: { ['--c']: l.color }, children: [_jsx("i", {}), l.label] }, l.k))) }), _jsxs("svg", { ref: svgRef, className: "pc-chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Curva di potenza", onPointerDown: (e) => {
                    e.target.setPointerCapture?.(e.pointerId);
                    pick(e);
                }, onPointerMove: (e) => e.buttons && pick(e), children: [chart.yTicks.map((v) => (_jsxs("g", { children: [_jsx("line", { x1: PAD.l, x2: W - PAD.r, y1: ly(v), y2: ly(v), className: "pc-grid" }), _jsx("text", { x: PAD.l - 5, y: ly(v) + 3.5, textAnchor: "end", className: "pc-axis", children: v })] }, v))), TICKS.filter((d) => d >= chart.dMin && d <= chart.dMax).map((d) => (_jsxs("g", { children: [_jsx("line", { x1: lx(d), x2: lx(d), y1: PAD.t, y2: H - PAD.b, className: "pc-grid" }), _jsx("text", { x: lx(d), y: H - 6, textAnchor: "middle", className: "pc-axis", children: durLabel(d) })] }, d))), ordered.map((l) => (_jsx("path", { d: path(l.curve), fill: "none", stroke: l.color, strokeWidth: l.main ? 3 : 2, strokeDasharray: l.dash, strokeLinejoin: "round", strokeLinecap: "round" }, l.k))), tip] }), _jsx("p", { className: "muted pw-note", children: "Tocca o trascina sul grafico per leggere i valori." }), _jsxs("table", { className: "pw-table pc-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Durata" }), lines.map((l) => (_jsx("th", { style: { color: l.color }, children: l.label }, l.k))), ofLine && vsLine && _jsx("th", { children: "%" })] }) }), _jsx("tbody", { children: tableDurs.map((d) => {
                            const a = ofLine?.curve[d]?.w;
                            const b = vsLine?.curve[d]?.w;
                            return (_jsxs("tr", { className: cur === d ? 'on' : undefined, onClick: () => setCur(d), children: [_jsx("td", { className: "pw-dur", children: durLabel(d) }), lines.map((l) => {
                                        const p = l.curve[d];
                                        return (_jsx("td", { children: !p ? (_jsx("span", { className: "muted", children: "\u2013" })) : p.act ? (_jsx(Link, { to: `/uscita/${p.act.id}`, title: p.act.name, onClick: (e) => e.stopPropagation(), children: _jsxs("span", { children: [_jsx("b", { children: p.w }), " W"] }) })) : (_jsxs("span", { children: [_jsx("b", { children: p.w }), " W"] })) }, l.k));
                                    }), ofLine && vsLine && _jsx("td", { className: "pc-pct", children: a && b ? `${Math.round((a / b) * 100)}%` : '–' })] }, d));
                        }) })] })] }));
}
