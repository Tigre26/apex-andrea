import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { POWER_CURVE_DURATIONS } from '../lib/metrics';
import { durLabel, type Curve } from '../lib/power';

export interface CurveLine {
  k: string;
  label: string;
  color: string;
  curve: Curve;
  /** Linea principale (più spessa, disegnata sopra). */
  main?: boolean;
  dash?: string;
}

/** Durate mostrate nella tabella sotto il grafico. */
const TABLE = [5, 15, 30, 60, 120, 300, 480, 600, 960, 1200, 1800, 3600, 5400, 7200, 10800, 18000];
/** Tacche dell'asse orizzontale. */
const TICKS = [1, 5, 30, 60, 300, 1200, 3600, 7200, 18000];

const W = 400;
const H = 210;
const PAD = { l: 34, r: 14, t: 10, b: 22 };

/**
 * Curva di potenza: per ogni durata la migliore potenza media. Più linee a confronto (questa uscita, periodi),
 * con un cursore da trascinare e la tabella dei valori sotto.
 * `pct`: aggiunge in tabella la colonna "%" della linea `pct.of` rispetto a `pct.vs`.
 */
export function PowerCurve({ lines, pct }: { lines: CurveLine[]; pct?: { of: string; vs: string } }) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [cur, setCur] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const visible = lines.filter((l) => !hidden[l.k]);
  const durs = useMemo(
    () => POWER_CURVE_DURATIONS.filter((d) => lines.some((l) => l.curve[d])),
    [lines],
  );

  const chart = useMemo(() => {
    if (durs.length < 2) return null;
    const dMin = durs[0];
    const dMax = durs[durs.length - 1];
    let wMax = 0;
    for (const l of visible) for (const d of durs) wMax = Math.max(wMax, l.curve[d]?.w ?? 0);
    if (!wMax) wMax = 100;
    const step = wMax > 1000 ? 250 : wMax > 500 ? 100 : 50;
    const top = Math.ceil((wMax * 1.05) / step) * step;
    const lx = (d: number) => PAD.l + ((Math.log(d) - Math.log(dMin)) / (Math.log(dMax) - Math.log(dMin))) * (W - PAD.l - PAD.r);
    const ly = (w: number) => H - PAD.b - (w / top) * (H - PAD.t - PAD.b);
    const yTicks: number[] = [];
    for (let v = 0; v <= top; v += step) yTicks.push(v);
    // non troppe tacche verticali
    const every = Math.ceil(yTicks.length / 6);
    return { dMin, dMax, top, lx, ly, yTicks: yTicks.filter((_, i) => i % every === 0) };
  }, [durs, visible]);

  if (!chart) return <p className="muted">Servono uscite con la potenza per disegnare la curva.</p>;
  const { lx, ly } = chart;

  const path = (c: Curve) =>
    durs
      .filter((d) => c[d])
      .map((d, i) => `${i ? 'L' : 'M'}${lx(d).toFixed(1)},${ly(c[d]!.w).toFixed(1)}`)
      .join('');

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = durs[0];
    for (const d of durs) if (Math.abs(lx(d) - x) < Math.abs(lx(best) - x)) best = d;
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
    const bw = 150;
    const bh = 20 + rows.length * 16;
    const bx = x > W / 2 ? x - bw - 8 : x + 8;
    tip = (
      <g className="pc-tip" pointerEvents="none">
        <line x1={x} x2={x} y1={PAD.t} y2={H - PAD.b} className="pc-cursor" />
        {rows.map((l) => (
          <circle key={l.k} cx={x} cy={ly(l.curve[cur]!.w)} r={3.5} fill={l.color} style={{ stroke: 'var(--card)' }} strokeWidth={1.5} />
        ))}
        <rect x={bx} y={PAD.t} width={bw} height={bh} rx={7} />
        <text x={bx + 8} y={PAD.t + 15} className="pc-tip-h">
          {durLabel(cur)}
        </text>
        {rows.map((l, i) => (
          <text key={l.k} x={bx + 8} y={PAD.t + 32 + i * 16} className="pc-tip-r">
            <tspan fill={l.color}>● </tspan>
            {l.label}
            <tspan x={bx + bw - 8} textAnchor="end" fontWeight={700}>
              {l.curve[cur]!.w} W
            </tspan>
          </text>
        ))}
      </g>
    );
  }

  return (
    <div className="power-curve">
      <div className="pw-legend" role="group" aria-label="Linee da mostrare">
        {lines.map((l) => (
          <button
            key={l.k}
            className={'pw-chip' + (hidden[l.k] ? '' : ' on')}
            aria-pressed={!hidden[l.k]}
            onClick={() => setHidden({ ...hidden, [l.k]: !hidden[l.k] })}
            style={{ ['--c' as string]: l.color }}
          >
            <i />
            {l.label}
          </button>
        ))}
      </div>
      <svg
        ref={svgRef}
        className="pc-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Curva di potenza"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => e.buttons && pick(e)}
      >
        {chart.yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={ly(v)} y2={ly(v)} className="pc-grid" />
            <text x={PAD.l - 5} y={ly(v) + 3.5} textAnchor="end" className="pc-axis">
              {v}
            </text>
          </g>
        ))}
        {TICKS.filter((d) => d >= chart.dMin && d <= chart.dMax).map((d) => (
          <g key={d}>
            <line x1={lx(d)} x2={lx(d)} y1={PAD.t} y2={H - PAD.b} className="pc-grid" />
            <text x={lx(d)} y={H - 6} textAnchor="middle" className="pc-axis">
              {durLabel(d)}
            </text>
          </g>
        ))}
        {ordered.map((l) => (
          <path
            key={l.k}
            d={path(l.curve)}
            fill="none"
            stroke={l.color}
            strokeWidth={l.main ? 3 : 2}
            strokeDasharray={l.dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {tip}
      </svg>
      <p className="muted pw-note">Tocca o trascina sul grafico per leggere i valori.</p>

      <table className="pw-table pc-table">
        <thead>
          <tr>
            <th>Durata</th>
            {lines.map((l) => (
              <th key={l.k} style={{ color: l.color }}>
                {l.label}
              </th>
            ))}
            {ofLine && vsLine && <th>%</th>}
          </tr>
        </thead>
        <tbody>
          {tableDurs.map((d) => {
            const a = ofLine?.curve[d]?.w;
            const b = vsLine?.curve[d]?.w;
            return (
              <tr key={d} className={cur === d ? 'on' : undefined} onClick={() => setCur(d)}>
                <td className="pw-dur">{durLabel(d)}</td>
                {lines.map((l) => {
                  const p = l.curve[d];
                  return (
                    <td key={l.k}>
                      {!p ? (
                        <span className="muted">–</span>
                      ) : p.act ? (
                        <Link to={`/uscita/${p.act.id}`} title={p.act.name} onClick={(e) => e.stopPropagation()}>
                          <span>
                            <b>{p.w}</b> W
                          </span>
                        </Link>
                      ) : (
                        <span>
                          <b>{p.w}</b> W
                        </span>
                      )}
                    </td>
                  );
                })}
                {ofLine && vsLine && <td className="pc-pct">{a && b ? `${Math.round((a / b) * 100)}%` : '–'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
