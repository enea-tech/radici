// Il magazzino del browser (IndexedDB): i beat salvati, le loro versioni, il lavoro in corso e i suoni del sampler. Niente server, niente account.
// Quello che si legge passa sempre da parseProject: un dato rovinato non deve bloccare l'app.
import type { Project } from '../core/project'
import { parseProject } from '../core/projectFile'
import { CATALOG } from '../data/sounds'

export interface SavedBeat {
  id: string
  project: Project
  /** millisecondi dal 1970, per ordinare e mostrare la data */
  updatedAt: number
}

/** Quello che serve per ritrovare il lavoro dopo aver chiuso l'app */
export interface Work {
  project: Project
  savedId: string | null
  dirty: boolean
  grooveId: string
}

/** Un suono del sampler: il file com'era (m4a, mp3, wav, la registrazione del microfono) */
export interface StoredSample {
  id: string
  name: string
  /** tipo del file, es. audio/mp4 */
  type: string
  data: ArrayBuffer
}

/** Una versione di un beat salvato: nasce a ogni Salva e a ogni import da Claude */
export interface Version {
  id: number
  beatId: string
  savedAt: number
  /** 'Salvato', 'Prima di Claude', 'Da Claude' */
  tipo: string
  project: Project
}

/** le versioni tenute per ogni beat: le più vecchie se ne vanno */
export const VERSIONS_MAX = 50

const BEATS = 'beats'
const STATO = 'stato'
const CAMPIONI = 'campioni'
const VERSIONI = 'versioni'
const WORK_KEY = 'lavoro'

let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    // versione 2: arriva il magazzino dei suoni del sampler; versione 3: le versioni dei beat. Il resto resta dove sta
    const request = indexedDB.open('radici', 3)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(BEATS)) db.createObjectStore(BEATS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STATO)) db.createObjectStore(STATO)
      if (!db.objectStoreNames.contains(CAMPIONI)) db.createObjectStore(CAMPIONI, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(VERSIONI)) db.createObjectStore(VERSIONI, { keyPath: 'id', autoIncrement: true }).createIndex('beat', 'beatId')
    }
    request.onsuccess = () => {
      // una versione più nuova dell'app aperta in un'altra scheda: questa lascia il posto
      request.result.onversionchange = () => {
        request.result.close()
        opening = null
      }
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    // un'altra scheda con la Radici vecchia tiene il magazzino aperto: meglio un errore che un'attesa infinita
    request.onblocked = () => reject(new Error('Chiudi le altre schede di Radici: il magazzino si sta aggiornando'))
  }).catch((error) => {
    opening = null
    throw error
  })
  return opening
}

async function run<T>(store: string, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const request = action(tx.objectStore(store))
    // si risponde a transazione chiusa: solo allora il dato è davvero scritto
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('Salvataggio annullato dal browser'))
  })
}

function readBeat(raw: unknown): SavedBeat | null {
  const r = raw as Partial<SavedBeat> | undefined
  if (!r || typeof r.id !== 'string' || typeof r.updatedAt !== 'number') return null
  try {
    return { id: r.id, updatedAt: r.updatedAt, project: parseProject(r.project, CATALOG) }
  } catch {
    return null
  }
}

/** I beat salvati, dal più recente */
export async function listBeats(): Promise<SavedBeat[]> {
  const all = await run<unknown[]>(BEATS, 'readonly', (s) => s.getAll())
  return all
    .map(readBeat)
    .filter((b): b is SavedBeat => b !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getBeat(id: string): Promise<SavedBeat | null> {
  return readBeat(await run<unknown>(BEATS, 'readonly', (s) => s.get(id)))
}

export async function putBeat(beat: SavedBeat): Promise<void> {
  await run(BEATS, 'readwrite', (s) => s.put(beat))
}

export async function deleteBeat(id: string): Promise<void> {
  await run(BEATS, 'readwrite', (s) => s.delete(id))
}

type RawVersion = Omit<Version, 'project'> & { project: unknown }

/** Le versioni di un beat così come sono nel magazzino, dalla più nuova */
async function rawVersions(beatId: string): Promise<RawVersion[]> {
  const all = await run<RawVersion[]>(VERSIONI, 'readonly', (s) => s.index('beat').getAll(beatId))
  return all.sort((a, b) => b.id - a.id)
}

/** Più scritture nella stessa transazione: o tutte o nessuna, e due transazioni sullo stesso magazzino vanno in fila */
async function inTx(store: string, action: (s: IDBObjectStore) => void): Promise<void> {
  const db = await openDb()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite')
    action(tx.objectStore(store))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('Salvataggio annullato dal browser'))
  })
}

/** Aggiunge una versione, se è diversa dall'ultima, e tiene solo le più recenti (due Salva veloci non fanno doppioni) */
export async function addVersion(beatId: string, project: Project, tipo: string): Promise<void> {
  await inTx(VERSIONI, (s) => {
    const read = s.index('beat').getAll(beatId)
    read.onsuccess = () => {
      const old = (read.result as RawVersion[]).sort((a, b) => b.id - a.id)
      if (old[0] && JSON.stringify(old[0].project) === JSON.stringify(project)) return
      s.add({ beatId, savedAt: Date.now(), tipo, project })
      for (const v of old.slice(VERSIONS_MAX - 1)) s.delete(v.id)
    }
  })
}

/** Le versioni di un beat, dalla più nuova; una rovinata si salta */
export async function listVersions(beatId: string): Promise<Version[]> {
  const out: Version[] = []
  for (const v of await rawVersions(beatId)) {
    try {
      out.push({ ...v, project: parseProject(v.project, CATALOG) })
    } catch {
      // una versione rovinata non blocca le altre
    }
  }
  return out
}

export async function deleteVersions(beatId: string): Promise<void> {
  await inTx(VERSIONI, (s) => {
    const keys = s.index('beat').getAllKeys(beatId)
    keys.onsuccess = () => keys.result.forEach((key) => s.delete(key))
  })
}

export async function loadWork(): Promise<Work | null> {
  const raw = (await run<unknown>(STATO, 'readonly', (s) => s.get(WORK_KEY))) as Partial<Work> | undefined
  if (!raw) return null
  try {
    return {
      project: parseProject(raw.project, CATALOG),
      savedId: typeof raw.savedId === 'string' ? raw.savedId : null,
      dirty: raw.dirty === true,
      grooveId: typeof raw.grooveId === 'string' ? raw.grooveId : '',
    }
  } catch {
    return null
  }
}

export async function saveWork(work: Work): Promise<void> {
  await run(STATO, 'readwrite', (s) => s.put(work, WORK_KEY))
}

export async function getSample(id: string): Promise<StoredSample | null> {
  const r = (await run<unknown>(CAMPIONI, 'readonly', (s) => s.get(id))) as Partial<StoredSample> | undefined
  if (!r || typeof r.id !== 'string' || !(r.data instanceof ArrayBuffer)) return null
  return { id: r.id, name: typeof r.name === 'string' ? r.name : 'Suono', type: typeof r.type === 'string' ? r.type : '', data: r.data }
}

export async function putSample(sample: StoredSample): Promise<void> {
  await run(CAMPIONI, 'readwrite', (s) => s.put(sample))
}

/** Chiede al browser di non cancellare i dati quando manca spazio (iPhone e Chrome possono dire di no) */
export function askPersistence() {
  void navigator.storage?.persist?.().catch(() => false)
}

/** Un nome unico per ogni beat salvato */
export const newId = () =>
  typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
