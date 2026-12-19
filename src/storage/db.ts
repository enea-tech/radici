// Il magazzino del browser (IndexedDB): i beat salvati e il lavoro in corso. Niente server, niente account.
// Quello che si legge passa sempre da parseProject: un dato rovinato non deve bloccare l'app.
import type { Project } from '../core/project'
import { parseProject } from '../core/projectFile'
import { SOUND_IDS } from '../data/sounds'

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

const BEATS = 'beats'
const STATO = 'stato'
const WORK_KEY = 'lavoro'

let opening: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('radici', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(BEATS, { keyPath: 'id' })
      request.result.createObjectStore(STATO)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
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
    return { id: r.id, updatedAt: r.updatedAt, project: parseProject(r.project, SOUND_IDS) }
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

export async function loadWork(): Promise<Work | null> {
  const raw = (await run<unknown>(STATO, 'readonly', (s) => s.get(WORK_KEY))) as Partial<Work> | undefined
  if (!raw) return null
  try {
    return {
      project: parseProject(raw.project, SOUND_IDS),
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

/** Chiede al browser di non cancellare i dati quando manca spazio (iPhone e Chrome possono dire di no) */
export function askPersistence() {
  void navigator.storage?.persist?.().catch(() => false)
}

/** Un nome unico per ogni beat salvato */
export const newId = () =>
  typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
