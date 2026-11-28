import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
const GUTTER = 64;
const AXIS = 46;
/** Grafico a pannelli in stile Strava: si scorre trascinando il cursore col dito o col mouse. */
export function ScrubChart({ x, xFmt, from = 0, to = x.length - 1, series, panelHeight = 96, onScrub }) {
    const wrapRef = useRef(null);
    const [width, setWidth] = useState(0);
    // Il cursore parte tutto a sinistra: lì si vedono le medie.
    const [cur, setCur] = useState(from);
    const dragging = useRef(false);
    useEffect(() => {
        const el = wrapRef.current;
        if (!el)
            return;
        const ro = new ResizeObserver(() => setWidth(el.clientWidth));
        ro.observe(el);
        setWidth(el.clientWidth);
        return () => ro.disconnect();
    }, []);
    useEffect(() => setCur(from), [from, to]);
    const atStart = cur <= from;
    const W = Math.max(0, width - GUTTER - 18);
    const x0 = x[from];
    const x1 = x[to] > x0 ? x[to] : x0 + 1;
    const px = (v) => GUTTER + ((v - x0) / (x1 - x0)) * W;
    const panels = useMemo(() => {
        if (W <= 0)
            return [];
        const cols = Math.max(2, Math.round(W / 1.5));
        return series.map((s) => {
            let lo = Infinity;
            let hi = -Infinity;
            for (let i = from; i <= to; i++) {
                const v = s.values[i];
                if (Number.isFinite(v)) {
                    if (v < lo)
                        lo = v;
                    if (v > hi)
                        hi = v;
                }
            }
            if (!Number.isFinite(lo))
                return { s, d: '', lo: 0, hi: 1 };
            if (s.zero)
                lo = Math.min(0, lo);
            const pad = (hi - lo || 1) * 0.08;
            lo = s.zero ? lo : lo - pad;
            hi += pad;
            // una media per colonna di pixel
            const pts = [];
            let i = from;
            for (let c = 0; c < cols; c++) {
                const edge = x0 + ((c + 1) / cols) * (x1 - x0);
                let sum = 0;
                let n = 0;
                let xs = 0;
                while (i <= to && (x[i] <= edge || c === cols - 1)) {
                    if (Number.isFinite(s.values[i])) {
                        sum += s.values[i];
                        n++;
                        xs += x[i];
                    }
                    i++;
                }
                if (n)
                    pts.push([xs / n, sum / n]);
            }
            return { s, pts, lo, hi };
        });
    }, [series, from, to, W, x, x0, x1]);
    const total = series.length * panelHeight;
    const height = total + AXIS;
    function pick(clientX) {
        const el = wrapRef.current;
        if (!el)
            return;
        const r = el.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (clientX - r.left - GUTTER) / W));
        const target = x0 + f * (x1 - x0);
        let lo = from;
        let hi = to;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (x[mid] < target)
                lo = mid + 1;
            else
                hi = mid;
        }
        setCur(lo);
        onScrub?.(lo);
    }
    const cx = px(x[cur]);
    // l'etichetta della distanza segue il cursore, a destra del pallino (a sinistra se non c'è spazio)
    const labelX = cx + 62 <= width - 4 ? cx + 62 : cx - 62;
    return (_jsx("div", { ref: wrapRef, className: "scrub-chart", style: { height }, onPointerDown: (e) => {
            dragging.current = true;
            e.target.setPointerCapture?.(e.pointerId);
            pick(e.clientX);
        }, onPointerMove: (e) => {
            if (dragging.current || e.pointerType === 'mouse')
                pick(e.clientX);
        }, onPointerUp: () => (dragging.current = false), onPointerCancel: () => (dragging.current = false), onPointerLeave: (e) => {
            if (e.pointerType === 'mouse') {
                setCur(from);
                onScrub?.(null);
            }
        }, children: width > 0 && (_jsxs("svg", { width: width, height: height, children: [panels.map((p, k) => {
                    const top = k * panelHeight;
                    const pts = 'pts' in p ? p.pts ?? [] : [];
                    const y = (v) => top + 6 + (1 - (v - p.lo) / (p.hi - p.lo || 1)) * (panelHeight - 12);
                    const line = pts.map(([xv, v], i) => `${i ? 'L' : 'M'}${px(xv).toFixed(1)},${y(v).toFixed(1)}`).join('');
                    const area = p.s.fill && pts.length
                        ? `${line}L${px(pts[pts.length - 1][0]).toFixed(1)},${top + panelHeight}L${px(pts[0][0]).toFixed(1)},${top + panelHeight}Z`
                        : '';
                    const hasAvg = p.s.avg != null && Number.isFinite(p.s.avg);
                    const showAvg = atStart && hasAvg;
                    const v = showAvg ? p.s.avg : p.s.values[cur];
                    const mid = top + panelHeight / 2;
                    return (_jsxs("g", { children: [k > 0 && _jsx("line", { x1: 0, x2: width, y1: top, y2: top, className: "sc-sep" }), area && _jsx("path", { d: area, fill: p.s.color, fillOpacity: 0.35 }), _jsx("path", { d: line, fill: "none", stroke: p.s.color, strokeWidth: p.s.fill ? 1.5 : 1.6, strokeLinejoin: "round" }), p.s.avg != null && Number.isFinite(p.s.avg) && (_jsx("line", { x1: GUTTER, x2: GUTTER + W, y1: y(p.s.avg), y2: y(p.s.avg), stroke: p.s.color, strokeDasharray: "4 4", strokeOpacity: 0.8 })), Number.isFinite(v) && _jsx("circle", { cx: cx, cy: y(v), r: 4.5, fill: p.s.color, stroke: "#000", strokeWidth: 1 }), _jsx("text", { x: 8, y: mid + 2, className: "sc-val", children: Number.isFinite(v) ? p.s.fmt(v) : '–' }), _jsx("text", { x: 8, y: mid + 16, className: "sc-unit", children: showAvg ? `${p.s.unit} media` : p.s.unit }), series.length > 1 && (_jsx("text", { x: 8, y: mid - 14, className: "sc-name", fill: p.s.color, children: p.s.label }))] }, p.s.key));
                }), _jsx("line", { x1: cx, x2: cx, y1: 0, y2: total, className: "sc-cursor" }), _jsx("line", { x1: GUTTER, x2: GUTTER + W, y1: total + AXIS / 2, y2: total + AXIS / 2, className: "sc-axis" }), _jsx("rect", { x: labelX - 42, y: total + AXIS / 2 - 11, width: 84, height: 22, rx: 4, className: "sc-xlabel-bg" }), _jsx("text", { x: labelX, y: total + AXIS / 2 + 5, textAnchor: "middle", className: "sc-xlabel", children: atStart && series.some((s) => s.avg != null && Number.isFinite(s.avg)) ? 'Medie' : xFmt(x[cur] - x0) }), _jsxs("g", { transform: `translate(${cx},${total + AXIS / 2})`, children: [_jsx("circle", { r: 14, className: "sc-handle" }), _jsx("path", { d: "M-4,-5V5M0,-5V5M4,-5V5", stroke: "#fff", strokeWidth: 1.4 })] })] })) }));
}
export const CHART_COLORS = {
    pow: '#b16cff',
    hr: '#ff5a5f',
    spd: '#3b9cff',
    alt: '#8b93a1',
    grade: '#8b93a1',
    cad: '#2ec4b6',
};
