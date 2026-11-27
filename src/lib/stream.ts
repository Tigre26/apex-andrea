// Formato compatto degli stream di un'uscita.
// In memoria: un array Float64Array per canale, tutti della stessa lunghezza.
// Su Firestore: canali quantizzati in Int32, codificati a differenze e compressi con gzip.

export type ChannelKey =
  | 't' // secondi dall'inizio
  | 'dist' // metri cumulativi
  | 'lat'
  | 'lng'
  | 'alt' // metri
  | 'hr' // bpm
  | 'cad' // rpm
  | 'pow' // watt
  | 'spd' // m/s
  | 'temp'; // °C

export type Stream = { n: number; t: Float64Array } & Partial<Record<Exclude<ChannelKey, 't'>, Float64Array>>;

export const CHANNEL_SCALE: Record<ChannelKey, number> = {
  t: 1,
  dist: 10,
  lat: 1e7,
  lng: 1e7,
  alt: 10,
  hr: 1,
  cad: 1,
  pow: 1,
  spd: 100,
  temp: 1,
};

const CHANNEL_ORDER: ChannelKey[] = ['t', 'dist', 'lat', 'lng', 'alt', 'hr', 'cad', 'pow', 'spd', 'temp'];
const MAGIC = 0x31585041; // "APX1"

export function channelsOf(s: Stream): ChannelKey[] {
  return CHANNEL_ORDER.filter((k) => s[k] instanceof Float64Array);
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const blob = new Blob([data as BlobPart]);
  const buf = await new Response(blob.stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(buf);
}

export const gzip = (d: Uint8Array) => pipe(d, new CompressionStream('gzip'));
export const gunzip = (d: Uint8Array) => pipe(d, new DecompressionStream('gzip'));

export async function encodeStream(s: Stream): Promise<Uint8Array> {
  const keys = channelsOf(s);
  const header = new TextEncoder().encode(JSON.stringify({ n: s.n, keys }));
  const headerPad = (4 - (header.length % 4)) % 4;
  const total = 8 + header.length + headerPad + keys.length * s.n * 4;
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, header.length, true);
  new Uint8Array(buf, 8, header.length).set(header);
  let off = 8 + header.length + headerPad;
  for (const k of keys) {
    const src = s[k] as Float64Array;
    const scale = CHANNEL_SCALE[k];
    const out = new Int32Array(buf, off, s.n);
    let prev = 0;
    for (let i = 0; i < s.n; i++) {
      const v = Number.isFinite(src[i]) ? Math.round(src[i] * scale) : prev;
      out[i] = v - prev;
      prev = v;
    }
    off += s.n * 4;
  }
  return gzip(new Uint8Array(buf));
}

export async function decodeStream(gz: Uint8Array): Promise<Stream> {
  const raw = await gunzip(gz);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('Formato stream sconosciuto');
  const hlen = dv.getUint32(4, true);
  const { n, keys } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hlen))) as {
    n: number;
    keys: ChannelKey[];
  };
  let off = 8 + hlen + ((4 - (hlen % 4)) % 4);
  const s = { n } as Stream;
  for (const k of keys) {
    const src = new Int32Array(buf, off, n);
    const scale = CHANNEL_SCALE[k];
    const out = new Float64Array(n);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      acc += src[i];
      out[i] = acc / scale;
    }
    (s as Record<string, unknown>)[k] = out;
    off += n * 4;
  }
  return s;
}
