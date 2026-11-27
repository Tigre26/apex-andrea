// Ponte tra l'app Apex e la Garmin Connect Personal API.
// Garmin non accetta chiamate dal browser (CORS), quindi l'app passa da qui.
// La chiave Garmin sta solo qui, come segreto (GARMIN_API_KEY), e risponde solo al proprietario dell'app:
// ogni richiesta deve portare il token Firebase dell'utente con UID = OWNER_UID.

interface Env {
  GARMIN_API_KEY?: string;
  OWNER_UID: string;
  FIREBASE_PROJECT_ID: string;
  /** Origini dell'app separate da virgola. */
  ALLOWED_ORIGINS: string;
}

const GARMIN = 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const UA = 'apex-personal/1.0';

// Cache in memoria (vale finché l'istanza resta viva; se sparisce si richiede di nuovo).
let garminToken: { jwt: string; exp: number; keyHash: string } | null = null;
let jwks: { keys: Map<string, CryptoKey>; exp: number } | null = null;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin') ?? '';
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
    const cors: Record<string, string> = allowed.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'authorization',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Expose-Headers': 'retry-after',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        }
      : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: allowed.includes(origin) ? 204 : 403, headers: cors });

    try {
      if (req.method !== 'GET') throw new HttpError(405, 'Metodo non permesso');
      await verifyOwner(req, env);
      const url = new URL(req.url);
      const res = await route(url, env);
      const h = new Headers(res.headers);
      for (const [k, v] of Object.entries(cors)) h.set(k, v);
      h.set('Cache-Control', 'no-store');
      return new Response(res.body, { status: res.status, headers: h });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const msg = e instanceof Error ? e.message : String(e);
      return Response.json({ error: msg }, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    }
  },
};

async function route(url: URL, env: Env): Promise<Response> {
  const p = url.pathname;
  if (p === '/api/ping') {
    await getGarminToken(env);
    return Response.json({ ok: true });
  }
  if (p === '/api/activities') {
    const q = new URLSearchParams();
    for (const k of ['start', 'limit', 'startDate', 'endDate']) {
      const v = url.searchParams.get(k);
      if (v != null) {
        if (!/^[0-9-]{1,10}$/.test(v)) throw new HttpError(400, `Parametro ${k} non valido`);
        q.set(k, v);
      }
    }
    return garmin(env, `/activitylist-service/activities/search/activities?${q}`, 'application/json');
  }
  const m = /^\/api\/activity\/(\d{1,20})\/file$/.exec(p);
  if (m) {
    return garmin(
      env,
      `/download-service/files/activity/${m[1]}`,
      'application/zip, application/x-zip-compressed, application/octet-stream',
    );
  }
  throw new HttpError(404, 'Percorso sconosciuto');
}

/** Chiama Garmin; se il token è scaduto lo rinnova una volta. Gli errori di Garmin passano all'app con lo stesso codice. */
async function garmin(env: Env, path: string, accept: string): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getGarminToken(env, attempt > 0);
    const res = await fetch(GARMIN + path, {
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'User-Agent': UA },
    });
    if (res.status === 401 && attempt === 0) continue;
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      const h = new Headers({ 'Content-Type': 'application/json' });
      const ra = res.headers.get('retry-after');
      if (ra) h.set('retry-after', ra);
      return new Response(JSON.stringify({ error: `Garmin ha risposto ${res.status}`, detail: text }), {
        status: res.status === 401 || res.status === 403 ? 502 : res.status,
        headers: h,
      });
    }
    const h = new Headers();
    const ct = res.headers.get('content-type');
    if (ct) h.set('Content-Type', ct);
    return new Response(res.body, { status: 200, headers: h });
  }
  throw new HttpError(502, 'Garmin rifiuta il token');
}

async function getGarminToken(env: Env, force = false): Promise<string> {
  const key = env.GARMIN_API_KEY?.trim();
  if (!key) throw new HttpError(503, 'Chiave Garmin non impostata sul ponte (lancia collega-garmin.bat)');
  const keyHash = await sha256(key);
  const now = Date.now() / 1000;
  if (!force && garminToken && garminToken.keyHash === keyHash && garminToken.exp - now > 3600) return garminToken.jwt;
  const res = await fetch(GARMIN + TOKEN_PATH, {
    method: 'POST',
    headers: { Accept: '*/*', Authorization: `ApiKey ${key}`, 'User-Agent': UA },
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200);
    throw new HttpError(502, `Garmin non accetta la chiave (${res.status}). ${detail}`);
  }
  const jwt = (await res.text()).trim();
  const payload = decodeJwtPart(jwt.split('.')[1]) as { exp?: number };
  garminToken = { jwt, exp: payload.exp ?? now + 23 * 3600, keyHash };
  return jwt;
}

/** Controlla il token Firebase (firma RS256 di Google, progetto, scadenza) e che sia il proprietario. */
async function verifyOwner(req: Request, env: Env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '');
  if (!m) throw new HttpError(401, 'Accesso richiesto');
  const [h64, p64, s64] = m[1].split('.');
  if (!h64 || !p64 || !s64) throw new HttpError(401, 'Token non valido');
  const header = decodeJwtPart(h64) as { alg?: string; kid?: string };
  const payload = decodeJwtPart(p64) as { aud?: string; iss?: string; exp?: number; iat?: number; sub?: string };
  if (header.alg !== 'RS256' || !header.kid) throw new HttpError(401, 'Token non valido');
  const now = Date.now() / 1000;
  if (
    payload.aud !== env.FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}` ||
    !payload.exp ||
    payload.exp < now - 30 ||
    (payload.iat ?? 0) > now + 300
  )
    throw new HttpError(401, 'Token scaduto o di un altro progetto');
  const key = await googleKey(header.kid);
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlBytes(s64),
    new TextEncoder().encode(`${h64}.${p64}`),
  );
  if (!ok) throw new HttpError(401, 'Firma del token non valida');
  if (payload.sub !== env.OWNER_UID) throw new HttpError(403, 'Solo il proprietario può usare il ponte');
}

async function googleKey(kid: string): Promise<CryptoKey> {
  const now = Date.now() / 1000;
  if (!jwks || jwks.exp < now || !jwks.keys.has(kid)) {
    const res = await fetch(JWKS_URL);
    if (!res.ok) throw new HttpError(502, 'Chiavi di Google non disponibili');
    const body = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
    const keys = new Map<string, CryptoKey>();
    for (const k of body.keys) {
      keys.set(
        k.kid,
        await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']),
      );
    }
    jwks = { keys, exp: now + maxAge };
  }
  const key = jwks.keys.get(kid);
  if (!key) throw new HttpError(401, 'Chiave del token sconosciuta');
  return key;
}

function b64urlBytes(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

function decodeJwtPart(s: string | undefined): unknown {
  if (!s) throw new HttpError(401, 'Token non valido');
  try {
    return JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
  } catch {
    throw new HttpError(401, 'Token non valido');
  }
}

async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
