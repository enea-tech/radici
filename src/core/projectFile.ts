// Il beat che arriva da fuori (un file, il magazzino dell'app) va controllato prima di usarlo.
import {
  BPM_DEFAULT,
  clamp,
  createProject,
  DEFAULT_SETTINGS,
  DEFAULT_SOUNDS,
  emptyTrack,
  NAME_MAX,
  SCHEMA_VERSION,
  SETTING_LIMITS,
  setBpm,
  setSwing,
  STEP_COUNT,
  TRACK_IDS,
  type DrumTrack,
  type NumericSetting,
  type Project,
  type Roll,
  type SoundSettings,
  type TrackId,
  type Velocity,
} from './project'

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

function readTrack(raw: Record<string, unknown>, id: TrackId, knownSounds: ReadonlySet<string>): DrumTrack {
  const steps = readRow(raw.steps, id, 0, 3, 0) as Velocity[]
  // uno step spento non tiene la raffica, come in setVelocity
  const rolls = readRow(raw.rolls, id, 1, 4, 1).map((r, i) => (steps[i] ? r : 1)) as Roll[]
  return {
    id,
    sound: typeof raw.sound === 'string' && knownSounds.has(raw.sound) ? raw.sound : DEFAULT_SOUNDS[id],
    settings: readSettings(raw.settings),
    volume: clamp(num(raw.volume, 0.8), 0, 1),
    mute: raw.mute === true,
    solo: raw.solo === true,
    steps,
    rolls,
  }
}

/**
 * Trasforma quello che arriva da fuori in un progetto valido della versione attuale.
 * La forma deve essere giusta; i numeri fuori misura tornano nei limiti e i suoni
 * sconosciuti diventano quelli di base. I file della versione 1 (Fase 1) partono con le manopole neutre.
 */
export function parseProject(data: unknown, knownSounds: ReadonlySet<string>): Project {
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
    return raw ? readTrack(raw, id, knownSounds) : emptyTrack(id)
  })

  const base = createProject()
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, NAME_MAX) : 'Beat senza nome'
  const kit = typeof data.kit === 'string' ? data.kit : base.kit
  const project: Project = { ...base, name, kit, drums: { steps: STEP_COUNT, tracks } }
  return setSwing(setBpm(project, num(data.bpm, BPM_DEFAULT)), num(data.swing, 0))
}

/** Il testo del file: JSON con gli a capo, leggibile anche da una persona (o da Claude) */
export const projectToText = (project: Project) => JSON.stringify(project, null, 2)
