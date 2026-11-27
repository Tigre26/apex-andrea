import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUser } from '../auth';
import {
  deleteSegment,
  getSegment,
  listEfforts,
  listSegments,
  renameSegment,
  scanSegment,
  type Effort,
  type ScanProgress,
  type Segment,
} from '../lib/segments';
import { duration, km, kmh, n0, n1 } from '../lib/format';
import { StaticMap } from '../components/StaticMap';
import { CHART_COLORS, ScrubChart, type ChartSeries } from '../components/ScrubChart';
import { getActivity, loadStream } from '../lib/db';
import { derive, smoothTime, type Derived } from '../lib/metrics';
import type { Stream } from '../lib/stream';

/** Elenco dei segmenti. */
export function SegmentsPage() {
  const user = useUser();
  const [segs, setSegs] = useState<Segment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listSegments(user.uid)
      .then(setSegs)
      .catch((e: Error) => setError(e.message));
  }, [user.uid]);

  if (error) return <p className="error">{error}</p>;
  if (!segs) return <div className="spinner" />;
  if (segs.length === 0)
    return (
      <div className="empty-state">
        <h2>Nessun segmento</h2>
        <p className="muted">
          Apri un'uscita, seleziona un tratto sul grafico (trascinando, o con "Seleziona tratto" sul telefono) e premi
          <b> Crea segmento</b>. Apex lo cercherà in tutte le tue uscite.
        </p>
        <Link className="btn primary" to="/">
          Vai alle uscite
        </Link>
      </div>
    );

  return (
    <div className="feed">
      <h1>Segmenti</h1>
      <ul className="feed-list">
        {segs.map((s) => (
          <li key={s.id}>
            <Link to={`/segmento/${s.id}`} className="feed-card">
              <h2 className="feed-title">{s.name}</h2>
              <div className="feed-stats">
                <div>
                  <span>Distanza</span>
                  <b>{km(s.distance)} km</b>
                </div>
                <div>
                  <span>Pendenza</span>
                  <b>{n1(s.avgGrade)}%</b>
                </div>
                <div>
                  <span>Record</span>
                  <b>{s.bestTime ? duration(s.bestTime) : '–'}</b>
                </div>
                <div>
                  <span>Passaggi</span>
                  <b>{s.effortCount ?? 0}</b>
                </div>
              </div>
              <StaticMap preview={s.points} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dettaglio di un segmento con la classifica dei passaggi. */
export function SegmentPage() {
  const { id } = useParams<{ id: string }>();
  const user = useUser();
  const navigate = useNavigate();
  const [seg, setSeg] = useState<Segment | null>(null);
  const [efforts, setEfforts] = useState<Effort[] | null>(null);
  const [scan, setScan] = useState<ScanProgress | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function reload() {
    const s = await getSegment(user.uid, id!);
    if (!s) {
      setError('Segmento non trovato');
      return null;
    }
    setSeg(s);
    setEfforts(await listEfforts(user.uid, s.id));
    return s;
  }

  async function runScan(s: Segment, full = false) {
    setScanning(true);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      await scanSegment(user.uid, s, setScan, { full, signal: ac.signal });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScanning(false);
    }
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = await reload();
        // controlla subito le uscite importate dopo l'ultimo controllo
        if (alive && s) await runScan(s);
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid, id]);

  if (error)
    return (
      <div className="empty-state">
        <p className="error">{error}</p>
        <Link to="/segmenti">Torna ai segmenti</Link>
      </div>
    );
  if (!seg) return <div className="spinner" />;

  const best = efforts?.[0];
  const picked = efforts?.find((e) => e.id === pickedId) ?? best;
  const pickedRank = picked && efforts ? efforts.indexOf(picked) + 1 : 0;
  return (
    <div className="feed segment-page">
      <div className="activity-header">
        <div className="activity-header-main">
          <h1>{seg.name}</h1>
          <div className="activity-tags">
            <span>
              Creato da <Link to={`/uscita/${seg.fromActivity}`}>un'uscita</Link>
            </span>
          </div>
        </div>
        <div className="activity-header-actions">
          <button
            className="btn ghost small"
            onClick={async () => {
              const n = prompt('Nuovo nome', seg.name)?.trim();
              if (n) {
                await renameSegment(user.uid, seg.id, n);
                setSeg({ ...seg, name: n });
              }
            }}
          >
            Rinomina
          </button>
          <button
            className="btn ghost small danger"
            onClick={async () => {
              if (!confirm(`Eliminare il segmento "${seg.name}"? Le uscite restano.`)) return;
              abortRef.current?.abort();
              await deleteSegment(user.uid, seg.id);
              navigate('/segmenti', { replace: true });
            }}
          >
            Elimina
          </button>
        </div>
      </div>

      <div className="card segment-map">
        <StaticMap preview={seg.points} />
      </div>

      <div className="stat-grid">
        <Stat l="Distanza" v={`${km(seg.distance)} km`} />
        <Stat l="Pendenza media" v={`${n1(seg.avgGrade)}%`} />
        <Stat l="Dislivello" v={`${n0(seg.elevGain)} m`} />
        <Stat l="Record" v={best ? duration(best.elapsed) : '–'} />
        <Stat l="Passaggi" v={String(efforts?.length ?? 0)} />
        {best?.avgPower ? <Stat l="Potenza nel record" v={`${best.avgPower} W`} /> : null}
      </div>

      {scanning && scan && (
        <div className="card">
          <p>
            Cerco il segmento nelle tue uscite… {scan.done} di {scan.total}
            {scan.found ? ` · ${scan.found} passaggi trovati` : ''}
          </p>
          <div className="progress">
            <div style={{ width: `${scan.total ? Math.round((scan.done / scan.total) * 100) : 100}%` }} />
          </div>
        </div>
      )}

      {picked && <EffortAnalysis seg={seg} effort={picked} rank={pickedRank} />}

      <section className="act-section">
        <div className="act-section-head">
          <h2>I miei passaggi</h2>
          {!scanning && (
            <button className="btn ghost small" onClick={() => runScan(seg, true)}>
              Ricontrolla tutte le uscite
            </button>
          )}
        </div>
        {!efforts || efforts.length === 0 ? (
          <p className="muted">{scanning ? 'Ricerca in corso…' : 'Nessun passaggio trovato.'}</p>
        ) : (
          <ol className="leaderboard">
            {efforts.map((e, i) => (
              <li key={e.id} className={e.id === picked?.id ? 'on' : ''}>
                <button className="lb-row" onClick={() => setPickedId(e.id)} title="Mostra nel grafico">
                  <span className={'rank' + (i === 0 ? ' pr' : i < 3 ? ' top' : '')}>{i === 0 ? 'PR' : `${i + 1}°`}</span>
                  <span className="lb-date">{shortDate(e.startTime, e.tzOffset)}</span>
                  <span className="lb-num">{kmh(e.avgSpeed)} km/h</span>
                  <span className="lb-num">{e.avgHr != null ? `${e.avgHr} bpm` : e.avgPower != null ? `${e.avgPower} W` : ''}</span>
                  <b className="lb-time">{duration(e.elapsed)}</b>
                </button>
                <Link className="act-seg-link" to={`/uscita/${e.activityId}`} aria-label={`Apri l'uscita ${e.activityName}`}>
                  ›
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const shortDate = (sec: number, tz?: number) => {
  const d = new Date((sec + (tz ?? -new Date(sec * 1000).getTimezoneOffset() * 60)) * 1000);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
};

/** Grafico di un passaggio (come "Analizza prestazione" di Strava) con medie e massime. */
function EffortAnalysis({ seg, effort, rank }: { seg: Segment; effort: Effort; rank: number }) {
  const user = useUser();
  const [data, setData] = useState<{ s: Stream; d: Derived } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setErr(null);
    (async () => {
      try {
        const act = await getActivity(user.uid, effort.activityId);
        if (!act) throw new Error("L'uscita di questo passaggio non esiste più");
        const s = streamCache.get(act.id) ?? (await loadStream(user.uid, act));
        streamCache.set(act.id, s);
        if (alive) setData({ s, d: derive(s) });
      } catch (e) {
        if (alive) setErr((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user.uid, effort.activityId]);

  const series = useMemo(() => {
    if (!data) return [];
    const { s, d } = data;
    const out: ChartSeries[] = [];
    if (s.hr) out.push({ key: 'hr', label: 'FC', unit: 'bpm', color: CHART_COLORS.hr, values: smoothTime(s.t, s.hr, 3), fmt: n0, avg: effort.avgHr });
    if (s.spd)
      out.push({
        key: 'spd',
        label: 'Velocità',
        unit: 'km/h',
        color: CHART_COLORS.spd,
        values: smoothTime(s.t, s.spd.map((v) => v * 3.6), 3),
        fmt: n1,
        avg: effort.avgSpeed * 3.6,
      });
    if (s.pow) out.push({ key: 'pow', label: 'Potenza', unit: 'W', color: CHART_COLORS.pow, values: smoothTime(s.t, s.pow, 3), fmt: n0, avg: effort.avgPower, zero: true });
    if (d.grade) out.push({ key: 'grade', label: 'Pendenza', unit: '%', color: CHART_COLORS.grade, values: d.grade, fmt: n1, fill: true });
    return out;
  }, [data, effort]);

  return (
    <section className="act-section">
      <div className="act-section-head">
        <h2>Analizza prestazione</h2>
        <span className="muted">
          {rank === 1 ? 'Record' : `${rank}° passaggio`} · {shortDate(effort.startTime, effort.tzOffset)}
        </span>
      </div>
      {err ? (
        <p className="error">{err}</p>
      ) : !data ? (
        <div className="spinner" />
      ) : (
        <>
          {data.s.dist && (
            <ScrubChart x={data.s.dist} xFmt={(v) => `${km(v)} km`} from={effort.a} to={effort.b} series={series} panelHeight={100} />
          )}
          <div className="stat-grid">
            <Stat l="Tempo" v={duration(effort.elapsed)} />
            <Stat l="Velocità media" v={`${kmh(effort.avgSpeed)} km/h`} />
            {effort.maxSpeed != null && <Stat l="Velocità max" v={`${kmh(effort.maxSpeed)} km/h`} />}
            {effort.avgHr != null && <Stat l="FC media" v={`${effort.avgHr} bpm`} />}
            {effort.maxHr != null && <Stat l="FC max" v={`${effort.maxHr} bpm`} />}
            {effort.avgPower != null && <Stat l="Potenza media" v={`${effort.avgPower} W`} />}
            {effort.maxPower != null && <Stat l="Potenza max" v={`${effort.maxPower} W`} />}
            {effort.vam != null && seg.avgGrade >= 2 && <Stat l="VAM" v={`${effort.vam} m/h`} />}
          </div>
          <p className="muted section-hint">
            Da <Link to={`/uscita/${effort.activityId}`}>{effort.activityName}</Link>
          </p>
        </>
      )}
    </section>
  );
}

const streamCache = new Map<string, Stream>();

function Stat({ l, v }: { l: string; v: string }) {
  return (
    <div className="stat">
      <div className="stat-l">{l}</div>
      <div className="stat-v">{v}</div>
    </div>
  );
}
