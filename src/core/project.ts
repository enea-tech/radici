// Il beat come dati: schema JSON versionato e funzioni che lo modificano.
// Ogni funzione restituisce un progetto nuovo e non tocca quello vecchio.
import type { Key, ScaleId } from './music'

export const SCHEMA_VERSION = 7
export const STEP_COUNT = 16
export const BPM_MIN = 60
export const BPM_MAX = 160
export const BPM_DEFAULT = 90
export const NAME_MAX = 60
/** la nota per Claude più lunga */
export const NOTE_MAX = 1000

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
  /** EQ: bassi, medi e alti in dB, da -12 a +12 (0 = piatto) */
  low: number
  mid: number
  high: number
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
  low: { min: -12, max: 12 },
  mid: { min: -12, max: 12 },
  high: { min: -12, max: 12 },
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
  low: 0,
  mid: 0,
  high: 0,
}

/** Quello che ogni traccia ha in comune: il suono, le sue manopole e il mix */
export interface Channel {
  sound: string
  settings: SoundSettings
  /** 0-1 */
  volume: number
  mute: boolean
  solo: boolean
}

/** Una riga di 16 step: una traccia della batteria o un pad del sampler */
export interface StepRow {
  steps: Velocity[]
  rolls: Roll[]
}

export interface DrumTrack extends Channel, StepRow {
  id: TrackId
}

/** Il sampler: un tuo suono tagliato in pezzi, un pad per pezzo. sound = id del suono nel magazzino dell'app ('' = nessuno) */
export interface SamplerTrack extends Channel {
  sampleName: string
  /** durata del suono in secondi */
  sampleSeconds: number
  /** dove parte ogni pezzo, in secondi: finisce dove parte il successivo (l'ultimo alla fine del suono) */
  chops: number[]
  /** una riga di step per pezzo */
  pads: StepRow[]
}

export const PAD_COUNTS = [8, 16] as const
/** il pezzo più corto: 10 ms */
export const CHOP_MIN = 0.01
/** un suono del sampler dura al massimo un minuto */
export const SAMPLE_MAX_SECONDS = 60

/** Le tracce suonate (non batteria) */
export const INSTRUMENT_IDS = ['bass', 'chords', 'lead'] as const
export type InstrumentId = (typeof INSTRUMENT_IDS)[number]
/** Le tracce a note singole, scritte nel piano roll: basso e melodia */
export type NoteTrackId = 'bass' | 'lead'
/** Una traccia qualsiasi: della batteria, uno strumento o il sampler */
export type ChannelId = TrackId | InstrumentId | 'sampler'
/** Una riga di step: una traccia della batteria o un pad del sampler (numero da 0) */
export type RowId = TrackId | number

export const isInstrument = (id: ChannelId): id is InstrumentId => (INSTRUMENT_IDS as readonly string[]).includes(id)
export const isDrum = (id: ChannelId): id is TrackId => (TRACK_IDS as readonly string[]).includes(id)

/** Una nota del basso o della melodia. pitch in inglese ("A2"), come il formato per Claude; start e length in step dall'inizio del giro */
export interface Note {
  pitch: string
  start: number
  length: number
  velocity: 1 | 2 | 3
  /** scivola dalla nota prima invece di ripartire (808) */
  glide: boolean
}

export interface NoteTrack extends Channel {
  /** una nota alla volta, in ordine di inizio */
  notes: Note[]
}

export interface ChordTrack extends Channel {
  /** due caselle per battuta (mezza battuta l'una): nome dell'accordo in inglese ("Am") o vuota */
  slots: (string | null)[]
  /** id del ritmo (skank, bubble…) */
  rhythm: string
}

/** Il tempo dell'eco: un quarto, un ottavo puntato (il classico del dub), un ottavo, una terzina */
export const ECHO_TIMES = ['4n', '8n.', '8n', '8t'] as const
export type EchoTime = (typeof ECHO_TIMES)[number]

/** Il mix di tutto il beat: riverbero comune, eco e master */
export interface Mix {
  /** il riverbero dove vanno le manopole Riverbero delle tracce */
  reverb: 'sala' | 'molla'
  echoTime: EchoTime
  /** 0-100: quante volte l'eco ripete */
  echoRepeats: number
  /** 0-100: compressore del master; 0 = spento */
  compress: number
  /** 0-1: volume generale */
  volume: number
}

/** Il mix di partenza suona come prima della Fase 4: sala, ottavo puntato, compressore spento */
export const DEFAULT_MIX: Mix = { reverb: 'sala', echoTime: '8n.', echoRepeats: 37, compress: 0, volume: 1 }

/** Battute del giro di basso e accordi; la batteria (1 battuta) si ripete sotto */
export const BAR_OPTIONS = [1, 2, 4] as const
export type Bars = (typeof BAR_OPTIONS)[number]

/** Le sezioni del beat: strofa, ritornello… */
export const PATTERN_IDS = ['A', 'B', 'C', 'D'] as const
export type PatternId = (typeof PATTERN_IDS)[number]
/** la canzone più lunga: 32 blocchi */
export const SONG_MAX = 32

/** Di ogni traccia, il pattern tiene suono, manopole e note; volume, mute e solo valgono per tutta la canzone */
export type PatternPart<T extends Channel> = Omit<T, 'volume' | 'mute' | 'solo'>

/** Il contenuto di un pattern: quello che cambia da una sezione all'altra */
export interface PatternContent {
  kit: string
  bars: Bars
  drums: PatternPart<DrumTrack>[]
  bass: PatternPart<NoteTrack>
  chords: PatternPart<ChordTrack>
  lead: PatternPart<NoteTrack>
  sampler: PatternPart<SamplerTrack>
}

export interface Project {
  schemaVersion: typeof SCHEMA_VERSION
  name: string
  /** cosa chiedi a Claude ("ritornello più carico"): viaggia nel file, l'app non la usa */
  note: string
  bpm: number
  /** 0-100 */
  swing: number
  /** il kit di partenza: "Ripristina" riporta i suoni a questo */
  kit: string
  key: Key
  bars: Bars
  drums: { steps: typeof STEP_COUNT; tracks: DrumTrack[] }
  bass: NoteTrack
  chords: ChordTrack
  lead: NoteTrack
  sampler: SamplerTrack
  mix: Mix
  /** il pattern aperto: le tracce qui sopra sono il suo contenuto */
  pattern: PatternId
  /** gli altri pattern; quello aperto qui non c'è, e uno che manca è vuoto */
  patterns: Partial<Record<PatternId, PatternContent>>
  /** la canzone: i pattern in fila, ognuno suona una volta il suo giro */
  song: PatternId[]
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

/** Un ritmo degli accordi su una battuta: 'x' = colpo, '-' = tiene, '.' = silenzio */
export interface ChordRhythm {
  id: string
  name: string
  description: string
  pattern: string
}

/** Un giro pronto: gradi della scala, uno per casella (mezza battuta), es. '1 1 4 4' */
export interface Progression {
  id: string
  style: string
  scales: readonly ScaleId[]
  degrees: string
  rhythm: string
}

/** Una linea di basso su una battuta: R = nota dell'accordo, 3 = terza, 5 = quinta, 8 = ottava, '-' = tiene, '.' = pausa */
export interface BassLine {
  id: string
  name: string
  pattern: string
  /** le note che cambiano altezza scivolano dalla precedente (808) */
  glide: boolean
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

export const INSTRUMENT_SOUNDS: Record<InstrumentId, string> = { bass: 'basso-reggae', chords: 'piano-elettrico', lead: 'synth-lead' }

/** Le manopole di partenza degli strumenti: "Ripristina" torna qui (gli strumenti non hanno un kit) */
export const INSTRUMENT_SETTINGS: Record<InstrumentId, SoundSettings> = {
  bass: DEFAULT_SETTINGS,
  chords: { ...DEFAULT_SETTINGS, release: 50, reverb: 20 },
  lead: { ...DEFAULT_SETTINGS, release: 40, reverb: 25, echo: 15 },
}

export const DEFAULT_KEY: Key = { root: 'A', scale: 'minore' }
export const DEFAULT_RHYTHM = 'skank'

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
    note: '',
    bpm: BPM_DEFAULT,
    swing: 0,
    kit: DEFAULT_KIT_ID,
    key: DEFAULT_KEY,
    bars: 1,
    drums: { steps: STEP_COUNT, tracks: TRACK_IDS.map(emptyTrack) },
    bass: { ...emptyChannel('bass'), notes: [] },
    chords: { ...emptyChannel('chords'), slots: [null, null], rhythm: DEFAULT_RHYTHM },
    lead: { ...emptyChannel('lead'), notes: [] },
    sampler: emptySampler(),
    mix: DEFAULT_MIX,
    pattern: 'A',
    patterns: {},
    song: ['A'],
  }
}

export const emptyRow = (): StepRow => ({ steps: Array<Velocity>(STEP_COUNT).fill(0), rolls: Array<Roll>(STEP_COUNT).fill(1) })

export function emptySampler(): SamplerTrack {
  return { sound: '', settings: DEFAULT_SETTINGS, volume: DEFAULT_VOLUME, mute: false, solo: false, sampleName: '', sampleSeconds: 0, chops: [], pads: [] }
}

/** Porta qualsiasi valore nei limiti del mix: lo usano setMix e la lettura dei file */
export function readMix(raw: unknown): Mix {
  const m: Record<string, unknown> = typeof raw === 'object' && raw !== null ? { ...raw } : {}
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  return {
    reverb: m.reverb === 'molla' ? 'molla' : 'sala',
    echoTime: ECHO_TIMES.find((t) => t === m.echoTime) ?? DEFAULT_MIX.echoTime,
    echoRepeats: clamp(Math.round(num(m.echoRepeats, DEFAULT_MIX.echoRepeats)), 0, 100),
    compress: clamp(Math.round(num(m.compress, DEFAULT_MIX.compress)), 0, 100),
    volume: clamp(num(m.volume, DEFAULT_MIX.volume), 0, 1),
  }
}

export function setMix<K extends keyof Mix>(project: Project, key: K, value: Mix[K]): Project {
  return { ...project, mix: readMix({ ...project.mix, [key]: value }) }
}

export function emptyChannel(id: InstrumentId): Channel {
  return { sound: INSTRUMENT_SOUNDS[id], settings: INSTRUMENT_SETTINGS[id], volume: DEFAULT_VOLUME, mute: false, solo: false }
}

export function getChannel(project: Project, id: ChannelId): Channel {
  return isDrum(id) ? getTrack(project, id) : project[id]
}

/** Tutte le tracce, batteria, strumenti e sampler: servono a mute e solo */
export const allChannels = (project: Project): Channel[] => [...project.drums.tracks, project.bass, project.chords, project.lead, project.sampler]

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

function updateChannel(project: Project, id: ChannelId, change: (c: Channel) => Partial<Channel>): Project {
  if (isDrum(id)) return updateTrack(project, id, change)
  return { ...project, [id]: { ...project[id], ...change(project[id]) } }
}

export function getRow(project: Project, id: RowId): StepRow {
  if (typeof id !== 'number') return getTrack(project, id)
  const pad = project.sampler.pads[id]
  if (!pad) throw new Error(`Pad inesistente: ${id}`)
  return pad
}

/** Come getRow, ma un pad che non c'è più (da 16 a 8 pezzi) dà undefined invece di un errore: serve a chi disegna */
export const findRow = (project: Project, id: RowId): StepRow | undefined =>
  typeof id === 'number' ? project.sampler.pads[id] : getTrack(project, id)

/** La traccia del mixer di una riga di step: i pad sono tutti del sampler */
export const rowChannel = (id: RowId): ChannelId => (typeof id === 'number' ? 'sampler' : id)

function updateRow(project: Project, id: RowId, change: (r: StepRow) => Partial<StepRow>): Project {
  if (typeof id !== 'number') return updateTrack(project, id, change)
  getRow(project, id)
  return { ...project, sampler: { ...project.sampler, pads: project.sampler.pads.map((p, i) => (i === id ? { ...p, ...change(p) } : p)) } }
}

function checkStep(step: number) {
  if (!Number.isInteger(step) || step < 0 || step >= STEP_COUNT) throw new Error(`Step fuori griglia: ${step}`)
}

const replaceAt = <T>(list: T[], index: number, value: T) => list.map((v, i) => (i === index ? value : v))

/** Tocco breve: acceso (forte) o spento */
export function toggleStep(project: Project, id: RowId, step: number): Project {
  const on = getRow(project, id).steps[step] > 0
  return setVelocity(project, id, step, on ? 0 : 3)
}

export function setVelocity(project: Project, id: RowId, step: number, velocity: Velocity): Project {
  checkStep(step)
  return updateRow(project, id, (t) => ({
    steps: replaceAt(t.steps, step, velocity),
    // uno step spento non tiene la raffica
    rolls: velocity === 0 ? replaceAt(t.rolls, step, 1 as Roll) : t.rolls,
  }))
}

/** Sceglie la raffica; se lo step era spento lo accende a forte */
export function setRoll(project: Project, id: RowId, step: number, roll: Roll): Project {
  checkStep(step)
  return updateRow(project, id, (t) => ({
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

export function setTrackVolume(project: Project, id: ChannelId, volume: number): Project {
  if (!Number.isFinite(volume)) return project
  return updateChannel(project, id, () => ({ volume: clamp(volume, 0, 1) }))
}

export function toggleMute(project: Project, id: ChannelId): Project {
  return updateChannel(project, id, (t) => ({ mute: !t.mute }))
}

export function toggleSolo(project: Project, id: ChannelId): Project {
  return updateChannel(project, id, (t) => ({ solo: !t.solo }))
}

/** Cambia il suono e tiene le manopole, come cambiare campione su un canale di FL Studio */
export function setTrackSound(project: Project, id: ChannelId, sound: string): Project {
  return updateChannel(project, id, () => ({ sound }))
}

export const setNote = (project: Project, note: string): Project => ({ ...project, note: note.slice(0, NOTE_MAX) })

export function setName(project: Project, name: string): Project {
  const clean = name.trim().slice(0, NAME_MAX)
  return clean ? { ...project, name: clean } : project
}

export function setSoundSetting(project: Project, id: ChannelId, key: NumericSetting, value: number): Project {
  if (!Number.isFinite(value)) return project
  const { min, max } = SETTING_LIMITS[key]
  return updateChannel(project, id, (t) => ({ settings: { ...t.settings, [key]: clamp(Math.round(value), min, max) } }))
}

/** Passa-basso o passa-alto; il filtro riparte aperto, così il suono non sparisce */
export function setFilterType(project: Project, id: ChannelId, filter: SoundSettings['filter']): Project {
  return updateChannel(project, id, (t) => ({ settings: { ...t.settings, filter, tone: filter === 'lowpass' ? 100 : 0 } }))
}

export function toggleReverse(project: Project, id: ChannelId): Project {
  return updateChannel(project, id, (t) => ({ settings: { ...t.settings, reverse: !t.settings.reverse } }))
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

/** Riporta suono e manopole di una traccia a quelli del kit (gli strumenti tornano a quelli di partenza, il sampler tiene il suo suono) */
export function resetSound(project: Project, id: ChannelId, kit: Kit): Project {
  if (id === 'sampler') return updateChannel(project, id, () => ({ settings: DEFAULT_SETTINGS }))
  if (isInstrument(id)) return updateChannel(project, id, () => ({ sound: INSTRUMENT_SOUNDS[id], settings: INSTRUMENT_SETTINGS[id] }))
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
