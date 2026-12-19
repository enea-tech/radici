// Il beat come dati: schema JSON versionato e funzioni che lo modificano.
// Ogni funzione restituisce un progetto nuovo e non tocca quello vecchio.

export const SCHEMA_VERSION = 1
export const STEP_COUNT = 16
export const BPM_MIN = 60
export const BPM_MAX = 160
export const BPM_DEFAULT = 90

export const TRACK_IDS = ['kick', 'snare', 'rimshot', 'clap', 'closedHat', 'openHat', 'shaker', 'perc'] as const
export type TrackId = (typeof TRACK_IDS)[number]

/** Forza del colpo: 0 = vuoto, 1 = piano, 2 = medio, 3 = forte */
export type Velocity = 0 | 1 | 2 | 3
/** Colpi a raffica dentro lo stesso step (trap rolls) */
export type Roll = 1 | 2 | 3 | 4

export interface DrumTrack {
  id: TrackId
  sound: string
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
  drums: { steps: typeof STEP_COUNT; tracks: DrumTrack[] }
}

/** Un groove pronto: griglie scritte come testo, una cifra per step ('3...2...') */
export interface Groove {
  id: string
  name: string
  style: string
  bpm: number
  swing: number
  description: string
  sounds?: Partial<Record<TrackId, string>>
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

const DEFAULT_VOLUME = 0.8

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function emptyTrack(id: TrackId): DrumTrack {
  return {
    id,
    sound: DEFAULT_SOUNDS[id],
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

export function setTrackSound(project: Project, id: TrackId, sound: string): Project {
  return updateTrack(project, id, () => ({ sound }))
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

/** Sostituisce ritmo, suoni, BPM e swing; il mix (volume, mute, solo) resta com'è */
export function applyGroove(project: Project, groove: Groove): Project {
  const withTempo = setSwing(setBpm(project, groove.bpm), groove.swing)
  return {
    ...withTempo,
    drums: {
      ...project.drums,
      tracks: project.drums.tracks.map((t) => {
        const steps = groove.steps[t.id]
        const rolls = groove.rolls?.[t.id]
        return {
          ...t,
          sound: groove.sounds?.[t.id] ?? DEFAULT_SOUNDS[t.id],
          steps: steps ? stepsFromText(steps) : emptyTrack(t.id).steps,
          rolls: rolls ? rollsFromText(rolls) : emptyTrack(t.id).rolls,
        }
      }),
    },
  }
}
