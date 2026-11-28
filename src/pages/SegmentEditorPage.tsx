import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useUser } from '../auth';
import { getActivity, loadStream } from '../lib/db';
import type { Activity } from '../lib/types';
import type { Stream } from '../lib/stream';
import { derive, rangeStats, type Derived } from '../lib/metrics';
import { DASH, dateAt, duration, km, kmh, n0, n1 } from '../lib/format';
import { buildSegment, createSegment, EFFORTS_VERSION, startScan } from '../lib/segments';
import { MAP_STYLES } from '../lib/mapStyles';
import { useMapStyle } from '../settings';
import { PALETTE } from '../lib/theme';

type Handle = 'a' | 'b';
const STEP = 20; // metri per ogni tocco dei tasti
const MIN_LEN = 100;

/** Indice del punto dello stream più vicino alla distanza d (m). */
function idxAtDist(dist: Float64Array, d: number): number {
  let lo = 0;
  let hi = dist.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dist[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(dist[lo - 1] - d) < Math.abs(dist[lo] - d)) return lo - 1;
  return lo;
}

/** Schermata per creare un segmento da un'uscita: mappa, altimetria, cursori di inizio e fine. */
export function SegmentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const user = useUser();
  const [act, setAct] = useState<Activity | null>(null);
  const [stream, setStream] = useState<Stream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const a = await getActivity(user.uid, id!);
        if (!alive) return;
        if (!a) return setError('Uscita non trovata');
        setAct(a);
        const s = await loadStream(user.uid, a);
        if (!alive) return;
        if (!s.lat || !s.lng || !s.dist) return setError('Questa uscita non ha la traccia GPS');
        setStream(s);
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user.uid, id]);

  if (error)
    return (
      <div className="empty-state">
        <p className="error">{error}</p>
        <Link to={`/uscita/${id}`}>Torna all'uscita</Link>
      </div>
    );
  if (!act || !stream) return <div className="spinner" />;
  return <SegmentEditor uid={user.uid} act={act} stream={stream} initA={params.get('a')} initB={params.get('b')} />;
}

export function SegmentEditor({ uid, act, stream, initA, initB }: { uid: string; act: Activity; stream: Stream; initA: string | null; initB: string | null }) {
  const navigate = useNavigate();
  const dist = stream.dist!;
  const total = dist[stream.n - 1];
  const derived = useMemo(() => derive(stream), [stream]);

  const [sel, setSel] = useState<{ a: number; b: number }>(() => {
    const qa = Number(initA);
    const qb = Number(initB);
    if (initA && initB && Number.isInteger(qa) && Number.isInteger(qb) && qa >= 0 && qb < stream.n && qa < qb)
      return { a: qa, b: qb };
    return { a: idxAtDist(dist, total * 0.4), b: idxAtDist(dist, total * 0.6) };
  });
  const [active, setActive] = useState<Handle>('a');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { a, b } = sel;

  /** Sposta un estremo all'indice i, senza scavalcare l'altro. */
  const setHandle = (h: Handle, i: number) => {
    setActive(h);
    setSel((s) => {
      if (h === 'a') return { ...s, a: Math.max(0, Math.min(i, s.b - 1)) };
      return { ...s, b: Math.min(stream.n - 1, Math.max(i, s.a + 1)) };
    });
  };
  /** Sposta un estremo di delta metri lungo la traccia. */
  const nudge = (h: Handle, delta: number) => {
    setActive(h);
    setSel((s) => {
      const cur = s[h];
      let i = idxAtDist(dist, dist[cur] + delta);
      if (i === cur) i = cur + Math.sign(delta);
      if (h === 'a') return { ...s, a: Math.max(0, Math.min(i, s.b - 1)) };
      return { ...s, b: Math.min(stream.n - 1, Math.max(i, s.a + 1)) };
    });
  };

  const st = useMemo(() => rangeStats(stream, derived, a, b), [stream, derived, a, b]);
  const length = dist[b] - dist[a];
  const maxGrade = useMemo(() => {
    const g = derived.grade;
    if (!g) return NaN;
    let m = -Infinity;
    for (let i = a; i <= b; i++) if (g[i] > m) m = g[i];
    return m;
  }, [derived, a, b]);
  const alt = derived.altS ?? stream.alt;
  const dAlt = alt ? alt[b] - alt[a] : NaN;
  const avgGrade = length > 0 ? (dAlt / length) * 100 : NaN;
  const tooShort = length < MIN_LEN;
  const suggested = avgGrade > 3 ? `Salita del ${dateAt(act.startTime, act.tzOffset).split(' alle')[0]}` : 'Nuovo segmento';

  async function save() {
    const n = (name.trim() || suggested).slice(0, 120);
    setSaving(true);
    setSaveError(null);
    try {
      const data = buildSegment(n, act, stream, a, b);
      const sid = await createSegment(uid, data);
      // La ricerca nelle altre uscite parte subito, in sottofondo.
      startScan(uid, { ...data, id: sid, v: EFFORTS_VERSION });
      navigate(`/segmento/${sid}`, { replace: true });
    } catch (e) {
      setSaveError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="seg-editor">
      <div className="seg-editor-head">
        <Link to={`/uscita/${act.id}`} className="back-link">
          ‹ {act.name}
        </Link>
        <h1>Crea segmento</h1>
      </div>

      <div className="seg-editor-grid">
        <aside className="seg-editor-stats">
          <div className="se-big">
            <span className="se-label">Distanza</span>
            <b className={tooShort ? 'warn' : ''}>
              {length >= 1000 ? `${km(length)} km` : `${n0(length)} m`}
            </b>
          </div>
          <dl className="se-list">
            <div>
              <dt>Dislivello</dt>
              <dd>{n0(st.elevGain)} m</dd>
            </div>
            <div>
              <dt>
                Pend<span className="se-long">enza</span> media
              </dt>
              <dd>{n1(avgGrade)}%</dd>
            </div>
            <div>
              <dt>
                Pend<span className="se-long">enza</span> max
              </dt>
              <dd>{Number.isFinite(maxGrade) ? `${n1(maxGrade)}%` : DASH}</dd>
            </div>
            <div>
              <dt>Inizio</dt>
              <dd>km {km(dist[a])}</dd>
            </div>
            <div>
              <dt>Fine</dt>
              <dd>km {km(dist[b])}</dd>
            </div>
            <div>
              <dt>Tempo</dt>
              <dd>{duration(st.elapsed)}</dd>
            </div>
            <div>
              <dt>Velocità media</dt>
              <dd>{kmh(st.avgSpeed)} km/h</dd>
            </div>
            {act.hasPower && (
              <div>
                <dt>Potenza media</dt>
                <dd>{n0(st.avgPower)} W</dd>
              </div>
            )}
          </dl>
        </aside>

        <div className="seg-editor-main">
          <EditorMap stream={stream} a={a} b={b} active={active} onPick={(i) => setHandle(active, i)} />
          <p className="muted se-hint">
            Trascina i cursori sul grafico, oppure scegli <b>Inizio</b> o <b>Fine</b> e tocca la traccia sulla mappa.
          </p>
          <ElevationEditor stream={stream} derived={derived} a={a} b={b} active={active} onMove={setHandle} />
          <div className="se-steps">
            <StepGroup label="Inizio" color="#2ecc71" on={active === 'a'} onSelect={() => setActive('a')} onStep={(d) => nudge('a', d)} />
            <StepGroup label="Fine" color="#e74c3c" on={active === 'b'} onSelect={() => setActive('b')} onStep={(d) => nudge('b', d)} />
          </div>
        </div>

        <div className="seg-editor-form">
          <label>
            Nome del segmento
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} maxLength={120} />
          </label>
          {tooShort && <p className="error">Il tratto è troppo corto: minimo {MIN_LEN} m.</p>}
          {saveError && <p className="error">{saveError}</p>}
          <button className="btn primary big" disabled={tooShort || saving} onClick={save}>
            {saving ? 'Salvataggio…' : 'Salva segmento'}
          </button>
          <Link to={`/uscita/${act.id}`} className="btn ghost">
            Annulla
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Tasti −/+ 20 m per un estremo; tenendoli premuti si ripetono. */
function StepGroup({
  label,
  color,
  on,
  onSelect,
  onStep,
}: {
  label: string;
  color: string;
  on: boolean;
  onSelect: () => void;
  onStep: (d: number) => void;
}) {
  return (
    <div className={'se-step' + (on ? ' on' : '')}>
      <RepeatButton onStep={() => onStep(-STEP)} label={`Sposta ${label.toLowerCase()} indietro di ${STEP} m`}>
        ‹ {STEP} m
      </RepeatButton>
      <button className="se-step-label" onClick={onSelect} aria-pressed={on}>
        <i style={{ background: color }} />
        {label}
      </button>
      <RepeatButton onStep={() => onStep(STEP)} label={`Sposta ${label.toLowerCase()} avanti di ${STEP} m`}>
        {STEP} m ›
      </RepeatButton>
    </div>
  );
}

function RepeatButton({ onStep, label, children }: { onStep: () => void; label: string; children: ReactNode }) {
  const timer = useRef<number | null>(null);
  const cb = useRef(onStep);
  cb.current = onStep;
  const stop = () => {
    if (timer.current != null) {
      clearTimeout(timer.current);
      clearInterval(timer.current);
      timer.current = null;
    }
  };
  useEffect(() => stop, []);
  return (
    <button
      className="btn se-step-btn"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        cb.current();
        stop();
        timer.current = window.setTimeout(() => {
          timer.current = window.setInterval(() => cb.current(), 90);
        }, 450);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // Da tastiera (Invio/Spazio) non arriva il pointerdown.
        if (e.detail === 0) cb.current();
      }}
    >
      {children}
    </button>
  );
}

/** Mappa con la traccia, il tratto scelto e i due estremi. */
function EditorMap({
  stream,
  a,
  b,
  active,
  onPick,
}: {
  stream: Stream;
  a: number;
  b: number;
  active: Handle;
  onPick: (i: number) => void;
}) {
  const style = useMapStyle();
  const elRef = useRef<HTMLDivElement>(null);
  const parts = useRef<{ map: L.Map; sel: L.Polyline; start: L.CircleMarker; end: L.CircleMarker } | null>(null);
  const pts = useMemo(() => {
    const out: L.LatLngTuple[] = [];
    for (let i = 0; i < stream.n; i++) out.push([stream.lat![i], stream.lng![i]]);
    return out;
  }, [stream]);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const near = useRef({ a, b, active });
  near.current = { a, b, active };

  useEffect(() => {
    const layers: Record<string, L.TileLayer> = {};
    let initial: L.TileLayer | null = null;
    for (const m of MAP_STYLES) {
      const l = L.tileLayer(m.leaflet, { maxZoom: m.maxZoom, attribution: m.attribution });
      layers[m.label] = l;
      if (m.id === style) initial = l;
    }
    const map = L.map(elRef.current!, { layers: [initial ?? layers[MAP_STYLES[0].label]] });
    L.control.layers(layers, undefined, { position: 'topright' }).addTo(map);
    L.polyline(pts, { color: '#0b0d12', weight: 6, opacity: 0.5 }).addTo(map);
    const line = L.polyline(pts, { color: PALETTE.track, weight: 3.5, opacity: 0.85 }).addTo(map);
    const sel = L.polyline([], { color: PALETTE.accent2, weight: 7, opacity: 1 }).addTo(map);
    const start = L.circleMarker(pts[0], { radius: 8, color: '#fff', weight: 2.5, fillColor: '#2ecc71', fillOpacity: 1 }).addTo(map);
    const end = L.circleMarker(pts[0], { radius: 8, color: '#fff', weight: 2.5, fillColor: '#e74c3c', fillOpacity: 1 }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [16, 16] });
    map.on('click', (e: L.LeafletMouseEvent) => {
      // Punto della traccia più vicino al tocco; se la traccia ripassa vicino, il più vicino all'estremo attivo.
      const p = map.latLngToLayerPoint(e.latlng);
      const d2 = new Float64Array(pts.length);
      let best = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const q = map.latLngToLayerPoint(pts[i]);
        d2[i] = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
        if (d2[i] < best) best = d2[i];
      }
      if (best > 40 * 40) return; // tocco troppo lontano dalla traccia
      const lim = (Math.sqrt(best) + 12) ** 2;
      const cur = near.current[near.current.active];
      let pick = -1;
      for (let i = 0; i < pts.length; i++)
        if (d2[i] <= lim && (pick < 0 || Math.abs(i - cur) < Math.abs(pick - cur))) pick = i;
      if (pick >= 0) pickRef.current(pick);
    });
    parts.current = { map, sel, start, end };
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(elRef.current!);
    return () => {
      ro.disconnect();
      map.remove();
      parts.current = null;
    };
  }, [pts, style]);

  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.sel.setLatLngs(pts.slice(a, b + 1));
    p.start.setLatLng(pts[a]);
    p.end.setLatLng(pts[b]);
    p.sel.bringToFront();
    p.start.bringToFront();
    p.end.bringToFront();
  }, [pts, a, b, style]);

  return (
    <div className="se-map-wrap">
      <div ref={elRef} className="map se-map" />
      <button
        className="btn small se-map-fit"
        onClick={() => {
          const p = parts.current;
          if (p) p.map.fitBounds(L.latLngBounds(pts.slice(a, b + 1)), { padding: [30, 30], maxZoom: 17 });
        }}
      >
        Centra sul tratto
      </button>
    </div>
  );
}

const CH = 190; // altezza del grafico
const PADT = 14;
const PADB = 26;

/** Altimetria con i due cursori trascinabili. */
function ElevationEditor({
  stream,
  derived,
  a,
  b,
  active,
  onMove,
}: {
  stream: Stream;
  derived: Derived;
  a: number;
  b: number;
  active: Handle;
  onMove: (h: Handle, i: number) => void;
}) {
  const dist = stream.dist!;
  const alt = derived.altS ?? stream.alt;
  const total = dist[stream.n - 1];
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [zoom, setZoom] = useState<{ from: number; to: number } | null>(null);
  const drag = useRef<Handle | null>(null);

  useEffect(() => {
    const el = boxRef.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Con lo zoom attivo, se un cursore esce dalla vista la vista si allarga.
  useEffect(() => {
    if (!zoom) return;
    if (dist[a] < zoom.from || dist[b] > zoom.to)
      setZoom({ from: Math.min(zoom.from, dist[a]), to: Math.max(zoom.to, dist[b]) });
  }, [a, b, zoom, dist]);

  const from = zoom?.from ?? 0;
  const to = zoom?.to ?? total;
  const span = Math.max(to - from, 1);
  const X = (d: number) => ((d - from) / span) * w;
  const D = (x: number) => from + (x / w) * span;

  const { path, area, yOf, lo, hi } = useMemo(() => {
    const i0 = Math.max(0, idxAtDist(dist, from) - 1);
    const i1 = Math.min(stream.n - 1, idxAtDist(dist, to) + 1);
    let lo = Infinity;
    let hi = -Infinity;
    if (alt)
      for (let i = i0; i <= i1; i++) {
        if (alt[i] < lo) lo = alt[i];
        if (alt[i] > hi) hi = alt[i];
      }
    if (!Number.isFinite(lo)) {
      lo = 0;
      hi = 1;
    }
    const pad = Math.max((hi - lo) * 0.08, 5);
    lo -= pad;
    hi += pad;
    const yOf = (v: number) => PADT + (1 - (v - lo) / (hi - lo)) * (CH - PADT - PADB);
    const stepI = Math.max(1, Math.floor((i1 - i0) / (w * 1.5)));
    let p = '';
    for (let i = i0; i <= i1; i += stepI) {
      const x = (((dist[i] - from) / span) * w).toFixed(1);
      const y = (alt ? yOf(alt[i]) : CH - PADB).toFixed(1);
      p += `${p ? 'L' : 'M'}${x},${y}`;
    }
    const xa = (((dist[i0] - from) / span) * w).toFixed(1);
    const xb = (((dist[i1] - from) / span) * w).toFixed(1);
    return { path: p, area: `${p}L${xb},${CH - PADB}L${xa},${CH - PADB}Z`, yOf, lo, hi };
  }, [dist, alt, from, to, span, w, stream.n]);

  const xa = X(dist[a]);
  const xb = X(dist[b]);

  const toIdx = (e: RPointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    const x = Math.max(0, Math.min(w, e.clientX - r.left));
    return idxAtDist(dist, D(x));
  };

  const down = (e: RPointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const da = Math.abs(x - xa);
    const db = Math.abs(x - xb);
    const h: Handle = Math.abs(da - db) < 4 ? active : da < db ? 'a' : 'b';
    drag.current = h;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    onMove(h, toIdx(e));
  };
  const move = (e: RPointerEvent) => {
    if (drag.current) onMove(drag.current, toIdx(e));
  };
  const up = () => {
    drag.current = null;
  };

  // Tacche dell'asse delle distanze.
  const ticks = useMemo(() => {
    const target = span / Math.max(2, w / 90);
    const steps = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    const st = steps.find((s) => s >= target) ?? 100000;
    const out: number[] = [];
    for (let d = Math.ceil(from / st) * st; d <= to; d += st) out.push(d);
    return { list: out, st };
  }, [from, to, span, w]);

  return (
    <div className="se-chart">
      <div className="se-chart-bar">
        <span className="muted">
          Altimetria{alt ? ` · ${n0(lo + (hi - lo) * 0.08)}–${n0(hi - (hi - lo) * 0.08)} m` : ''}
        </span>
        <button
          className="btn small"
          onClick={() => {
            if (zoom) return setZoom(null);
            const m = Math.max((dist[b] - dist[a]) * 0.4, 150);
            setZoom({ from: Math.max(0, dist[a] - m), to: Math.min(total, dist[b] + m) });
          }}
        >
          {zoom ? 'Vista intera' : 'Zoom sul tratto'}
        </button>
      </div>
      <div
        ref={boxRef}
        className="se-chart-box"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <svg width={w} height={CH} viewBox={`0 0 ${w} ${CH}`}>
          <path d={area} fill={PALETTE.alt} fillOpacity=".22" />
          <path d={path} fill="none" stroke={PALETTE.alt} strokeWidth="1.5" />
          <clipPath id="se-sel">
            <rect x={xa} y={0} width={Math.max(0, xb - xa)} height={CH} />
          </clipPath>
          <g clipPath="url(#se-sel)">
            <path d={area} fill={PALETTE.accent} fillOpacity=".45" />
            <path d={path} fill="none" stroke={PALETTE.accent} strokeWidth="2.5" />
          </g>
          {ticks.list.map((d) => (
            <text key={d} x={X(d)} y={CH - 8} className="se-tick" textAnchor="middle">
              {ticks.st >= 1000 ? `${d / 1000}` : (d / 1000).toFixed(1).replace('.', ',')}
            </text>
          ))}
          <text x={w - 2} y={CH - 8} className="se-tick" textAnchor="end">
            km
          </text>
          <Cursor x={xa} y={alt ? yOf(alt[a]) : CH - PADB} color="#2ecc71" label="Inizio" on={active === 'a'} w={w} />
          <Cursor x={xb} y={alt ? yOf(alt[b]) : CH - PADB} color="#e74c3c" label="Fine" on={active === 'b'} w={w} />
        </svg>
      </div>
    </div>
  );
}

function Cursor({ x, y, color, label, on, w }: { x: number; y: number; color: string; label: string; on: boolean; w: number }) {
  const lx = Math.max(24, Math.min(w - 24, x));
  return (
    <g pointerEvents="none">
      <line x1={x} x2={x} y1={PADT - 4} y2={CH - PADB} stroke={color} strokeWidth={on ? 2.5 : 1.5} />
      <circle cx={x} cy={y} r={on ? 7 : 5.5} fill={color} stroke="#fff" strokeWidth="2" />
      <rect x={lx - 22} y={0} width={44} height={14} rx={4} fill={color} />
      <text x={lx} y={10.5} textAnchor="middle" className="se-cur-label">
        {label}
      </text>
    </g>
  );
}
