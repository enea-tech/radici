import type { TrackId } from '../core/project'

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

export const soundLabel = (id: string) => SOUNDS.find((s) => s.id === id)?.label ?? id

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

/** Nome della forza del colpo (indice = 0-3, come negli step) */
export const VELOCITY_NAMES = ['spento', 'piano', 'medio', 'forte'] as const
