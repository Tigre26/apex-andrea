import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
/** Foto del profilo Google, o l'iniziale se manca. */
export function Avatar({ user, size = 48 }) {
    const [broken, setBroken] = useState(false);
    const initial = (user.displayName ?? user.email ?? '?').trim()[0]?.toUpperCase();
    const style = { width: size, height: size, fontSize: size * 0.42 };
    if (user.photoURL && !broken)
        return (_jsx("img", { className: "avatar", src: user.photoURL, alt: "", style: style, referrerPolicy: "no-referrer", onError: () => setBroken(true) }));
    return (_jsx("div", { className: "avatar avatar-initial", style: style, children: initial }));
}
/** Icona del tipo di attività (bici per tutto ciò che è ciclismo). */
export function SportIcon({ sport }) {
    if (sport === 'running' || sport === 'walking' || sport === 'hiking')
        return (_jsxs("svg", { className: "sport-icon", viewBox: "0 0 24 24", "aria-hidden": "true", children: [_jsx("circle", { cx: "14", cy: "4", r: "2", fill: "currentColor" }), _jsx("path", { d: "M8 21l3-6 3 2v5M6 12l3-4 4 1 3 3 3 1M11 15l-1-5", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" })] }));
    return (_jsxs("svg", { className: "sport-icon", viewBox: "0 0 24 24", "aria-hidden": "true", children: [_jsx("circle", { cx: "5.5", cy: "16.5", r: "3.5", fill: "none", stroke: "currentColor", strokeWidth: "1.8" }), _jsx("circle", { cx: "18.5", cy: "16.5", r: "3.5", fill: "none", stroke: "currentColor", strokeWidth: "1.8" }), _jsx("path", { d: "M5.5 16.5L9 9h7l2.5 7.5M9 9l3.5 7.5L16 9M8 6h3M15 6.5l1 2.5", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" })] }));
}
