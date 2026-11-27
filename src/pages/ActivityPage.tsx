import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUser } from '../auth';
import { deleteActivity, getActivity, loadStream, renameActivity } from '../lib/db';
import type { Activity } from '../lib/types';
import type { Stream } from '../lib/stream';
import { derive, rangeStats, tss, type RangeStats } from '../lib/metrics';
import { DASH, dateLong, duration, km, kmh, n0, n1, n2, sportLabel } from '../lib/format';
import { ActivityChart, type Range, type XMode } from '../components/ActivityChart';
import { ActivityMap, type MapHandle } from '../components/ActivityMap';
import { useSettings } from '../settings';
import { GRADE_LEGEND } from '../lib/colors';

export function ActivityPage() {
  const { id } = useParams<{ id: string }>();
  const user = useUser();
  const navigate = useNavigate();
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
        if (alive) setStream(s);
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
        <Link to="/">Torna alle uscite</Link>
      </div>
    );
  if (!act) return <div className="spinner" />;

  return (
    <div className="activity-page">
      <ActivityHeader
        act={act}
        onRename={async (name) => {
          await renameActivity(user.uid, act.id, name);
          setAct({ ...act, name });
        }}
        onDelete={async () => {
          await deleteActivity(user.uid, act);
          navigate('/', { replace: true });
        }}
      />
      <SummaryGrid act={act} />
      {stream ? <Analysis act={act} stream={stream} /> : <div className="spinner" />}
    </div>
  );
}

function ActivityHeader({
  act,
  onRename,
  onDelete,
}: {
  act: Activity;
  onRename: (n: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(act.name);
  return (
    <div className="activity-header">
      <div className="activity-header-main">
        {editing ? (
          <form
            className="rename"
            onSubmit={async (e) => {
              e.preventDefault();
              if (name.trim()) await onRename(name.trim());
              setEditing(false);
            }}
          >
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            <button className="btn primary">Salva</button>
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
              Annulla
            </button>
          </form>
        ) : (
          <h1 onClick={() => setEditing(true)} title="Tocca per rinominare">
            {act.name}
          </h1>
        )}
        <div className="muted">
          {dateLong(act.startTime)} · {sportLabel(act.sport)}
          {act.device ? ` · ${act.device}` : ''}
        </div>
      </div>
      <div className="activity-header-actions">
        <button className="btn ghost small" onClick={() => setEditing(true)}>
          Rinomina
        </button>
        <button
          className="btn ghost small danger"
          onClick={() => {
            if (confirm(`Eliminare "${act.name}"?`)) onDelete();
          }}
        >
          Elimina
        </button>
      </div>
    </div>
  );
}

function Stat({ v, u, l }: { v: string; u?: string; l: string }) {
  return (
    <div className="stat">
      <div className="stat-v">
        {v}
        {u && v !== DASH && <small> {u}</small>}
      </div>
      <div className="stat-l">{l}</div>
    </div>
  );
}

function SummaryGrid({ act }: { act: Activity }) {
  const { settings } = useSettings();
  const t = tss(act.np ?? NaN, act.movingTime, settings.ftp ?? 0);
  const wkg = settings.weightKg && act.np ? act.np / settings.weightKg : NaN;
  return (
    <div className="stat-grid">
      <Stat v={km(act.distance)} u="km" l="Distanza" />
      <Stat v={duration(act.movingTime)} l="Tempo in movimento" />
      <Stat v={n0(act.elevGain)} u="m" l="Dislivello" />
      <Stat v={kmh(act.avgSpeed)} u="km/h" l="Velocità media" />
      {act.hasPower && (
        <>
          <Stat v={n0(act.avgPower)} u="W" l="Potenza media" />
          <Stat v={n0(act.np)} u="W" l="Potenza normalizzata" />
          {settings.weightKg ? <Stat v={n2(wkg)} u="W/kg" l="NP per kg" /> : null}
          {settings.ftp ? (
            <>
              <Stat v={n2(t.if)} l="Intensità (IF)" />
              <Stat v={n0(t.tss)} l="Carico (TSS)" />
            </>
          ) : null}
          <Stat v={n0(act.kj)} u="kJ" l="Lavoro" />
        </>
      )}
      {act.hasHr && <Stat v={n0(act.avgHr)} u="bpm" l="Cardio medio" />}
      {act.hasHr && <Stat v={n0(act.maxHr)} u="bpm" l="Cardio max" />}
      {act.avgCad != null && <Stat v={n0(act.avgCad)} u="rpm" l="Cadenza media" />}
      <Stat v={duration(act.elapsedTime)} l="Tempo totale" />
      {act.avgTemp != null && <Stat v={n0(act.avgTemp)} u="°C" l="Temperatura" />}
    </div>
  );
}

const SMOOTHING = [
  { v: 1, l: '1s' },
  { v: 3, l: '3s' },
  { v: 10, l: '10s' },
  { v: 30, l: '30s' },
];

function Analysis({ act, stream }: { act: Activity; stream: Stream }) {
  const derived = useMemo(() => derive(stream), [stream]);
  const mapRef = useRef<MapHandle>(null);
  const [xMode, setXMode] = useState<XMode>(stream.dist ? 'dist' : 'time');
  const [smoothing, setSmoothing] = useState(3);
  const [selection, setSelection] = useState<Range | null>(null);
  const [zoom, setZoom] = useState<Range | null>(null);
  const [touchSelect, setTouchSelect] = useState(false);
  const coarse = useMemo(() => matchMedia('(pointer: coarse)').matches, []);

  const stats = useMemo(
    () => (selection ? rangeStats(stream, derived, selection.a, selection.b) : rangeStats(stream, derived)),
    [stream, derived, selection],
  );

  return (
    <div className="analysis">
      <div className="analysis-map">
        <ActivityMap ref={mapRef} stream={stream} selection={selection} />
      </div>
      <div className="analysis-chart">
        <AveragesBar stats={stats} selection={!!selection} act={act} />
        <div className="chart-controls">
          {stream.dist && (
            <div className="seg">
              <button className={xMode === 'dist' ? 'on' : ''} onClick={() => setXMode('dist')}>
                Distanza
              </button>
              <button className={xMode === 'time' ? 'on' : ''} onClick={() => setXMode('time')}>
                Tempo
              </button>
            </div>
          )}
          <div className="seg" title="Smussatura delle tracce">
            {SMOOTHING.map((s) => (
              <button key={s.v} className={smoothing === s.v ? 'on' : ''} onClick={() => setSmoothing(s.v)}>
                {s.l}
              </button>
            ))}
          </div>
          {coarse && (
            <button className={'btn small' + (touchSelect ? ' primary' : '')} onClick={() => setTouchSelect(!touchSelect)}>
              {touchSelect ? 'Selezione attiva' : 'Seleziona tratto'}
            </button>
          )}
          {selection && (
            <>
              <button className="btn small" onClick={() => setZoom(selection)}>
                Zoom sul tratto
              </button>
              <button className="btn small ghost" onClick={() => setSelection(null)}>
                Annulla selezione
              </button>
            </>
          )}
          {zoom && (
            <button className="btn small ghost" onClick={() => setZoom(null)}>
              Vista intera
            </button>
          )}
        </div>
        <ActivityChart
          stream={stream}
          derived={derived}
          xMode={xMode}
          smoothing={smoothing}
          selection={selection}
          zoom={zoom}
          touchSelect={touchSelect}
          onHover={(i) => mapRef.current?.setHover(i)}
          onSelect={setSelection}
        />
        {derived.grade && (
          <div className="grade-legend">
            <span className="muted">Pendenza</span>
            {GRADE_LEGEND.map((g) => (
              <span key={g.label}>
                <i style={{ background: g.color }} />
                {g.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AveragesBar({ stats, selection, act }: { stats: RangeStats; selection: boolean; act: Activity }) {
  const { settings } = useSettings();
  const w = settings.weightKg;
  const items: [string, string, string][] = [];
  items.push([duration(selection ? stats.elapsed : stats.moving), '', selection ? 'Tempo' : 'In movimento']);
  if (stats.distance) items.push([km(stats.distance), 'km', 'Distanza']);
  items.push([kmh(stats.avgSpeed), 'km/h', 'Velocità']);
  if (act.hasPower) {
    items.push([n0(stats.avgPower), 'W', 'Potenza']);
    items.push([n0(stats.np), 'W', 'NP']);
    if (w) items.push([n2(stats.avgPower / w), 'W/kg', 'W/kg']);
  }
  if (act.hasHr) items.push([n0(stats.avgHr), 'bpm', 'Cardio']);
  if (Number.isFinite(stats.avgCad)) items.push([n0(stats.avgCad), 'rpm', 'Cadenza']);
  if (stats.elevGain || selection) items.push([n0(stats.elevGain), 'm', 'Salita']);
  if (selection && stats.distance) items.push([n1(stats.avgGrade), '%', 'Pendenza']);
  if (selection && stats.vam > 0) items.push([n0(stats.vam), 'm/h', 'VAM']);
  return (
    <div className={'averages' + (selection ? ' is-selection' : '')}>
      <div className="averages-title">{selection ? 'Tratto selezionato' : 'Medie uscita'}</div>
      <div className="averages-items">
        {items.map(([v, u, l]) => (
          <div key={l} className="avg">
            <b>{v}</b>
            {u && v !== DASH && <small> {u}</small>}
            <span>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
