import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Stream } from '../lib/stream';
import type { Range } from './ActivityChart';

export interface MapHandle {
  setHover(idx: number | null): void;
}

interface Props {
  stream: Stream;
  selection: Range | null;
}

const BASE_LAYERS = () => ({
  Mappa: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }),
  Topografica: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    maxZoom: 17,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
  }),
  Satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri',
  }),
});

export const ActivityMap = forwardRef<MapHandle, Props>(function ActivityMap({ stream, selection }, ref) {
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
    const map = L.map(elRef.current!, { zoomControl: true, attributionControl: true, layers: [layers.Mappa] });
    L.control.layers(layers, undefined, { position: 'topright' }).addTo(map);
    L.polyline(pts, { color: '#0b0d12', weight: 6, opacity: 0.55 }).addTo(map);
    const line = L.polyline(pts, { color: '#ff6a2b', weight: 3.5, opacity: 0.95 }).addTo(map);
    L.circleMarker(pts[0], { radius: 6, color: '#fff', weight: 2, fillColor: '#2ecc71', fillOpacity: 1 }).addTo(map);
    L.circleMarker(pts[pts.length - 1], { radius: 6, color: '#fff', weight: 2, fillColor: '#e74c3c', fillOpacity: 1 }).addTo(map);
    selRef.current = L.polyline([], { color: '#ffd400', weight: 6, opacity: 1 }).addTo(map);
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
  }, [stream]);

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
