import type { Groove } from '../core/project'
import { findKit } from './kits'

// Ritmi scritti da zero seguendo le regole di ogni genere, senza copiare brani.
// Ogni riga è una battuta da 16 step: i tempi cadono sugli step 1, 5, 9 e 13.
// '.' = vuoto, 1 = piano, 2 = medio, 3 = forte. Nelle raffiche: quanti colpi nello step.
export const GROOVES: Groove[] = [
  {
    id: 'one-drop',
    name: 'One drop',
    style: 'reggae',
    bpm: 75,
    swing: 30,
    description: 'Il primo tempo resta vuoto: kick e rimshot cadono insieme sul terzo, ed è lì che il reggae dondola.',
    kit: findKit('roots'),
    steps: {
      kick: '........3.......',
      rimshot: '........3.......',
      closedHat: '2.1.2.1.2.1.2...',
      openHat: '..............2.',
      shaker: '.1.1.1.1.1.1.1.1',
    },
  },
  {
    id: 'steppers',
    name: 'Steppers',
    style: 'reggae',
    bpm: 80,
    swing: 20,
    description: 'Il kick batte tutti e quattro i tempi, come una marcia; il rimshot sul terzo e l\'hi-hat in levare, cioè tra un tempo e l\'altro.',
    kit: findKit('roots'),
    steps: {
      kick: '3...3...3...3...',
      rimshot: '........3.......',
      closedHat: '..2...2...2...2.',
      shaker: '.1.1.1.1.1.1.1.1',
    },
  },
  {
    id: 'dancehall',
    name: 'Dancehall',
    style: 'dancehall',
    bpm: 96,
    swing: 0,
    description: 'Il kick segue il passo 3+3+2 (tre step, tre step, due step) e il clap secco cade sul secondo e sul quarto tempo.',
    kit: findKit('dancehall'),
    steps: {
      kick: '3..2..2.3..2..2.',
      clap: '....3.......3...',
      rimshot: '.......2.......2',
      closedHat: '2.1.2.1.2.1.2.1.',
    },
  },
  {
    id: 'dembow',
    name: 'Dembow',
    style: 'reggaeton',
    bpm: 95,
    swing: 0,
    description: 'Il ritmo del reggaeton: kick su ogni tempo e la snare che risponde subito dopo, "bum-ch-bum-chick".',
    kit: findKit('dembow'),
    steps: {
      kick: '3...3...3...3...',
      snare: '...3..3....3..3.',
      closedHat: '2.1.2.1.2.1.2.1.',
      perc: '..1...1...1...1.',
    },
  },
  {
    id: 'boom-bap',
    name: 'Boom bap',
    style: 'rap',
    bpm: 90,
    swing: 50,
    description: 'Kick e snare ben piantati, la snare sul secondo e sul quarto tempo; lo swing fa ciondolare la testa.',
    kit: findKit('boom-bap'),
    steps: {
      kick: '3......2..3.....',
      snare: '....3.......3...',
      closedHat: '2.1.2.1.2.1.2...',
      openHat: '..............2.',
    },
  },
  {
    id: 'trap',
    name: 'Trap',
    style: 'trap',
    bpm: 140,
    swing: 0,
    description: 'La snare arriva solo sul terzo tempo, così il beat sembra andare a metà velocità; l\'hi-hat corre e fa le raffiche.',
    kit: findKit('trap'),
    steps: {
      kick: '3.....3...3....2',
      snare: '........3.......',
      clap: '........3.......',
      closedHat: '2.2.2.2.2.2.2.22',
    },
    rolls: { closedHat: '......3.......34' },
  },
]

/** Il beat con cui si apre l'app: 90 BPM, come chiede la specifica */
export const START_GROOVE_ID = 'boom-bap'
