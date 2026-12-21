// Il beat che arriva da fuori (un file, il magazzino dell'app) va controllato prima di usarlo.
import { parseChord, ROOTS, SCALE_IDS, type Key } from './music'
import { addNote } from './parts'
import {
  BAR_OPTIONS,
  BPM_DEFAULT,
  clamp,
  createProject,
  DEFAULT_SETTINGS,
  DEFAULT_KEY,
  DEFAULT_RHYTHM,
  DEFAULT_SOUNDS,
  emptyChannel,
  emptyTrack,
  INSTRUMENT_SOUNDS,
  NAME_MAX,
  readMix,
  SCHEMA_VERSION,
  SETTING_LIMITS,
  setBpm,
  setSwing,
  STEP_COUNT,
  TRACK_IDS,
  type Bars,
  type Channel,
  type ChordTrack,
  type DrumTrack,
  type InstrumentId,
  type NoteTrack,
  type NoteTrackId,
  type NumericSetting,
  type Project,
  type Roll,
  type SoundSettings,
  type TrackId,
  type Velocity,
} from './project'

/** I nomi che un file può usare: suoni per famiglia e ritmi degli accordi */
export interface Catalog {
  drums: ReadonlySet<string>
  bass: ReadonlySet<string>
  chords: ReadonlySet<string>
  lead: ReadonlySet<string>
  rhythms: ReadonlySet<string>
}

/** Errore con un messaggio da mostrare così com'è */
export class ProjectFileError extends Error {}

const NON_RADICI = 'Questo file non è un beat di Radici.'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

function readRow(v: unknown, track: TrackId, min: number, max: number, empty: number): number[] {
  if (!Array.isArray(v) || v.length !== STEP_COUNT) {
    throw new ProjectFileError(`Il file è rovinato: la traccia ${track} non ha ${STEP_COUNT} step.`)
  }
  return v.map((x) => clamp(Math.round(num(x, empty)), min, max))
}

function readSettings(v: unknown): SoundSettings {
  const raw = isObject(v) ? v : {}
  const settings = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(SETTING_LIMITS) as NumericSetting[]) {
    const { min, max } = SETTING_LIMITS[key]
    settings[key] = clamp(Math.round(num(raw[key], DEFAULT_SETTINGS[key])), min, max)
  }
  settings.filter = raw.filter === 'highpass' ? 'highpass' : 'lowpass'
  settings.reverse = raw.reverse === true
  return settings
}

function readChannel(raw: Record<string, unknown>, fallbackSound: string, knownSounds: ReadonlySet<string>): Channel {
  return {
    sound: typeof raw.sound === 'string' && knownSounds.has(raw.sound) ? raw.sound : fallbackSound,
    settings: readSettings(raw.settings),
    volume: clamp(num(raw.volume, 0.8), 0, 1),
    mute: raw.mute === true,
    solo: raw.solo === true,
  }
}

function readTrack(raw: Record<string, unknown>, id: TrackId, knownSounds: ReadonlySet<string>): DrumTrack {
  const steps = readRow(raw.steps, id, 0, 3, 0) as Velocity[]
  // uno step spento non tiene la raffica, come in setVelocity
  const rolls = readRow(raw.rolls, id, 1, 4, 1).map((r, i) => (steps[i] ? r : 1)) as Roll[]
  return { id, ...readChannel(raw, DEFAULT_SOUNDS[id], knownSounds), steps, rolls }
}

function readKey(v: unknown): Key {
  const raw = isObject(v) ? v : {}
  const root = ROOTS.find((r) => r === raw.root) ?? DEFAULT_KEY.root
  const scale = SCALE_IDS.find((s) => s === raw.scale) ?? DEFAULT_KEY.scale
  return { root, scale }
}

const instrument = (v: unknown, id: InstrumentId, known: ReadonlySet<string>) =>
  isObject(v) ? readChannel(v, INSTRUMENT_SOUNDS[id], known) : emptyChannel(id)

/** Le note passano da addNote, una alla volta: così valgono le stesse regole di quando le metti a mano */
function readNotes(v: unknown, project: Project, track: NoteTrackId, known: ReadonlySet<string>): NoteTrack {
  const raw = isObject(v) ? v : {}
  let withNotes: Project = { ...project, [track]: { ...instrument(v, track, known), notes: [] } }
  for (const n of Array.isArray(raw.notes) ? raw.notes.filter(isObject) : []) {
    const velocity = clamp(Math.round(num(n.velocity, 3)), 1, 3) as 1 | 2 | 3
    const note = { pitch: String(n.pitch), start: num(n.start, -1), length: num(n.length, 1), velocity, glide: n.glide === true }
    try {
      withNotes = addNote(withNotes, note, track)
    } catch {
      // una nota fuori portata o fuori dal giro si scarta: le altre restano
    }
  }
  return withNotes[track]
}

function readChords(v: unknown, bars: Bars, catalog: Catalog): ChordTrack {
  const raw = isObject(v) ? v : {}
  const slots = Array.from({ length: bars * 2 }, (_, i) => {
    const c = Array.isArray(raw.slots) ? raw.slots[i] : null
    return typeof c === 'string' && parseChord(c) ? c : null
  })
  const rhythm = typeof raw.rhythm === 'string' && catalog.rhythms.has(raw.rhythm) ? raw.rhythm : DEFAULT_RHYTHM
  return { ...instrument(v, 'chords', catalog.chords), slots, rhythm }
}

/**
 * Trasforma quello che arriva da fuori in un progetto valido della versione attuale.
 * La forma deve essere giusta; i numeri fuori misura tornano nei limiti e i suoni
 * sconosciuti diventano quelli di base. I file della versione 1 (Fase 1) partono con le manopole neutre,
 * quelli della 1 e della 2 con basso e accordi vuoti in La minore, quelli fino alla 3 senza melodia,
 * quelli fino alla 4 con il mix di partenza e l'EQ piatto.
 */
export function parseProject(data: unknown, catalog: Catalog): Project {
  if (!isObject(data) || !isObject(data.drums) || !Array.isArray(data.drums.tracks)) throw new ProjectFileError(NON_RADICI)
  const version = data.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new ProjectFileError(NON_RADICI)
  if (version > SCHEMA_VERSION) {
    throw new ProjectFileError('Questo beat viene da una versione più nuova di Radici: aggiorna l’app e riprova.')
  }

  const rawTracks = data.drums.tracks.filter(isObject)
  if (!rawTracks.some((t) => (TRACK_IDS as readonly unknown[]).includes(t.id))) throw new ProjectFileError(NON_RADICI)
  const tracks = TRACK_IDS.map((id) => {
    const raw = rawTracks.find((t) => t.id === id)
    return raw ? readTrack(raw, id, catalog.drums) : emptyTrack(id)
  })

  const base = createProject()
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, NAME_MAX) : 'Beat senza nome'
  const kit = typeof data.kit === 'string' ? data.kit : base.kit
  const bars = BAR_OPTIONS.find((b) => b === data.bars) ?? 1
  const project: Project = { ...base, name, kit, key: readKey(data.key), bars, drums: { steps: STEP_COUNT, tracks } }
  const full: Project = {
    ...project,
    bass: readNotes(data.bass, project, 'bass', catalog.bass),
    chords: readChords(data.chords, bars, catalog),
    lead: readNotes(data.lead, project, 'lead', catalog.lead),
    mix: readMix(data.mix),
  }
  return setSwing(setBpm(full, num(data.bpm, BPM_DEFAULT)), num(data.swing, 0))
}

/** Il testo del file: JSON con gli a capo, leggibile anche da una persona (o da Claude) */
export const projectToText = (project: Project) => JSON.stringify(project, null, 2)
