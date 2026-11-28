import { useEffect, useRef, useState } from 'react';
import { mapStyleDef } from '../lib/mapStyles';
import { useMapStyle } from '../settings';
import { PALETTE } from '../lib/theme';

const W = 640;
const H = 320;
const PAD = 28;
const TILE = 256;

function project(lat: number, lng: number, z: number): [number, number] {
  const s = TILE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * s, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s];
}

/** Mappa statica con la traccia (tipo di mappa dalle impostazioni). Carica le immagini solo quando è visibile. */
export function StaticMap({ preview }: { preview?: number[] }) {
  const style = mapStyleDef(useMapStyle());
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  if (!preview || preview.length < 4) return null;

  const lats: number[] = [];
  const lngs: number[] = [];
  for (let i = 0; i < preview.length; i += 2) {
    lats.push(preview[i]);
    lngs.push(preview[i + 1]);
  }
  const [x0a, y0a] = project(Math.max(...lats), Math.min(...lngs), 0);
  const [x1a, y1a] = project(Math.min(...lats), Math.max(...lngs), 0);
  const fit = Math.min((W - 2 * PAD) / Math.max(x1a - x0a, 1e-9), (H - 2 * PAD) / Math.max(y1a - y0a, 1e-9));
  const z = Math.max(3, Math.min(style.maxZoom - 1, 16, Math.floor(Math.log2(fit))));
  const k = 2 ** z;
  const ox = ((x0a + x1a) / 2) * k - W / 2;
  const oy = ((y0a + y1a) / 2) * k - H / 2;

  const tiles: { x: number; y: number; px: number; py: number }[] = [];
  const n = 2 ** z;
  for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + W) / TILE); tx++)
    for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + H) / TILE); ty++)
      if (ty >= 0 && ty < n) tiles.push({ x: ((tx % n) + n) % n, y: ty, px: tx * TILE - ox, py: ty * TILE - oy });

  const d = lats
    .map((la, i) => {
      const [x, y] = project(la, lngs[i], z);
      return `${i ? 'L' : 'M'}${(x - ox).toFixed(1)},${(y - oy).toFixed(1)}`;
    })
    .join('');

  return (
    <div ref={ref} className="static-map">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {visible &&
          tiles.map((t) => (
            <image key={`${t.x}-${t.y}-${t.px}`} href={style.tile(z, t.x, t.y)} x={t.px} y={t.py} width={TILE} height={TILE} />
          ))}
        <path d={d} fill="none" stroke="#0b0d12" strokeOpacity=".5" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
        <path d={d} fill="none" stroke={PALETTE.track} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span className="static-map-credit">{style.credit}</span>
    </div>
  );
}
