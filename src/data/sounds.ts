import { isDrum, type ChannelId, type InstrumentId, type RowId, type TrackId } from '../core/project'
import type { Catalog } from '../core/projectFile'
import { CHORD_RHYTHMS } from './parts'

export type SoundFamily = 'kick' | 'snare' | 'hat' | 'tom' | 'perc'

export interface Sound {
  id: string
  family: SoundFamily
  label: string
  /** campione in public/samples/tr808/ */
  file?: string
  /** suono generato con Tone.js */
  synth?: 'bongo' | 'darbuka' | 'tamburello'
}

/** Le famiglie, nell'ordine in cui compaiono nella scelta del suono */
export const SOUND_FAMILIES: { id: SoundFamily; label: string }[] = [
  { id: 'kick', label: 'Kick' },
  { id: 'snare', label: 'Snare, clap e rim' },
  { id: 'hat', label: 'Hi-hat e piatti' },
  { id: 'tom', label: 'Tom' },
  { id: 'perc', label: 'Percussioni' },
]

// Le manopole scelte per ogni file sono spiegate in public/samples/tr808/CREDITI.txt
export const SOUNDS: Sound[] = [
  { id: '808-kick-corta', family: 'kick', label: 'Kick corta', file: 'bd5025.m4a' },
  { id: '808-kick-media', family: 'kick', label: 'Kick media', file: 'bd2550.m4a' },
  { id: '808-kick-lunga', family: 'kick', label: 'Kick lunga (boom)', file: 'bd2510.m4a' },
  { id: '808-snare-secca', family: 'snare', label: 'Snare secca', file: 'sd5025.m4a' },
  { id: '808-snare-piena', family: 'snare', label: 'Snare piena', file: 'sd5075.m4a' },
  { id: '808-rimshot', family: 'snare', label: 'Rimshot', file: 'rs.m4a' },
  { id: '808-clap', family: 'snare', label: 'Clap', file: 'cp.m4a' },
  { id: '808-hat-chiuso', family: 'hat', label: 'Hi-hat chiuso', file: 'ch.m4a' },
  { id: '808-hat-aperto-corto', family: 'hat', label: 'Aperto corto', file: 'oh25.m4a' },
  { id: '808-hat-aperto-lungo', family: 'hat', label: 'Aperto lungo', file: 'oh75.m4a' },
  { id: '808-piatto', family: 'hat', label: 'Piatto', file: 'cy5025.m4a' },
  { id: '808-tom-basso', family: 'tom', label: 'Tom basso', file: 'lt50.m4a' },
  { id: '808-tom-medio', family: 'tom', label: 'Tom medio', file: 'mt50.m4a' },
  { id: '808-tom-alto', family: 'tom', label: 'Tom alto', file: 'ht50.m4a' },
  { id: '808-maracas', family: 'perc', label: 'Shaker (maracas)', file: 'ma.m4a' },
  { id: '808-conga-bassa', family: 'perc', label: 'Conga bassa', file: 'lc50.m4a' },
  { id: '808-conga', family: 'perc', label: 'Conga', file: 'mc50.m4a' },
  { id: '808-conga-alta', family: 'perc', label: 'Conga alta', file: 'hc50.m4a' },
  { id: '808-claves', family: 'perc', label: 'Claves', file: 'cl.m4a' },
  { id: '808-cowbell', family: 'perc', label: 'Cowbell', file: 'cb.m4a' },
  { id: 'bongo', family: 'perc', label: 'Bongo', synth: 'bongo' },
  { id: 'darbuka', family: 'perc', label: 'Darbuka', synth: 'darbuka' },
  { id: 'tamburello', family: 'perc', label: 'Tamburello', synth: 'tamburello' },
]

export const SOUND_IDS: ReadonlySet<string> = new Set(SOUNDS.map((s) => s.id))

export const soundsIn = (family: SoundFamily) => SOUNDS.filter((s) => s.family === family)

export interface Instrument {
  id: string
  track: InstrumentId
  label: string
  /** suono generato con Tone.js */
  synth?: 'reggae' | '808' | 'rhodes' | 'organo' | 'lead'
  /** campioni in public/samples/strumenti/<folder>/: "As1" = file As1.mp3, nota La#1 */
  samples?: { folder: string; files: string[] }
}

// I campioni sono spiegati in public/samples/strumenti/CREDITI.txt
export const INSTRUMENTS: Instrument[] = [
  { id: 'basso-reggae', track: 'bass', label: 'Basso reggae', synth: 'reggae' },
  { id: '808-glide', track: 'bass', label: '808 (col glide)', synth: '808' },
  {
    id: 'basso-elettrico',
    track: 'bass',
    label: 'Basso elettrico',
    samples: { folder: 'basso-elettrico', files: ['E1', 'As1', 'E2', 'As2', 'E3', 'As3', 'E4'] },
  },
  { id: 'piano-elettrico', track: 'chords', label: 'Piano elettrico', synth: 'rhodes' },
  { id: 'organo', track: 'chords', label: 'Organo (per il bubble)', synth: 'organo' },
  {
    id: 'chitarra',
    track: 'chords',
    label: 'Chitarra (per lo skank)',
    samples: { folder: 'chitarra', files: ['Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5'] },
  },
  { id: 'synth-lead', track: 'lead', label: 'Synth lead (col glide)', synth: 'lead' },
  {
    id: 'tromba',
    track: 'lead',
    label: 'Tromba',
    samples: { folder: 'tromba', files: ['F3', 'A3', 'C4', 'Ds4', 'G4', 'As4', 'D5', 'F5', 'A5'] },
  },
  {
    id: 'sax',
    track: 'lead',
    label: 'Sax',
    samples: { folder: 'sax', files: ['D3', 'Fs3', 'As3', 'D4', 'Fs4', 'As4', 'D5', 'Fs5'] },
  },
  {
    id: 'trombone',
    track: 'lead',
    label: 'Trombone',
    samples: { folder: 'trombone', files: ['Gs2', 'C3', 'Ds3', 'Gs3', 'As3', 'D4'] },
  },
]

export const instrumentsFor = (track: InstrumentId) => INSTRUMENTS.filter((i) => i.track === track)
export const findInstrument = (id: string) => INSTRUMENTS.find((i) => i.id === id)

export const soundLabel = (id: string) => SOUNDS.find((s) => s.id === id)?.label ?? findInstrument(id)?.label ?? id

/** Quello che un file di beat può nominare: parseProject scarta il resto */
export const CATALOG: Catalog = {
  drums: SOUND_IDS,
  bass: new Set(instrumentsFor('bass').map((i) => i.id)),
  chords: new Set(instrumentsFor('chords').map((i) => i.id)),
  lead: new Set(instrumentsFor('lead').map((i) => i.id)),
  rhythms: new Set(CHORD_RHYTHMS.map((r) => r.id)),
}

export const TRACK_NAMES: Record<TrackId, string> = {
  kick: 'Kick',
  snare: 'Snare',
  rimshot: 'Rimshot',
  clap: 'Clap',
  closedHat: 'Hi-hat chiuso',
  openHat: 'Hi-hat aperto',
  shaker: 'Shaker',
  perc: 'Percussione',
}

export const INSTRUMENT_NAMES: Record<InstrumentId, string> = { bass: 'Basso', chords: 'Accordi', lead: 'Melodia' }

/** Nome della forza del colpo (indice = 0-3, come negli step) */
export const VELOCITY_NAMES = ['spento', 'piano', 'medio', 'forte'] as const

/** Il nome di una traccia qualsiasi, batteria o strumento */
export const channelName = (id: ChannelId) => (id === 'sampler' ? 'Sampler' : isDrum(id) ? TRACK_NAMES[id] : INSTRUMENT_NAMES[id])

/** I nomi che usa "cosa cambia" (describeChanges) */
export const NOMI = { canale: channelName, suono: soundLabel }

/** Il nome di una riga di step: traccia della batteria o pad del sampler */
export const rowName = (id: RowId) => (typeof id === 'number' ? `Pad ${id + 1}` : TRACK_NAMES[id])
