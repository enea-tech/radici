// Le regole dei generi per il generatore di idee e gli esempi della modalità Impara.
// Ogni riga è una battuta da 16 step ('.' = vuoto, 1 piano, 2 medio, 3 forte); i battiti cadono sugli step 1, 5, 9 e 13.
// Ritmi scritti da zero con le regole dei generi; maqsum, baladi, saidi e la clave sono ritmi tradizionali, di tutti.
import type { StyleRule } from '../core/idee'
import type { BassLine } from '../core/project'
import { findKit } from './kits'
import { BASS_LINES } from './parts'

const linee = (...ids: string[]): BassLine[] => ids.map((id) => BASS_LINES.find((l) => l.id === id)!)

export const STILI: StyleRule[] = [
  {
    id: 'roots',
    name: 'Roots (one drop)',
    bpm: 75,
    swing: 30,
    kit: findKit('roots'),
    skeletons: [
      { kick: '........3.......', rimshot: '........3.......' },
      { kick: '........3.......', snare: '........3.......' },
    ],
    ornaments: {
      closedHat: ['2.1.2.1.2.1.2...', '2.1.2.1.2.1.2.1.', '..2...2...2...2.'],
      openHat: ['', '..............2.'],
      shaker: ['', '.1.1.1.1.1.1.1.1'],
      perc: ['', '......1.......1.', '.....1.1........'],
    },
    ghosts: { track: 'rimshot', steps: [3, 7, 11, 14] },
    rhythms: ['skank', 'bubble'],
    chordSounds: { skank: 'chitarra', bubble: 'organo' },
    bassLines: linee('one-drop'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.4,
  },
  {
    id: 'steppers',
    name: 'Steppers (dub)',
    bpm: 80,
    swing: 20,
    kit: findKit('roots'),
    skeletons: [
      { kick: '3...3...3...3...', rimshot: '........3.......' },
      { kick: '3...3...3...3...', snare: '....3.......3...' },
    ],
    ornaments: {
      closedHat: ['..2...2...2...2.', '2.2.2.2.2.2.2.2.'],
      openHat: ['', '......2.......2.'],
      shaker: ['.1.1.1.1.1.1.1.1', ''],
      perc: ['', '...1.......1....'],
    },
    ghosts: { track: 'rimshot', steps: [6, 14] },
    rhythms: ['skank-levare', 'bubble'],
    chordSounds: { 'skank-levare': 'chitarra', bubble: 'organo' },
    bassLines: linee('steppers'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.35,
  },
  {
    id: 'dancehall',
    name: 'Dancehall',
    bpm: 96,
    swing: 0,
    kit: findKit('dancehall'),
    skeletons: [
      { kick: '3..2..2.3..2..2.', clap: '....3.......3...' },
      { kick: '3..2..3.3..2..3.', snare: '....3.......3...' },
    ],
    ornaments: {
      rimshot: ['.......2.......2', '...2.......2....', ''],
      closedHat: ['2.1.2.1.2.1.2.1.', '2121212121212121'],
      openHat: ['', '..............2.'],
      perc: ['', '..1...1...1...1.'],
    },
    ghosts: { track: 'rimshot', steps: [3, 11] },
    rhythms: ['skank-levare', 'skank'],
    chordSounds: { 'skank-levare': 'chitarra', skank: 'chitarra' },
    bassLines: linee('dancehall'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.5,
  },
  {
    id: 'reggaeton',
    name: 'Reggaeton (dembow)',
    bpm: 95,
    swing: 0,
    kit: findKit('dembow'),
    skeletons: [
      { kick: '3...3...3...3...', snare: '...3..3....3..3.' },
      { kick: '3...3...3...3...', snare: '...3..3....3..3.', rimshot: '...2..2....2..2.' },
    ],
    ornaments: {
      closedHat: ['2.1.2.1.2.1.2.1.', '2.2.2.2.2.2.2.2.', ''],
      openHat: ['', '......2.......2.'],
      shaker: ['', '.1.1.1.1.1.1.1.1'],
      perc: ['..1...1...1...1.', '', '.1...1...1...1..'],
    },
    rhythms: ['dembow'],
    chordSounds: { dembow: 'piano-elettrico' },
    bassLines: linee('reggaeton'),
    bassSound: '808-glide',
    bars: 4,
    density: 0.5,
  },
  {
    id: 'boom-bap',
    name: 'Rap boom bap',
    bpm: 90,
    swing: 50,
    kit: findKit('boom-bap'),
    skeletons: [
      { kick: '3......2..3.....', snare: '....3.......3...' },
      { kick: '3.....2...3..2..', snare: '....3.......3...' },
      { kick: '3..2......3.....', snare: '....3.......3..1' },
    ],
    ornaments: {
      closedHat: ['2.1.2.1.2.1.2...', '2.2.2.2.2.2.2.2.', '2121212121212121'],
      openHat: ['', '..............2.', '......2.........'],
      shaker: ['', '..1...1...1...1.'],
    },
    ghosts: { track: 'snare', steps: [7, 10, 15] },
    rhythms: ['lungo'],
    chordSounds: { lungo: 'piano-elettrico' },
    bassLines: linee('boom-bap'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.35,
  },
  {
    id: 'trap',
    name: 'Trap',
    bpm: 140,
    swing: 0,
    kit: findKit('trap'),
    skeletons: [
      { kick: '3.....3...3....2', snare: '........3.......', clap: '........3.......' },
      { kick: '3......3..3.....', snare: '........3.......' },
      { kick: '3..3......3..2..', clap: '........3.......' },
    ],
    ornaments: {
      closedHat: ['2.2.2.2.2.2.2.22', '2222222222222222', '2.2.2.2.2.2.2.2.'],
      openHat: ['', '......2.........'],
      perc: ['', '.......1.......1'],
    },
    rolls: { track: 'closedHat', steps: [3, 6, 7, 11, 14, 15] },
    rhythms: ['lungo'],
    chordSounds: { lungo: 'piano-elettrico' },
    bassLines: linee('trap'),
    bassSound: '808-glide',
    bars: 2,
    density: 0.3,
  },
  {
    id: 'mediterraneo',
    name: 'Mediterraneo e arabo',
    bpm: 95,
    swing: 0,
    kit: findKit('mediterraneo'),
    // kick = doum (il colpo basso della darbuka), percussione = tek (il colpo secco)
    skeletons: [
      { kick: '3.......3.......', perc: '..3...3.....3...' }, // maqsum
      { kick: '3.2.....3.......', perc: '......3.....3...' }, // baladi
      { kick: '3.....3.3.......', perc: '..3.........3...' }, // saidi
    ],
    ornaments: {
      shaker: ['2121212121212121', '2.1.2.1.2.1.2.1.'],
      rimshot: ['', '...2...2...2...2'],
      closedHat: ['', '2.1.2.1.2.1.2.1.'],
    },
    ghosts: { track: 'perc', steps: [4, 10, 14, 15] },
    rhythms: ['lungo', 'dembow'],
    chordSounds: { lungo: 'piano-elettrico', dembow: 'piano-elettrico' },
    bassLines: linee('reggaeton', 'dancehall'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.55,
  },
  {
    id: 'latino',
    name: 'Latino (clave)',
    bpm: 95,
    swing: 0,
    kit: findKit('latino'),
    // la clave sui claves: 3-2 (tre colpi, poi due) o 2-3
    skeletons: [
      { kick: '3.......3.......', rimshot: '3..3..3...3.3...' },
      { kick: '3.......3.......', rimshot: '..3.3...3..3..3.' },
    ],
    ornaments: {
      shaker: ['2121212121212121', '2.12.12.2.12.12.'],
      perc: ['......2.......2.', '......22......22', '...2..2....2..2.'],
      closedHat: ['', '..2...2...2...2.'],
    },
    ghosts: { track: 'perc', steps: [2, 10] },
    rhythms: ['skank-levare', 'dembow'],
    chordSounds: { 'skank-levare': 'piano-elettrico', dembow: 'piano-elettrico' },
    bassLines: linee('reggaeton', 'dancehall'),
    bassSound: 'basso-reggae',
    bars: 2,
    density: 0.5,
  },
]

export const findStile = (id: string) => STILI.find((s) => s.id === id) ?? STILI[0]
