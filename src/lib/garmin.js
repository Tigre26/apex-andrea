// Sincronizzazione con Garmin Connect (Personal API) attraverso il ponte Cloudflare (cartella worker/).
import { BlobReader, Uint8ArrayWriter, ZipReader, configure } from '@zip.js/zip.js';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import cfg from '../garmin-config.json';
import { allStartTimes, notifyActivitiesChanged, saveActivity } from './db';
import { ParsePool } from './parseClient';
configure({ useWebWorkers: false });
export const garminProxyUrl = (cfg.proxyUrl || '').replace(/\/+$/, '');
export const garminConfigured = !!garminProxyUrl;
const DUP_WINDOW = 120;
const PAGE = 100;
const metaDoc = (uid) => doc(db, 'users', uid, 'meta', 'garmin');
export async function getGarminMeta(uid) {
    const s = await getDoc(metaDoc(uid));
    return s.data() ?? {};
}
class ProxyError extends Error {
    status;
    retryAfter;
    constructor(status, message, retryAfter) {
        super(message);
        this.status = status;
        this.retryAfter = retryAfter;
    }
}
async function call(path) {
    if (!garminConfigured)
        throw new Error('Collegamento Garmin non configurato (lancia collega-garmin.bat)');
    const user = auth.currentUser;
    if (!user)
        throw new Error('Accesso richiesto');
    const token = await user.getIdToken();
    let res;
    try {
        res = await fetch(garminProxyUrl + path, { headers: { Authorization: `Bearer ${token}` } });
    }
    catch {
        throw new ProxyError(0, 'Ponte Garmin non raggiungibile (sei online?)');
    }
    if (!res.ok) {
        let msg = `Errore ${res.status}`;
        try {
            const b = (await res.json());
            if (b.error)
                msg = b.error + (b.detail ? ` — ${b.detail}` : '');
        }
        catch {
            /* risposta non JSON */
        }
        const ra = Number(res.headers.get('retry-after'));
        throw new ProxyError(res.status, msg, Number.isFinite(ra) && ra > 0 ? ra : undefined);
    }
    return res;
}
/** Ripete in caso di troppe richieste (429) o errori temporanei, con attese crescenti. */
async function withRetry(fn, onWait, signal) {
    for (let attempt = 0;; attempt++) {
        try {
            return await fn();
        }
        catch (e) {
            const st = e instanceof ProxyError ? e.status : -1;
            const temporary = st === 429 || st === 0 || st >= 500;
            if (!temporary || attempt >= 5 || signal?.aborted || st === 503)
                throw e;
            const wait = e.retryAfter ?? Math.min(300, 15 * 2 ** attempt);
            for (let s = wait; s > 0; s--) {
                if (signal?.aborted)
                    throw e;
                onWait(s);
                await new Promise((r) => setTimeout(r, 1000));
            }
            onWait(undefined);
        }
    }
}
export async function garminPing() {
    await call('/api/ping');
}
function startOf(a) {
    if (typeof a.beginTimestamp === 'number')
        return Math.round(a.beginTimestamp / 1000);
    if (a.startTimeGMT) {
        const t = Date.parse(a.startTimeGMT.replace(' ', 'T') + 'Z');
        if (Number.isFinite(t))
            return Math.round(t / 1000);
    }
    return undefined;
}
/**
 * Scarica da Garmin le uscite che mancano in Apex.
 * mode 'all': scorre tutto lo storico. mode 'new': si ferma alla prima pagina senza novità.
 */
export async function syncGarmin(uid, mode, onProgress, signal) {
    const prog = {
        phase: 'list',
        listed: 0,
        toImport: 0,
        processed: 0,
        imported: 0,
        duplicates: 0,
        skipped: 0,
        errors: [],
    };
    const emit = () => onProgress({ ...prog, errors: [...prog.errors] });
    const onWait = (s) => {
        prog.waiting = s;
        emit();
    };
    emit();
    const meta = await getGarminMeta(uid);
    const skippedIds = new Set(meta.skipped ?? []);
    const existing = await allStartTimes(uid);
    const isDup = (t) => {
        let lo = 0;
        let hi = existing.length - 1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const d = existing[mid] - t;
            if (Math.abs(d) <= DUP_WINDOW)
                return true;
            if (d < 0)
                lo = mid + 1;
            else
                hi = mid - 1;
        }
        return false;
    };
    const addExisting = (t) => {
        let i = existing.length;
        while (i > 0 && existing[i - 1] > t)
            i--;
        existing.splice(i, 0, t);
    };
    // 1) elenco (Garmin restituisce dalla più recente)
    const todo = [];
    for (let start = 0; !signal?.aborted; start += PAGE) {
        const res = await withRetry(() => call(`/api/activities?start=${start}&limit=${PAGE}`), onWait, signal);
        const page = (await res.json());
        if (!Array.isArray(page) || page.length === 0)
            break;
        let fresh = 0;
        for (const a of page) {
            if (!a || typeof a.activityId !== 'number')
                continue;
            prog.listed++;
            const t = startOf(a);
            if (skippedIds.has(a.activityId))
                continue;
            if (t != null && isDup(t)) {
                prog.duplicates++;
                continue;
            }
            todo.push(a);
            fresh++;
        }
        prog.toImport = todo.length;
        emit();
        if (page.length < PAGE)
            break;
        if (mode === 'new' && fresh === 0)
            break;
    }
    // 2) download e import, dalla più vecchia alla più recente
    todo.reverse();
    prog.phase = 'import';
    emit();
    const pool = new ParsePool(2);
    let newlySkipped = false;
    try {
        for (const a of todo) {
            if (signal?.aborted)
                break;
            const label = a.activityName || `Attività ${a.activityId}`;
            prog.current = label;
            emit();
            try {
                const res = await withRetry(() => call(`/api/activity/${a.activityId}/file`), onWait, signal);
                const fit = await firstFit(await res.blob());
                if (!fit) {
                    prog.skipped++;
                    skippedIds.add(a.activityId);
                    newlySkipped = true;
                }
                else {
                    const own = fit.byteOffset === 0 && fit.byteLength === fit.buffer.byteLength ? fit : fit.slice();
                    const parsed = await pool.parse(`garmin-${a.activityId}.fit`, own);
                    if (!parsed.ok) {
                        if (parsed.skipped) {
                            prog.skipped++;
                            skippedIds.add(a.activityId);
                            newlySkipped = true;
                        }
                        else
                            prog.errors.push({ name: label, error: parsed.error });
                    }
                    else if (isDup(parsed.summary.startTime)) {
                        prog.duplicates++;
                    }
                    else {
                        const s = parsed.summary;
                        s.source = 'garmin';
                        s.sourceRef = String(a.activityId);
                        if (a.activityName?.trim())
                            s.name = a.activityName.trim();
                        await saveActivity(uid, s, parsed.stream);
                        addExisting(s.startTime);
                        prog.imported++;
                        if (prog.imported % 10 === 0)
                            notifyActivitiesChanged();
                    }
                }
            }
            catch (e) {
                prog.errors.push({ name: label, error: e.message });
                // problemi del ponte o della chiave: inutile proseguire
                if (e instanceof ProxyError && (e.status === 401 || e.status === 403 || e.status === 502 || e.status === 503))
                    break;
            }
            prog.processed++;
            emit();
            if (newlySkipped && prog.processed % 20 === 0) {
                await saveMeta(uid, { skipped: [...skippedIds] });
                newlySkipped = false;
            }
        }
    }
    finally {
        pool.terminate();
    }
    const done = !signal?.aborted && prog.processed === todo.length;
    await saveMeta(uid, {
        skipped: [...skippedIds],
        lastSyncAt: Date.now(),
        ...(mode === 'all' && done ? { historyDone: true } : {}),
    });
    if (prog.imported > 0)
        notifyActivitiesChanged();
    prog.phase = 'done';
    prog.current = undefined;
    prog.waiting = undefined;
    emit();
    return prog;
}
async function saveMeta(uid, m) {
    await setDoc(metaDoc(uid), m, { merge: true });
}
/** Garmin manda uno ZIP con dentro il file originale; prendiamo il primo .fit. */
async function firstFit(blob) {
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    // non è uno ZIP: magari è già il FIT ("..FIT" all'offset 8)
    if (!(head[0] === 0x50 && head[1] === 0x4b))
        return new Uint8Array(await blob.arrayBuffer());
    const reader = new ZipReader(new BlobReader(blob));
    try {
        for (const e of await reader.getEntries()) {
            if (!e.directory && /\.fit$/i.test(e.filename))
                return await e.getData(new Uint8ArrayWriter());
        }
        return null;
    }
    finally {
        await reader.close();
    }
}
