/** Miniatura della traccia, disegnata in SVG senza scaricare mappe. */
import { PALETTE } from '../lib/theme';
export function TrackPreview({ preview, size = 72 }: { preview?: number[]; size?: number }) {
  if (!preview || preview.length < 4) return <div className="track-preview empty" style={{ width: size, height: size }} />;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const pts: [number, number][] = [];
  for (let i = 0; i < preview.length; i += 2) {
    const lat = preview[i];
    // proiezione equirettangolare corretta per la latitudine
    const x = preview[i + 1] * Math.cos((lat * Math.PI) / 180);
    const y = -lat;
    pts.push([x, y]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const pad = 6;
  const scale = (size - pad * 2) / span;
  const ox = pad + (size - pad * 2 - (maxX - minX) * scale) / 2;
  const oy = pad + (size - pad * 2 - (maxY - minY) * scale) / 2;
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - minX) * scale).toFixed(1)},${(oy + (y - minY) * scale).toFixed(1)}`).join('');
  return (
    <svg className="track-preview" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <path d={d} fill="none" stroke={PALETTE.track} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
