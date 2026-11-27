import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../auth';
import { allActivities } from '../lib/db';
import type { Activity } from '../lib/types';
import { useSettings } from '../settings';
import { n0, n2 } from '../lib/format';

/** Durate del grafico (s), in senso orario partendo dall'alto. */
const AXES: { d: number; l: string }[] = [
  { d: 15, l: '15s' },
  { d: 30, l: '30s' },
  { d: 60, l: '1m' },
  { d: 120, l: '2m' },
  { d: 180, l: '3m' },
  { d: 300, l: '5m' },
  { d: 600, l: '10m' },
  { d: 900, l: '15m' },
  { d: 1200, l: '20m' },
  { d: 1800, l: '30m' },
  { d: 2700, l: '45m' },
  { d: 3600, l: '60m' },
];

/** Gruppi di durate sull'anello esterno (indici di AXES inclusi). */
const GROUPS = [
  { from: 0, to: 2, label: 'Sprint', color: '#2f7cf6' },
  { from: 3, to: 6, label: 'Fuori soglia', color: '#43a83a' },
  { from: 7, to: 11, label: 'Resistenza', color: '#f07a35' },
];

/**
 * Profilo di riferimento: potenza tipica a ogni durata in rapporto all'FTP.
 * Ogni asse è scalato su questo profilo, così la forma mostra i punti forti (sprint o fondo),
 * non solo che i watt calano con la durata.
 */
const REF: Record<number, number> = {
  15: 2.6, 30: 1.95, 60: 1.6, 120: 1.35, 180: 1.25, 300: 1.15, 600: 1.07, 900: 1.04, 1200: 1.03, 1800: 1.0, 2700: 0.97, 3600: 0.95,
};

type PeriodKey = 'all' | 'weeks' | 'year';
const PERIODS: { k: PeriodKey; l: string; color: string }[] = [
  { k: 'all', l: 'Sempre', color: '#9b5cff' },
  { k: 'weeks', l: '8 settimane', color: '#22d3ee' },
  { k: 'year', l: "Quest'anno", color: '#ffd400' },
];

interface Best {
  w: number;
  act: Activity;
}
type Bests = Partial<Record<number, Best>>;

function bestsOf(acts: Activity[]): Bests {
  const out: Bests = {};
  for (const a of acts) {
    const pc = a.powerCurve;
    if (!pc) continue;
    for (const { d } of AXES) {
      const w = pc[String(d)];
      if (w > 0 && (!out[d] || w > out[d]!.w)) out[d] = { w, act: a };
    }
  }
  return out;
}

export function AnalysisPage() {
  const user = useUser();
  const [acts, setActs] = useState<Activity[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    allActivities(user.uid)
      .then((l) => setActs(l.filter((a) => a.hasPower && a.powerCurve)))
      .catch((e: Error) => setError(e.message));
  }, [user.uid]);

  if (error) return <p className="error">{error}</p>;
  if (!acts) return <div className="spinner" />;
  return <AnalysisView acts={acts} />;
}

/** Il contenuto della pagina, date le uscite con la potenza. */
export function AnalysisView({ acts }: { acts: Activity[] }) {
  const { settings } = useSettings();
  const [shown, setShown] = useState<Record<PeriodKey, boolean>>({ all: true, weeks: true, year: true });

  const data = useMemo(() => {
    const now = Date.now() / 1000;
    const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime() / 1000;
    const pick = (from: number) => acts.filter((a) => a.startTime >= from);
    const sets: Record<PeriodKey, Activity[]> = { all: acts, year: pick(yearStart), weeks: pick(now - 56 * 86400) };
    const bests = {
      all: bestsOf(sets.all),
      year: bestsOf(sets.year),
      weeks: bestsOf(sets.weeks),
    } as Record<PeriodKey, Bests>;
    const counts = { all: sets.all.length, year: sets.year.length, weeks: sets.weeks.length } as Record<PeriodKey, number>;
    return { bests, counts };
  }, [acts]);

  if (acts.length === 0)
    return (
      <div className="empty-state">
        <h2>Nessuna uscita con la potenza</h2>
        <p className="muted">L'analisi della potenza usa le uscite registrate con un misuratore di potenza.</p>
        <Link className="btn primary" to="/importa">
          Importa uscite
        </Link>
      </div>
    );

  // FTP: quello delle impostazioni, altrimenti stimato dal miglior 20 minuti.
  const best20 = data.bests.all[1200]?.w;
  const ftp = settings.ftp || (best20 ? best20 * 0.95 : data.bests.all[600]?.w ?? 250);
  const weight = settings.weightKg;

  return (
    <div className="analysis-page">
      <h1>Analisi</h1>
      <section className="act-section">
        <div className="act-section-head">
          <h2>Profilo di potenza</h2>
        </div>
        <div className="pw-legend" role="group" aria-label="Periodi da mostrare">
          {PERIODS.map((p) => (
            <button
              key={p.k}
              className={'pw-chip' + (shown[p.k] ? ' on' : '')}
              aria-pressed={shown[p.k]}
              onClick={() => setShown({ ...shown, [p.k]: !shown[p.k] })}
              style={{ ['--c' as string]: p.color }}
            >
              <i />
              {p.l}
              <small>{data.counts[p.k]}</small>
            </button>
          ))}
        </div>
        <PowerRadar bests={data.bests} shown={shown} ftp={ftp} />
        <p className="muted section-hint">
          Ogni raggio è una durata. Più la forma è larga su un lato, più sei forte lì: in alto a destra gli sprint, in basso a destra gli
          sforzi da 2-10 minuti, a sinistra il fondo. Ogni asse è confrontato con un profilo tipico rispetto alla tua FTP (
          {n0(ftp)} W{settings.ftp ? '' : ', stimata dal miglior 20 minuti'}).
        </p>
      </section>

      <section className="act-section">
        <div className="act-section-head">
          <h2>Migliori potenze</h2>
        </div>
        <table className="pw-table">
          <thead>
            <tr>
              <th>Durata</th>
              {PERIODS.map((p) => (
                <th key={p.k} style={{ color: p.color }}>
                  {p.l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AXES.map(({ d, l }) => (
              <tr key={d}>
                <td className="pw-dur">{l}</td>
                {PERIODS.map((p) => {
                  const b = data.bests[p.k][d];
                  return (
                    <td key={p.k}>
                      {b ? (
                        <Link to={`/uscita/${b.act.id}`} title={b.act.name}>
                          <span><b>{b.w}</b> W</span>{weight ? <small>{n2(b.w / weight)} W/kg</small> : null}
                        </Link>
                      ) : (
                        <span className="muted">–</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted section-hint">Tocca un valore per aprire l'uscita in cui l'hai fatto.</p>
      </section>
    </div>
  );
}

const S = 400; // lato del disegno
const C = S / 2;
const R = 118; // raggio dell'area dei valori
const RING_IN = 128;
const RING_OUT = 150;
const LABEL = 172;

const ang = (k: number) => (k / AXES.length) * Math.PI * 2 - Math.PI / 2;
const pt = (k: number, r: number): [number, number] => [C + Math.cos(ang(k)) * r, C + Math.sin(ang(k)) * r];

function arc(r1: number, r2: number, a1: number, a2: number) {
  const p = (r: number, a: number) => `${(C + Math.cos(a) * r).toFixed(2)},${(C + Math.sin(a) * r).toFixed(2)}`;
  const large = a2 - a1 > Math.PI ? 1 : 0;
  return `M${p(r2, a1)}A${r2},${r2} 0 ${large} 1 ${p(r2, a2)}L${p(r1, a2)}A${r1},${r1} 0 ${large} 0 ${p(r1, a1)}Z`;
}

function PowerRadar({ bests, shown, ftp }: { bests: Record<PeriodKey, Bests>; shown: Record<PeriodKey, boolean>; ftp: number }) {
  const step = (Math.PI * 2) / AXES.length;
  // il profilo tipico cade al 75% del raggio; oltre il 133% si esce dal bordo
  const radius = (d: number, w: number) => Math.max(0.04, Math.min(1, (w / (REF[d] * ftp)) * 0.75)) * R;
  const vertices = (b: Bests) => AXES.map(({ d }, k) => pt(k, b[d]?.w ? radius(d, b[d]!.w) : R * 0.04));
  const poly = (b: Bests) =>
    vertices(b)
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
  const has = (b: Bests) => AXES.some(({ d }) => b[d]);
  const color = (k: PeriodKey) => PERIODS.find((p) => p.k === k)!.color;
  // valore mostrato toccando un apice (solo 8 settimane e quest'anno: i migliori di sempre sono già fuori dal cerchio)
  const [tip, setTip] = useState<{ p: PeriodKey; k: number } | null>(null);
  useEffect(() => {
    if (tip && !shown[tip.p]) setTip(null);
  }, [shown, tip]);

  const lines: { p: PeriodKey; dash?: string }[] = [
    { p: 'year' },
    { p: 'weeks', dash: '6 4' },
  ];

  let tipEl = null;
  if (tip) {
    const b = bests[tip.p][AXES[tip.k].d];
    if (b) {
      const [x, y] = pt(tip.k, radius(AXES[tip.k].d, b.w));
      const label = PERIODS.find((p) => p.k === tip.p)!.l;
      const w = 118;
      const h = 40;
      const bx = Math.max(4, Math.min(S - w - 4, x - w / 2));
      const by = y - h - 12 < 4 ? y + 12 : y - h - 12;
      tipEl = (
        <g className="pw-tip" pointerEvents="none">
          <rect x={bx} y={by} width={w} height={h} rx={8} stroke={color(tip.p)} />
          <text x={bx + w / 2} y={by + 16} textAnchor="middle" className="pw-tip-l">
            {label} · {AXES[tip.k].l}
          </text>
          <text x={bx + w / 2} y={by + 33} textAnchor="middle" className="pw-tip-v">
            {b.w} W
          </text>
        </g>
      );
    }
  }

  return (
    <div className="pw-radar">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Profilo di potenza" onClick={() => setTip(null)}>
        {/* anello dei gruppi */}
        {GROUPS.map((g) => (
          <path key={g.label} d={arc(RING_IN, RING_OUT, ang(g.from) - step / 2, ang(g.to) + step / 2)} fill={g.color} />
        ))}
        {/* griglia */}
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <circle key={f} cx={C} cy={C} r={R * f} className={'pw-grid' + (f === 0.75 ? ' ref' : '')} />
        ))}
        {AXES.map((_, k) => {
          const [x, y] = pt(k, RING_IN);
          return <line key={k} x1={C} y1={C} x2={x} y2={y} className="pw-grid" />;
        })}
        {/* dati */}
        {shown.all && has(bests.all) && (
          <polygon points={poly(bests.all)} fill={color('all')} fillOpacity={0.55} stroke={color('all')} strokeWidth={2} strokeLinejoin="round" />
        )}
        {lines.map(
          ({ p, dash }) =>
            shown[p] &&
            has(bests[p]) && (
              <polygon key={p} points={poly(bests[p])} fill="none" stroke={color(p)} strokeWidth={2.5} strokeDasharray={dash} strokeLinejoin="round" />
            ),
        )}
        {/* puntini sugli apici, toccabili */}
        {lines.map(
          ({ p }) =>
            shown[p] &&
            vertices(bests[p]).map(([x, y], k) =>
              bests[p][AXES[k].d] ? (
                <g
                  key={`${p}-${k}`}
                  className="pw-dot"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTip(tip && tip.p === p && tip.k === k ? null : { p, k });
                  }}
                >
                  <circle cx={x} cy={y} r={13} fill="transparent" />
                  <circle
                    cx={x}
                    cy={y}
                    r={tip && tip.p === p && tip.k === k ? 5.5 : 3.5}
                    fill={color(p)}
                    stroke="#0f1115"
                    strokeWidth={1.5}
                  />
                </g>
              ) : null,
            ),
        )}
        {/* etichette: durata nell'anello, migliori di sempre fuori */}
        {AXES.map(({ d, l }, k) => {
          const [x, y] = pt(k, (RING_IN + RING_OUT) / 2);
          // sui lati l'etichetta parte dal bordo dell'anello (allineata a sinistra o a destra)
          const cos = Math.cos(ang(k));
          const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
          const [lx, ly] = pt(k, anchor === 'middle' ? LABEL : RING_OUT + 8);
          const w = bests.all[d]?.w;
          return (
            <g key={d}>
              <text x={x} y={y + 4} textAnchor="middle" className="pw-dur-label">
                {l}
              </text>
              <text x={lx} y={ly + 5} textAnchor={anchor} className="pw-w-label">
                {w ? `${w} W` : '–'}
              </text>
            </g>
          );
        })}
        {tipEl}
      </svg>
      <div className="pw-groups">
        {GROUPS.map((g) => (
          <span key={g.label}>
            <i style={{ background: g.color }} />
            {g.label}
          </span>
        ))}
      </div>
      <p className="muted pw-note">I numeri intorno al cerchio sono i tuoi migliori di sempre. Tocca un puntino per vedere il valore.</p>
    </div>
  );
}
