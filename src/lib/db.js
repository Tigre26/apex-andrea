import { Bytes, collection, doc, getDoc, getDocs, getDocsFromServer, limit, orderBy, query, setDoc, startAfter, updateDoc, writeBatch, } from 'firebase/firestore';
import { db } from '../firebase';
import { decodeStream } from './stream';
/** Evento lanciato quando vengono importate uscite nuove: l'elenco si ricarica. */
export const ACTIVITIES_CHANGED = 'apex:activities-changed';
export const notifyActivitiesChanged = () => window.dispatchEvent(new Event(ACTIVITIES_CHANGED));
/** Limite di un documento Firestore: 1 MiB. Teniamo margine. */
const PART_SIZE = 900_000;
const activitiesCol = (uid) => collection(db, 'users', uid, 'activities');
const streamDoc = (uid, id, part = 0) => doc(db, 'users', uid, 'streams', part === 0 ? id : `${id}~${part}`);
const settingsDoc = (uid) => doc(db, 'users', uid, 'meta', 'settings');
export async function saveActivity(uid, summary, stream) {
    const parts = Math.max(1, Math.ceil(stream.length / PART_SIZE));
    const act = { ...summary, streamParts: parts, streamBytes: stream.length, importedAt: Date.now() };
    const batch = writeBatch(db);
    for (let p = 0; p < parts; p++) {
        batch.set(streamDoc(uid, act.id, p), {
            part: p,
            parts,
            data: Bytes.fromUint8Array(stream.subarray(p * PART_SIZE, (p + 1) * PART_SIZE)),
        });
    }
    batch.set(doc(activitiesCol(uid), act.id), act);
    await batch.commit();
    return act;
}
export async function loadStream(uid, act) {
    const snaps = await Promise.all(Array.from({ length: act.streamParts }, (_, p) => getDoc(streamDoc(uid, act.id, p))));
    const chunks = snaps.map((s) => {
        if (!s.exists())
            throw new Error('Dati dell\'uscita mancanti');
        return s.data().data.toUint8Array();
    });
    const total = chunks.reduce((a, c) => a + c.length, 0);
    const all = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
        all.set(c, off);
        off += c.length;
    }
    return decodeStream(all);
}
export async function getActivity(uid, id) {
    const s = await getDoc(doc(activitiesCol(uid), id));
    return s.exists() ? s.data() : null;
}
export async function listActivities(uid, pageSize, after) {
    const q = after
        ? query(activitiesCol(uid), orderBy('startTime', 'desc'), startAfter(after), limit(pageSize))
        : query(activitiesCol(uid), orderBy('startTime', 'desc'), limit(pageSize));
    const snap = await getDocs(q);
    return { items: snap.docs.map((d) => d.data()), last: snap.docs[snap.docs.length - 1] };
}
/** Orari di inizio di tutte le uscite già salvate (per evitare doppioni). */
export async function allStartTimes(uid) {
    let snap;
    try {
        snap = await getDocsFromServer(activitiesCol(uid));
    }
    catch {
        snap = await getDocs(activitiesCol(uid));
    }
    return snap.docs.map((d) => d.data().startTime).sort((a, b) => a - b);
}
/** Tutte le uscite (solo i riepiloghi, senza stream). */
export async function allActivities(uid) {
    const snap = await getDocs(activitiesCol(uid));
    return snap.docs.map((d) => d.data());
}
export async function renameActivity(uid, id, name) {
    await updateDoc(doc(activitiesCol(uid), id), { name });
}
export async function deleteActivity(uid, act) {
    const batch = writeBatch(db);
    for (let p = 0; p < act.streamParts; p++)
        batch.delete(streamDoc(uid, act.id, p));
    batch.delete(doc(activitiesCol(uid), act.id));
    await batch.commit();
}
export async function getSettings(uid) {
    const s = await getDoc(settingsDoc(uid));
    return s.data() ?? {};
}
export async function saveSettings(uid, settings) {
    await setDoc(settingsDoc(uid), settings, { merge: true });
}
/** Verifica che l'utente sia il proprietario (le regole negano tutto agli altri). */
export async function checkAccess(uid) {
    try {
        await getDocsFromServer(query(activitiesCol(uid), limit(1)));
        return 'ok';
    }
    catch (e) {
        const code = e.code;
        if (code === 'permission-denied')
            return 'denied';
        // offline o altro errore temporaneo: lasciamo entrare, la cache locale è comunque solo sua
        return 'ok';
    }
}
/** Salva l'indice delle celle di un'uscita importata prima che esistesse. */
export async function saveActivityCells(uid, id, cells) {
    await updateDoc(doc(activitiesCol(uid), id), { cells });
}
/** Aggiorna alcuni campi di un'uscita (ricalcoli). */
export async function updateActivity(uid, id, fields) {
    await updateDoc(doc(activitiesCol(uid), id), fields);
}
