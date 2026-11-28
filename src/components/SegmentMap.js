import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_STYLES } from '../lib/mapStyles';
import { useMapStyle } from '../settings';
/**
 * Mappa del segmento. Nella pagina è piccola e ferma (non blocca lo scorrimento);
 * toccandola o con "Ingrandisci" diventa a tutto schermo, da muovere e zoomare.
 */
export function SegmentMap({ points }) {
    const style = useMapStyle();
    const elRef = useRef(null);
    const mapRef = useRef(null);
    const boundsRef = useRef(null);
    const [big, setBig] = useState(false);
    const zoom = useRef(L.control.zoom({ position: 'bottomright' }));
    useEffect(() => {
        const pts = [];
        for (let i = 0; i + 1 < points.length; i += 2)
            pts.push([points[i], points[i + 1]]);
        if (pts.length < 2)
            return;
        const layers = {};
        let initial = null;
        for (const m of MAP_STYLES) {
            const l = L.tileLayer(m.leaflet, { maxZoom: m.maxZoom, attribution: m.attribution });
            layers[m.label] = l;
            if (m.id === style)
                initial = l;
        }
        const map = L.map(elRef.current, { layers: [initial ?? layers[MAP_STYLES[0].label]], zoomControl: false });
        L.control.layers(layers, undefined, { position: 'topright' }).addTo(map);
        L.polyline(pts, { color: '#0b0d12', weight: 7, opacity: 0.5 }).addTo(map);
        const line = L.polyline(pts, { color: '#ff6a2b', weight: 4.5, opacity: 1 }).addTo(map);
        L.circleMarker(pts[0], { radius: 7, color: '#fff', weight: 2.5, fillColor: '#2ecc71', fillOpacity: 1 }).addTo(map);
        L.circleMarker(pts[pts.length - 1], { radius: 7, color: '#fff', weight: 2.5, fillColor: '#e74c3c', fillOpacity: 1 }).addTo(map);
        boundsRef.current = line.getBounds();
        map.fitBounds(boundsRef.current, { padding: [24, 24] });
        mapRef.current = map;
        const ro = new ResizeObserver(() => map.invalidateSize());
        ro.observe(elRef.current);
        return () => {
            ro.disconnect();
            map.remove();
            mapRef.current = null;
        };
    }, [points, style]);
    // piccola: ferma; grande: si muove e si zooma
    useEffect(() => {
        const map = mapRef.current;
        if (!map)
            return;
        const h = [map.dragging, map.touchZoom, map.doubleClickZoom, map.scrollWheelZoom, map.boxZoom, map.keyboard];
        h.forEach((x) => (big ? x.enable() : x.disable()));
        if (big)
            map.addControl(zoom.current);
        else
            map.removeControl(zoom.current);
        // dopo il cambio di dimensione, rimetto il segmento al centro
        const t = setTimeout(() => {
            map.invalidateSize();
            if (boundsRef.current)
                map.fitBounds(boundsRef.current, { padding: [24, 24] });
        }, 60);
        document.body.classList.toggle('no-scroll', big);
        const onKey = (e) => e.key === 'Escape' && setBig(false);
        if (big)
            window.addEventListener('keydown', onKey);
        return () => {
            clearTimeout(t);
            window.removeEventListener('keydown', onKey);
            document.body.classList.remove('no-scroll');
        };
    }, [big, points, style]);
    return (_jsxs("div", { className: 'seg-map' + (big ? ' big' : ''), children: [_jsx("div", { ref: elRef, className: "seg-map-el", onClick: () => !big && setBig(true) }), big ? (_jsx("button", { className: "btn small seg-map-btn", onClick: () => setBig(false), children: "\u2715 Chiudi" })) : (_jsx("button", { className: "btn small seg-map-btn", onClick: () => setBig(true), children: "\u2922 Ingrandisci" }))] }));
}
