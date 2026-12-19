import type { TrackId } from '../core/project'

export interface Sound {
  id: string
  track: TrackId
  label: string
  /** campione in public/samples/tr808/ */
  file?: string
  /** suono generato con Tone.js */
  synth?: 'bongo' | 'darbuka'
}

// Le manopole scelte per ogni file sono spiegate in public/samples/tr808/CREDITI.txt
export const SOUNDS: Sound[] = [
  { id: '808-kick-corta', track: 'kick', label: 'Kick corta', file: 'bd5025.m4a' },
  { id: '808-kick-media', track: 'kick', label: 'Kick media', file: 'bd2550.m4a' },
  { id: '808-kick-lunga', track: 'kick', label: 'Kick lunga (boom)', file: 'bd2510.m4a' },
  { id: '808-snare-secca', track: 'snare', label: 'Snare secca', file: 'sd5025.m4a' },
  { id: '808-snare-piena', track: 'snare', label: 'Snare piena', file: 'sd5075.m4a' },
  { id: '808-rimshot', track: 'rimshot', label: 'Rimshot', file: 'rs.m4a' },
  { id: '808-clap', track: 'clap', label: 'Clap', file: 'cp.m4a' },
  { id: '808-hat-chiuso', track: 'closedHat', label: 'Hi-hat chiuso', file: 'ch.m4a' },
  { id: '808-hat-aperto-corto', track: 'openHat', label: 'Aperto corto', file: 'oh25.m4a' },
  { id: '808-hat-aperto-lungo', track: 'openHat', label: 'Aperto lungo', file: 'oh75.m4a' },
  { id: '808-maracas', track: 'shaker', label: 'Shaker (maracas)', file: 'ma.m4a' },
  { id: '808-conga', track: 'perc', label: 'Conga', file: 'mc50.m4a' },
  { id: 'bongo', track: 'perc', label: 'Bongo', synth: 'bongo' },
  { id: 'darbuka', track: 'perc', label: 'Darbuka', synth: 'darbuka' },
]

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

export const soundsFor =(track: TrackId) => SOUNDS.filter((s) => s.track === track)
