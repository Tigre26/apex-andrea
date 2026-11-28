import { BlobReader, BlobWriter, TextWriter, Uint8ArrayWriter, ZipReader, configure } from '@zip.js/zip.js';
import { ParsePool } from './parseClient';
import { allStartTimes, notifyActivitiesChanged, saveActivity } from './db';
configure({ useWebWorkers: false });
/** Due uscite che iniziano a meno di 2 minuti di distanza sono considerate la stessa. */
const DUP_WINDOW = 120;
const lower = (s) => s.toLowerCase();
const isFit = (n) => /\.fit(\.gz)?$/.test(lower(n));
const isUnsupported = (n) => /\.(gpx|tcx)(\.gz)?$/.test(lower(n));
const baseName = (n) => n.split('/').pop() ?? n;
export async function runImport(uid, files, onProgress, signal) {
    const prog = {
        phase: 'scan',
        found: 0,
        processed: 0,
        imported: 0,
        duplicates: 0,
        skipped: 0,
        unsupported: 0,
        errors: [],
    };
    const emit = () => onProgress({ ...prog, errors: [...prog.errors] });
    emit();
    const items = [];
    /** Nomi delle attività dall'export Strava (activities.csv): file → nome. */
    const names = new Map();
    async function scanZip(blob, label) {
        const reader = new ZipReader(new BlobReader(blob));
        let entries;
        try {
            entries = await reader.getEntries();
        }
        catch (e) {
            prog.errors.push({ name: label, error: 'ZIP non leggibile: ' + e.message });
            return;
        }
        for (const entry of entries) {
            if (signal?.aborted)
                return;
            if (entry.directory)
                continue;
            const n = entry.filename;
            if (/(^|\/)activities\.csv$/i.test(n)) {
                const text = await entry.getData(new TextWriter());
                readStravaCsv(text, names);
            }
            else if (lower(n).endsWith('.zip')) {
                prog.current = baseName(n);
                emit();
                const inner = await entry.getData(new BlobWriter());
                await scanZip(inner, baseName(n));
            }
            else if (isFit(n)) {
                items.push({ name: n, load: () => entry.getData(new Uint8ArrayWriter()) });
                prog.found++;
            }
            else if (isUnsupported(n)) {
                prog.unsupported++;
            }
        }
        emit();
    }
    for (const f of files) {
        if (signal?.aborted)
            break;
        if (lower(f.name).endsWith('.zip'))
            await scanZip(f, f.name);
        else if (isFit(f.name)) {
            items.push({ name: f.name, load: async () => new Uint8Array(await f.arrayBuffer()) });
            prog.found++;
        }
        else if (isUnsupported(f.name))
            prog.unsupported++;
    }
    // prima i file con un nome dall'export Strava, così tra due doppioni vince quello col nome
    const named = (it) => (names.has(it.name) || names.has(baseName(it.name)) ? 0 : 1);
    items.sort((a, b) => named(a) - named(b));
    prog.phase = 'import';
    prog.current = undefined;
    emit();
    const existing = await allStartTimes(uid);
    const isDup = (t) => {
        // ricerca binaria del più vicino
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
    const pool = new ParsePool();
    const writes = new Set();
    let next = 0;
    async function worker() {
        while (next < items.length && !signal?.aborted) {
            const item = items[next++];
            prog.current = baseName(item.name);
            try {
                const raw = await item.load();
                const bytes = raw.byteOffset === 0 && raw.byteLength === raw.buffer.byteLength ? raw : raw.slice();
                const res = await pool.parse(item.name, bytes);
                if (!res.ok) {
                    if (res.skipped)
                        prog.skipped++;
                    else
                        prog.errors.push({ name: baseName(item.name), error: res.error });
                }
                else if (isDup(res.summary.startTime)) {
                    prog.duplicates++;
                }
                else {
                    addExisting(res.summary.startTime);
                    const csvName = names.get(item.name) ?? names.get(baseName(item.name));
                    if (csvName)
                        res.summary.name = csvName;
                    // le scritture proseguono in parallelo; ne teniamo poche in volo
                    const w = saveActivity(uid, res.summary, res.stream)
                        .then(() => {
                        prog.imported++;
                    })
                        .catch((e) => {
                        prog.errors.push({ name: baseName(item.name), error: 'Salvataggio: ' + e.message });
                    })
                        .finally(() => {
                        writes.delete(w);
                        emit();
                    });
                    writes.add(w);
                    while (writes.size >= 6)
                        await Promise.race(writes);
                }
            }
            catch (e) {
                prog.errors.push({ name: baseName(item.name), error: e.message });
            }
            prog.processed++;
            emit();
        }
    }
    try {
        await Promise.all(Array.from({ length: 3 }, worker));
        await Promise.all(writes);
    }
    finally {
        pool.terminate();
    }
    if (prog.imported > 0)
        notifyActivitiesChanged();
    prog.phase = 'done';
    prog.current = undefined;
    emit();
    return prog;
}
function readStravaCsv(text, out) {
    const rows = parseCsv(text);
    if (rows.length < 2)
        return;
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const iName = head.indexOf('activity name');
    const iFile = head.indexOf('filename');
    if (iName < 0 || iFile < 0)
        return;
    for (const r of rows.slice(1)) {
        const file = r[iFile]?.trim();
        const name = r[iName]?.trim();
        if (file && name) {
            out.set(file, name);
            out.set(baseName(file), name);
        }
    }
}
export function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) {
            if (c === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                }
                else
                    q = false;
            }
            else
                field += c;
        }
        else if (c === '"')
            q = true;
        else if (c === ',') {
            row.push(field);
            field = '';
        }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n')
                i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        }
        else
            field += c;
    }
    if (field || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}
