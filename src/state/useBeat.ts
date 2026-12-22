// Lo stato dell'app in un posto solo: il beat, il salvataggio e cosa sta facendo l'audio.
import { create } from 'zustand'
import { emptyHistory, redo, remember, undo, type History } from '../core/history'
import { applyGroove, createProject, setName, type PatternId, type Project } from '../core/project'
import { openPattern } from '../core/song'
import { GROOVES, START_GROOVE_ID } from '../data/grooves'
import { mandaBeat, togliBeat } from '../online/online'
import { addVersion, askPersistence, deleteBeat, deleteVersions, getBeat, loadWork, newId, putBeat, saveWork, type SavedBeat } from '../storage/db'

export type AudioStatus = 'spento' | 'carica' | 'suona' | 'errore' | 'nonSupportato'
/** Registra il mix: spento, sta registrando, sta preparando il WAV, WAV pronto, non riuscito */
export type MixRecStatus = 'spento' | 'registra' | 'prepara' | 'pronto' | 'errore'

interface BeatState {
  project: Project
  /** il groove da cui è partito il beat; '' se nessuno */
  grooveId: string
  /** il beat corrispondente in "I miei beat"; null se non è mai stato salvato */
  savedId: string | null
  /** ci sono modifiche non salvate che andrebbero perse */
  dirty: boolean
  audio: AudioStatus
  /** step che si sente adesso, -1 da fermo */
  playhead: number
  /** il tasto Registra: quello che si suona sulla tastiera finisce nel piano roll */
  recording: boolean
  /** il filtro a mano della vista Dub, da -100 a 100: è un gesto dal vivo, non si salva nel beat */
  handFilter: number
  mixRec: MixRecStatus
  /** il WAV di Registra il mix, pronto da salvare o condividere */
  mixWav: Blob | null
  /** le versioni di prima e di dopo, per Annulla e Ripeti; non si salvano */
  history: History<Project>
  /** Play ripete il pattern aperto o suona tutta la canzone */
  playMode: 'pattern' | 'canzone'
  /** il blocco della canzone che si sente adesso, -1 se non suona la canzone */
  songBlock: number
  /** l'esempio della modalità Impara che suona al posto del beat (il beat non cambia); null se nessuno */
  esempio: string | null
  /**
   * Ogni modifica passa da una funzione di src/core. group unisce in un passo solo di Annulla
   * le modifiche dello stesso gesto (una manopola girata, un cursore trascinato)
   */
  edit: (change: (p: Project) => Project, group?: string) => void
  undo: () => void
  redo: () => void
  /** apre un altro pattern: non è una modifica da annullare */
  showPattern: (id: PatternId) => void
  chooseGroove: (id: string) => void
  newBeat: () => void
  /** salva sopra il beat già salvato (se non lo è, serve saveAs) e ne tiene una versione con questo tipo */
  save: (tipo?: string) => Promise<void>
  saveAs: (name: string, tipo?: string) => Promise<void>
  /**
   * La versione di Claude: tiene com'era il beat ("Prima di Claude"), la mette al suo posto con Annulla e la salva ("Da Claude").
   * Un beat mai salvato prende prima il nome. Nome e nota per Claude restano quelli dell'utente
   */
  /** usa la versione di Claude; false = è sullo schermo ma il salvataggio non è riuscito */
  importVersion: (project: Project, name?: string) => Promise<boolean>
  /** rimette una versione vecchia come modifica (con Annulla): con Salva diventa una versione nuova */
  restoreVersion: (project: Project) => void
  openBeat: (beat: SavedBeat) => void
  /** un progetto arrivato da un file: non è ancora tra i beat salvati */
  openProject: (project: Project) => void
  renameBeat: (id: string, name: string) => Promise<void>
  duplicateBeat: (id: string) => Promise<void>
  removeBeat: (id: string) => Promise<void>
}

const startGroove = GROOVES.find((g) => g.id === START_GROOVE_ID) ?? GROOVES[0]

export const useBeat = create<BeatState>()((set, get) => ({
  project: applyGroove(createProject(), startGroove),
  grooveId: startGroove.id,
  savedId: null,
  dirty: false,
  audio: 'spento',
  playhead: -1,
  recording: false,
  handFilter: 0,
  mixRec: 'spento',
  mixWav: null,
  history: emptyHistory(),
  playMode: 'pattern',
  songBlock: -1,
  esempio: null,
  edit: (change, group) =>
    set((s) => {
      const project = change(s.project)
      if (project === s.project) return {}
      return { project, dirty: true, history: remember(s.history, s.project, group, Date.now()) }
    }),
  undo: () =>
    set((s) => {
      const back = undo(s.history, s.project)
      return back ? { project: back.value, history: back.history, dirty: true } : {}
    }),
  redo: () =>
    set((s) => {
      const again = redo(s.history, s.project)
      return again ? { project: again.value, history: again.history, dirty: true } : {}
    }),
  showPattern: (id) => set((s) => ({ project: openPattern(s.project, id) })),
  chooseGroove: (id) => {
    const groove = GROOVES.find((g) => g.id === id)
    // su un beat mai salvato un groove non è lavoro da perdere; su un beat salvato è una modifica
    if (groove)
      set((s) => ({
        project: applyGroove(s.project, groove),
        grooveId: id,
        dirty: s.savedId !== null,
        history: remember(s.history, s.project, undefined, Date.now()),
      }))
  },
  newBeat: () => set({ project: createProject(), grooveId: '', savedId: null, dirty: false, history: emptyHistory() }),
  save: async (tipo = 'Salvato') => {
    const { project, savedId } = get()
    if (!savedId) throw new Error('Il beat non ha ancora un nome')
    const beat = { id: savedId, project, updatedAt: Date.now() }
    await putBeat(beat)
    mandaBeat(beat)
    await keepVersion(savedId, project, tipo)
    // se nel frattempo è cambiato qualcosa, quelle modifiche restano da salvare
    set((s) => ({ dirty: s.project !== project }))
    askPersistence()
  },
  saveAs: async (name, tipo = 'Salvato') => {
    const before = get().project
    const project = setName(before, name)
    const id = newId()
    const beat = { id, project, updatedAt: Date.now() }
    await putBeat(beat)
    mandaBeat(beat)
    await keepVersion(id, project, tipo)
    set((s) =>
      s.project === before
        ? { project, savedId: id, dirty: false }
        : { project: setName(s.project, name), savedId: id, dirty: true },
    )
    askPersistence()
  },
  importVersion: async (incoming, name) => {
    if (!get().savedId) await get().saveAs(name ?? get().project.name, 'Prima di Claude')
    // la versione di prima deve esserci davvero: se il magazzino non la scrive, Claude non entra
    await addVersion(get().savedId!, get().project, 'Prima di Claude')
    const now = get().project
    get().edit(() => ({ ...incoming, name: now.name, note: now.note }))
    try {
      await get().save('Da Claude')
      return true
    } catch (error) {
      console.error(error)
      return false
    }
  },
  restoreVersion: (version) => {
    const now = get().project
    get().edit(() => ({ ...version, name: now.name, note: now.note }))
  },
  openBeat: (beat) => set({ project: beat.project, grooveId: '', savedId: beat.id, dirty: false, history: emptyHistory() }),
  openProject: (project) => set({ project, grooveId: '', savedId: null, dirty: true, history: emptyHistory() }),
  renameBeat: async (id, name) => {
    const beat = await getBeat(id)
    if (!beat) return
    const rinominato = { ...beat, project: setName(beat.project, name) }
    await putBeat(rinominato)
    mandaBeat(rinominato)
    if (get().savedId === id) set((s) => ({ project: setName(s.project, name) }))
  },
  duplicateBeat: async (id) => {
    const beat = await getBeat(id)
    if (!beat) return
    const copia = { id: newId(), project: setName(beat.project, `${beat.project.name} (copia)`), updatedAt: Date.now() }
    await putBeat(copia)
    mandaBeat(copia)
  },
  removeBeat: async (id) => {
    await deleteBeat(id)
    togliBeat(id)
    await deleteVersions(id).catch((error) => console.warn('Versioni non cancellate:', error))
    // il beat aperto resta sullo schermo, ma non è più salvato da nessuna parte
    if (get().savedId === id) set({ savedId: null, dirty: true })
  },
}))

/** Se la versione non si scrive, il beat resta salvato lo stesso: l'errore va solo nel registro */
const keepVersion = (id: string, project: Project, tipo: string) =>
  addVersion(id, project, tipo).catch((error) => console.warn('Versione non salvata:', error))

const withTimeout = <T>(promise: Promise<T>, ms: number) =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Il magazzino del browser non risponde')), ms)),
  ])

function startAutosave() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => {
    clearTimeout(timer)
    timer = undefined
    const { project, savedId, dirty, grooveId } = useBeat.getState()
    saveWork({ project, savedId, dirty, grooveId }).catch((error) => console.warn('Lavoro in corso non salvato:', error))
  }
  useBeat.subscribe((s, prev) => {
    if (s.project === prev.project && s.savedId === prev.savedId && s.dirty === prev.dirty && s.grooveId === prev.grooveId) return
    clearTimeout(timer)
    timer = setTimeout(write, 400)
  })
  // iOS può chiudere un'app in secondo piano senza avvisare: quando la pagina si nasconde si scrive subito
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) write()
  })
}

/**
 * All'avvio riprende il lavoro lasciato a metà, poi lo salva da solo a ogni modifica.
 * Non fallisce mai: senza magazzino (o se non risponde) si parte dal groove di base.
 */
export async function restoreWork(): Promise<void> {
  const loading = loadWork()
  try {
    // alcuni iPhone a volte non rispondono al primo avvio: dopo 1,5 s si parte lo stesso
    const work = await withTimeout(loading, 1500)
    if (work) useBeat.setState(work)
    startAutosave()
  } catch (error) {
    console.warn('Lavoro in corso non ripreso subito:', error)
    // il salvataggio automatico parte solo quando il magazzino ha risposto, se no scriverebbe sopra il lavoro non ancora letto
    const start = useBeat.getState().project
    loading
      .then((work) => {
        if (work && useBeat.getState().project === start) useBeat.setState(work) // arrivato tardi, ma nessuno ha toccato niente
      })
      .catch(() => undefined)
      .finally(startAutosave)
  }
}
