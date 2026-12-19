// Il beat come dati: schema JSON versionato e funzioni che lo modificano.
// Ogni funzione restituisce un progetto nuovo e non tocca quello vecchio.

export const SCHEMA_VERSION = 2
export const STEP_COUNT = 16
export const BPM_MIN = 60
export const BPM_MAX = 160
export const BPM_DEFAULT = 90
export const NAME_MAX = 60

export const TRACK_IDS = ['kick', 'snare', 'rimshot', 'clap', 'closedHat', 'openHat', 'shaker', 'perc'] as const
export type TrackId = (typeof TRACK_IDS)[number]

/** Forza del colpo: 0 = vuoto, 1 = piano, 2 = medio, 3 = forte */
export type Velocity = 0 | 1 | 2 | 3
/** Colpi a raffica dentro lo stesso step (trap rolls) */
export type Roll = 1 | 2 | 3 | 4

/** Le manopole di un suono, numeri interi. Le prime sei sono quelle semplici, le altre stanno in "Avanzate". */
export interface SoundSettings {
  /** semitoni, da -12 a +12 */
  pitch: number
  /** 0-100: quanto dura il suono; 100 = fino alla fine */
  length: number
  /** 0-100: posizione del filtro; più alto = più brillante */
  tone: number
  /** 0-100: saturazione, da pulito a sporco */
  drive: number
  /** 0-100: mandata al riverbero */
  reverb: number
  /** 0-100: mandata all'eco */
  echo: number
  /** 0-100: quanto ci mette il suono a salire */
  attack: number
  /** 0-100: quanto ci mette a spegnersi quando finisce */
  release: number
  /** 0-100: picco del filtro attorno al taglio */
  resonance: number
  /** da -100 (sinistra) a 100 (destra) */
  pan: number
  filter: 'lowpass' | 'highpass'
  /** il campione suona dalla fine all'inizio */
  reverse: boolean
}

export type NumericSetting = Exclude<keyof SoundSettings, 'filter' | 'reverse'>

export const SETTING_LIMITS: Record<NumericSetting, { min: number; max: number }> = {
  pitch: { min: -12, max: 12 },
  length: { min: 0, max: 100 },
  tone: { min: 0, max: 100 },
  drive: { min: 0, max: 100 },
  reverb: { min: 0, max: 100 },
  echo: { min: 0, max: 100 },
  attack: { min: 0, max: 100 },
  release: { min: 0, max: 100 },
  resonance: { min: 0, max: 100 },
  pan: { min: -100, max: 100 },
}

export const DEFAULT_SETTINGS: SoundSettings = {
  pitch: 0,
  length: 100,
  tone: 100,
  drive: 0,
  reverb: 0,
  echo: 0,
  attack: 0,
  release: 25,
  resonance: 0,
  pan: 0,
  filter: 'lowpass',
  reverse: false,
}

export interface DrumTrack {
  id: TrackId
  sound: string
  settings: SoundSettings
  /** 0-1 */
  volume: number
  mute: boolean
  solo: boolean
  steps: Velocity[]
  rolls: Roll[]
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION
  name: string
  bpm: number
  /** 0-100 */
  swing: number
  /** il kit di partenza: "Ripristina" riporta i suoni a questo */
  kit: string
  drums: { steps: typeof STEP_COUNT; tracks: DrumTrack[] }
}

/** Un kit: il suono e le manopole di ogni traccia */
export interface Kit {
  id: string
  name: string
  style: string
  sounds: Record<TrackId, string>
  /** solo le manopole diverse da DEFAULT_SETTINGS */
  settings?: Partial<Record<TrackId, Partial<SoundSettings>>>
}

/** Un groove pronto: il suo kit e le griglie scritte come testo, una cifra per step ('3...2...') */
export interface Groove {
  id: string
  name: string
  style: string
  bpm: number
  swing: number
  description: string
  kit: Kit
  steps: Partial<Record<TrackId, string>>
  rolls?: Partial<Record<TrackId, string>>
}

export const DEFAULT_SOUNDS: Record<TrackId, string> = {
  kick: '808-kick-media',
  snare: '808-snare-secca',
  rimshot: '808-rimshot',
  clap: '808-clap',
  closedHat: '808-hat-chiuso',
  openHat: '808-hat-aperto-corto',
  shaker: '808-maracas',
  perc: '808-conga',
}

/** Il kit di un beat nuovo: i suoni di base, manopole a zero */
export const DEFAULT_KIT_ID = '808'

export const DEFAULT_VOLUME = 0.8

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function emptyTrack(id: TrackId): DrumTrack {
  return {
    id,
    sound: DEFAULT_SOUNDS[id],
    settings: DEFAULT_SETTINGS,
    volume: DEFAULT_VOLUME,
    mute: false,
    solo: false,
    steps: Array<Velocity>(STEP_COUNT).fill(0),
    rolls: Array<Roll>(STEP_COUNT).fill(1),
  }
}

export function createProject(): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    name: 'Il mio beat',
    bpm: BPM_DEFAULT,
    swing: 0,
    kit: DEFAULT_KIT_ID,
    drums: { steps: STEP_COUNT, tracks: TRACK_IDS.map(emptyTrack) },
  }
}

export function getTrack(project: Project, id: TrackId): DrumTrack {
  const track = project.drums.tracks.find((t) => t.id === id)
  if (!track) throw new Error(`Traccia inesistente: ${id}`)
  return track
}

function updateTrack(project: Project, id: TrackId, change: (t: DrumTrack) => Partial<DrumTrack>): Project {
  getTrack(project, id)
  return {
    ...project,
    drums: {
      ...project.drums,
      tracks: project.drums.tracks.map((t) => (t.id === id ? { ...t, ...change(t) } : t)),
    },
  }
}

function checkStep(step: number) {
  if (!Number.isInteger(step) || step < 0 || step >= STEP_COUNT) throw new Error(`Step fuori griglia: ${step}`)
}

const replaceAt = <T>(list: T[], index: number, value: T) => list.map((v, i) => (i === index ? value : v))

/** Tocco breve: acceso (forte) o spento */
export function toggleStep(project: Project, id: TrackId, step: number): Project {
  const on = getTrack(project, id).steps[step] > 0
  return setVelocity(project, id, step, on ? 0 : 3)
}

export function setVelocity(project: Project, id: TrackId, step: number, velocity: Velocity): Project {
  checkStep(step)
  return updateTrack(project, id, (t) => ({
    steps: replaceAt(t.steps, step, velocity),
    // uno step spento non tiene la raffica
    rolls: velocity === 0 ? replaceAt(t.rolls, step, 1 as Roll) : t.rolls,
  }))
}

/** Sceglie la raffica; se lo step era spento lo accende a forte */
export function setRoll(project: Project, id: TrackId, step: number, roll: Roll): Project {
  checkStep(step)
  return updateTrack(project, id, (t) => ({
    steps: t.steps[step] === 0 ? replaceAt(t.steps, step, 3 as Velocity) : t.steps,
    rolls: replaceAt(t.rolls, step, roll),
  }))
}

export function setBpm(project: Project, bpm: number): Project {
  if (!Number.isFinite(bpm)) return project
  return { ...project, bpm: clamp(Math.round(bpm), BPM_MIN, BPM_MAX) }
}

export function setSwing(project: Project, swing: number): Project {
  if (!Number.isFinite(swing)) return project
  return { ...project, swing: clamp(Math.round(swing), 0, 100) }
}

export function setTrackVolume(project: Project, id: TrackId, volume: number): Project {
  if (!Number.isFinite(volume)) return project
  return updateTrack(project, id, () => ({ volume: clamp(volume, 0, 1) }))
}

export function toggleMute(project: Project, id: TrackId): Project {
  return updateTrack(project, id, (t) => ({ mute: !t.mute }))
}

export function toggleSolo(project: Project, id: TrackId): Project {
  return updateTrack(project, id, (t) => ({ solo: !t.solo }))
}

/** Cambia il suono e tiene le manopole, come cambiare campione su un canale di FL Studio */
export function setTrackSound(project: Project, id: TrackId, sound: string): Project {
  return updateTrack(project, id, () => ({ sound }))
}

export function setName(project: Project, name: string): Project {
  const clean = name.trim().slice(0, NAME_MAX)
  return clean ? { ...project, name: clean } : project
}

export function setSoundSetting(project: Project, id: TrackId, key: NumericSetting, value: number): Project {
  if (!Number.isFinite(value)) return project
  const { min, max } = SETTING_LIMITS[key]
  return updateTrack(project, id, (t) => ({ settings: { ...t.settings, [key]: clamp(Math.round(value), min, max) } }))
}

/** Passa-basso o passa-alto; il filtro riparte aperto, così il suono non sparisce */
export function setFilterType(project: Project, id: TrackId, filter: SoundSettings['filter']): Project {
  return updateTrack(project, id, (t) => ({ settings: { ...t.settings, filter, tone: filter === 'lowpass' ? 100 : 0 } }))
}

export function toggleReverse(project: Project, id: TrackId): Project {
  return updateTrack(project, id, (t) => ({ settings: { ...t.settings, reverse: !t.settings.reverse } }))
}

export const kitSettings = (kit: Kit, id: TrackId): SoundSettings => ({ ...DEFAULT_SETTINGS, ...kit.settings?.[id] })

/** Mette suoni e manopole del kit su tutte le tracce; ritmo e mix restano */
export function applyKit(project: Project, kit: Kit): Project {
  return {
    ...project,
    kit: kit.id,
    drums: {
      ...project.drums,
      tracks: project.drums.tracks.map((t) => ({ ...t, sound: kit.sounds[t.id], settings: kitSettings(kit, t.id) })),
    },
  }
}

/** true se qualche traccia ha un suono o una manopola diversi dal kit: cambiando kit si perderebbero */
export function isKitCustomized(project: Project, kit: Kit): boolean {
  return project.drums.tracks.some((t) => {
    const base = kitSettings(kit, t.id)
    return t.sound !== kit.sounds[t.id] || (Object.keys(base) as (keyof SoundSettings)[]).some((k) => t.settings[k] !== base[k])
  })
}

/** Riporta suono e manopole di una traccia a quelli del kit */
export function resetSound(project: Project, id: TrackId, kit: Kit): Project {
  return updateTrack(project, id, () => ({ sound: kit.sounds[id], settings: kitSettings(kit, id) }))
}

function parseRow(text: string, max: number, empty: number): number[] {
  const chars = [...text]
  if (chars.length !== STEP_COUNT) throw new Error(`Una griglia ha ${STEP_COUNT} step, non ${chars.length}: "${text}"`)
  return chars.map((c) => {
    if (c === '.') return empty
    const n = Number(c)
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`Carattere non valido "${c}" in "${text}"`)
    return n
  })
}

/** '3...2...' → forza di ogni step ('.' = vuoto, 1 piano, 2 medio, 3 forte) */
export const stepsFromText = (text: string) => parseRow(text, 3, 0) as Velocity[]

/** '1111...4' → raffica di ogni step ('.' = 1 colpo) */
export const rollsFromText = (text: string) => parseRow(text, 4, 1) as Roll[]

/** Sostituisce ritmo, kit, BPM e swing; il mix (volume, mute, solo) resta com'è */
export function applyGroove(project: Project, groove: Groove): Project {
  const withKit = applyKit(setSwing(setBpm(project, groove.bpm), groove.swing), groove.kit)
  return {
    ...withKit,
    drums: {
      ...withKit.drums,
      tracks: withKit.drums.tracks.map((t) => {
        const steps = groove.steps[t.id]
        const rolls = groove.rolls?.[t.id]
        return {
          ...t,
          steps: steps ? stepsFromText(steps) : emptyTrack(t.id).steps,
          rolls: rolls ? rollsFromText(rolls) : emptyTrack(t.id).rolls,
        }
      }),
    },
  }
}
