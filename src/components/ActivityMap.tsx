import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Stream } from '../lib/stream';
import type { Range } from './ActivityChart';
import { MAP_STYLES, type MapStyle } from '../lib/mapStyles';
import { useMapStyle } from '../settings';
import { PALETTE } from '../lib/theme';

export interface MapHandle {
  setHover(idx: number | null): void;
}

interface Props {
  stream: Stream;
  selection: Range | null;
}

/** I livelli di base, in ordine: il predefinito (dalle impostazioni) è quello acceso all'apertura. */
const BASE_LAYERS = () => {
  const out: Record<string, L.TileLayer> = {};
  const byId: Partial<Record<MapStyle, L.TileLayer>> = {};
  for (const m of MAP_STYLES) {
    const layer = L.tileLayer(m.leaflet, { maxZoom: m.maxZoom, attribution: m.attribution });
    out[m.label] = layer;
    byId[m.id] = layer;
  }
  return { out, byId };
};

export const ActivityMap = forwardRef<MapHandle, Props>(function ActivityMap({ stream, selection }, ref) {
  const style = useMapStyle();
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const selRef = useRef<L.Polyline | null>(null);
  const latlngs = useRef<L.LatLngTuple[]>([]);

  useEffect(() => {
    const { lat, lng } = stream;
    if (!lat || !lng) return;
    const pts: L.LatLngTuple[] = [];
    for (let i = 0; i < stream.n; i++) pts.push([lat[i], lng[i]]);
    latlngs.current = pts;

    const layers = BASE_LAYERS();
    const initial = layers.byId[style] ?? layers.out[MAP_STYLES[0].label];
    const map = L.map(elRef.current!, { zoomControl: false, attributionControl: true, layers: [initial] });
    // in alto a sinistra c'è il tasto Indietro
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.layers(layers.out, undefined, { position: 'topright' }).addTo(map);
    L.polyline(pts, { color: '#0b0d12', weight: 6, opacity: 0.55 }).addTo(map);
    const line = L.polyline(pts, { color: PALETTE.track, weight: 3.5, opacity: 0.95 }).addTo(map);
    L.circleMarker(pts[0], { radius: 6, color: '#fff', weight: 2, fillColor: '#2ecc71', fillOpacity: 1 }).addTo(map);
    L.circleMarker(pts[pts.length - 1], { radius: 6, color: '#fff', weight: 2, fillColor: '#e74c3c', fillOpacity: 1 }).addTo(map);
    selRef.current = L.polyline([], { color: PALETTE.accent2, weight: 6, opacity: 1 }).addTo(map);
    markerRef.current = L.circleMarker(pts[0], {
      radius: 7,
      color: '#fff',
      weight: 2.5,
      fillColor: '#111',
      fillOpacity: 1,
      interactive: false,
    });
    map.fitBounds(line.getBounds(), { padding: [16, 16] });
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current!);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [stream, style]);

  useEffect(() => {
    const map = mapRef.current;
    const sel = selRef.current;
    if (!map || !sel) return;
    if (!selection) {
      sel.setLatLngs([]);
      return;
    }
    const pts = latlngs.current.slice(selection.a, selection.b + 1);
    sel.setLatLngs(pts);
    sel.bringToFront();
  }, [selection]);

  useImperativeHandle(ref, () => ({
    setHover(idx) {
      const map = mapRef.current;
      const m = markerRef.current;
      if (!map || !m) return;
      if (idx == null || !latlngs.current[idx]) {
        m.remove();
        return;
      }
      m.setLatLng(latlngs.current[idx]);
      if (!map.hasLayer(m)) m.addTo(map);
    },
  }));

  if (!stream.lat) return <div className="map map-empty">Nessun dato GPS</div>;
  return <div ref={elRef} className="map" />;
});
