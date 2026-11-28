import {
  Bytes,
  collection,

  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  writeBatch,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Activity, Settings } from './types';
import { decodeStream, type Stream } from './stream';
import type { ParsedActivity } from './parseClient';

/** Evento lanciato quando vengono importate uscite nuove: l'elenco si ricarica. */
export const ACTIVITIES_CHANGED = 'apex:activities-changed';
export const notifyActivitiesChanged = () => {
  actCache = null;
  window.dispatchEvent(new Event(ACTIVITIES_CHANGED));
};

/**
 * Elenco completo delle uscite tenuto in memoria per qualche minuto: lo usano la ricerca, l'analisi,
 * la curva di potenza di ogni uscita e i segmenti. Senza, ogni pagina rileggerebbe dal server centinaia di documenti.
 */
let actCache: { uid: string; at: number; p: Promise<Activity[]> } | null = null;
const CACHE_MS = 10 * 60_000;
/** Aggiorna l'uscita anche nella copia in memoria (null = cancellata). */
function patchCache(id: string, fields: Partial<Activity> | null) {
  const c = actCache;
  if (!c) return;
  c.p = c.p.then((l) => (fields ? l.map((a) => (a.id === id ? { ...a, ...fields } : a)) : l.filter((a) => a.id !== id)));
}

/** Limite di un documento Firestore: 1 MiB. Teniamo margine. */
const PART_SIZE = 900_000;

const activitiesCol = (uid: string) => collection(db, 'users', uid, 'activities');
const streamDoc = (uid: string, id: string, part = 0) =>
  doc(db, 'users', uid, 'streams', part === 0 ? id : `${id}~${part}`);
const settingsDoc = (uid: string) => doc(db, 'users', uid, 'meta', 'settings');

export async function saveActivity(uid: string, summary: ParsedActivity, stream: Uint8Array): Promise<Activity> {
  const parts = Math.max(1, Math.ceil(stream.length / PART_SIZE));
  const act: Activity = { ...summary, streamParts: parts, streamBytes: stream.length, importedAt: Date.now() };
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
  actCache = null;
  return act;
}

export async function loadStream(uid: string, act: Activity): Promise<Stream> {
  const snaps = await Promise.all(
    Array.from({ length: act.streamParts }, (_, p) => getDoc(streamDoc(uid, act.id, p))),
  );
  const chunks = snaps.map((s) => {
    if (!s.exists()) throw new Error('Dati dell\'uscita mancanti');
    return (s.data().data as Bytes).toUint8Array();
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

export async function getActivity(uid: string, id: string): Promise<Activity | null> {
  const s = await getDoc(doc(activitiesCol(uid), id));
  return s.exists() ? (s.data() as Activity) : null;
}

export async function listActivities(
  uid: string,
  pageSize: number,
  after?: QueryDocumentSnapshot,
): Promise<{ items: Activity[]; last?: QueryDocumentSnapshot }> {
  const q = after
    ? query(activitiesCol(uid), orderBy('startTime', 'desc'), startAfter(after), limit(pageSize))
    : query(activitiesCol(uid), orderBy('startTime', 'desc'), limit(pageSize));
  const snap = await getDocs(q);
  return { items: snap.docs.map((d) => d.data() as Activity), last: snap.docs[snap.docs.length - 1] };
}

/** Orari di inizio di tutte le uscite già salvate (per evitare doppioni). */
export async function allStartTimes(uid: string): Promise<number[]> {
  let snap;
  try {
    snap = await getDocsFromServer(activitiesCol(uid));
  } catch {
    snap = await getDocs(activitiesCol(uid));
  }
  return snap.docs.map((d) => (d.data() as Activity).startTime).sort((a, b) => a - b);
}

/** Tutte le uscite (solo i riepiloghi, senza stream). */
export async function allActivities(uid: string): Promise<Activity[]> {
  const c = actCache;
  if (!c || c.uid !== uid || Date.now() - c.at > CACHE_MS) {
    const p = getDocs(activitiesCol(uid)).then((snap) => snap.docs.map((d) => d.data() as Activity));
    const entry = { uid, at: Date.now(), p };
    actCache = entry;
    p.catch(() => {
      if (actCache === entry) actCache = null;
    });
  }
  // copia dell'elenco: chi lo riordina non tocca quello in memoria
  return [...(await actCache!.p)];
}

export async function renameActivity(uid: string, id: string, name: string) {
  await updateDoc(doc(activitiesCol(uid), id), { name });
  patchCache(id, { name });
}

export async function deleteActivity(uid: string, act: Activity) {
  const batch = writeBatch(db);
  for (let p = 0; p < act.streamParts; p++) batch.delete(streamDoc(uid, act.id, p));
  batch.delete(doc(activitiesCol(uid), act.id));
  await batch.commit();
  patchCache(act.id, null);
}

export async function getSettings(uid: string): Promise<Settings> {
  const s = await getDoc(settingsDoc(uid));
  return (s.data() as Settings | undefined) ?? {};
}

export async function saveSettings(uid: string, settings: Settings) {
  await setDoc(settingsDoc(uid), settings, { merge: true });
}

/** Verifica che l'utente sia il proprietario (le regole negano tutto agli altri). */
export async function checkAccess(uid: string): Promise<'ok' | 'denied'> {
  try {
    await getDocsFromServer(query(activitiesCol(uid), limit(1)));
    return 'ok';
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'permission-denied') return 'denied';
    // offline o altro errore temporaneo: lasciamo entrare, la cache locale è comunque solo sua
    return 'ok';
  }
}


/** Salva l'indice delle celle di un'uscita importata prima che esistesse. */
export async function saveActivityCells(uid: string, id: string, cells: number[]) {
  await updateDoc(doc(activitiesCol(uid), id), { cells });
  patchCache(id, { cells });
}

/** Aggiorna alcuni campi di un'uscita (ricalcoli). */
export async function updateActivity(uid: string, id: string, fields: Partial<Activity>) {
  await updateDoc(doc(activitiesCol(uid), id), fields as Record<string, unknown>);
  patchCache(id, fields);
}
