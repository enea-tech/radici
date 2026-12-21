// Ritmi degli accordi, giri pronti e linee di basso. Scritti per Radici seguendo le regole dei generi,
// senza copiare canzoni: i giri di accordi sono formule comuni a migliaia di brani.
import type { BassLine, ChordRhythm, Progression } from '../core/project'

// Una battuta = 16 step; i battiti cadono sugli step 1, 5, 9 e 13 (indici 0, 4, 8, 12)
export const CHORD_RHYTHMS: ChordRhythm[] = [
  { id: 'skank', name: 'Skank', description: 'La chitarra del reggae: un colpo corto sul 2 e sul 4.', pattern: '....x-......x-..' },
  {
    id: 'skank-levare',
    name: 'Skank in levare',
    description: 'Un colpo su ogni "e" tra i battiti: più spinta, da steppers e ska.',
    pattern: '..x-..x-..x-..x-',
  },
  { id: 'bubble', name: 'Bubble', description: "L'organo del reggae: due colpi veloci prima di ogni battito.", pattern: '..xx..xx..xx..xx' },
  { id: 'lungo', name: 'Lungo', description: "L'accordo tiene tutta la casella: per trap, rap e atmosfere.", pattern: 'x-------x-------' },
  { id: 'dembow', name: 'Dembow', description: 'Colpi corti col passo del reggaeton: 3 + 3 + 2.', pattern: 'x..x..x.x..x..x.' },
]

// Solo per gli esempi della modalità Impara: non compare tra i ritmi della vista Accordi e non si salva nei file
export const LESSON_RHYTHMS: ChordRhythm[] = [
  { id: 'battere', name: 'Sul battere', description: 'Un colpo su ogni battito: il contrario del levare.', pattern: 'x-..x-..x-..x-..' },
]

export const findRhythm = (id: string) => [...CHORD_RHYTHMS, ...LESSON_RHYTHMS].find((r) => r.id === id) ?? CHORD_RHYTHMS[0]

// I gradi contano le note della scala da 1 (la nota di casa) a 7: '1 1 4 4' in La minore = Lam Lam Rem Rem
export const PROGRESSIONS: Progression[] = [
  { id: 'roots-minore', style: 'Roots', scales: ['minore'], degrees: '1 1 4 4', rhythm: 'skank' },
  { id: 'un-accordo', style: 'One drop, un accordo', scales: ['minore', 'maggiore'], degrees: '1 1', rhythm: 'bubble' },
  { id: 'dancehall-minore', style: 'Dancehall', scales: ['minore'], degrees: '1 1 6 7', rhythm: 'skank-levare' },
  { id: 'reggaeton-minore', style: 'Reggaeton', scales: ['minore'], degrees: '1 1 6 6 3 3 7 7', rhythm: 'dembow' },
  { id: 'trap-minore', style: 'Trap', scales: ['minore'], degrees: '1 1 6 6', rhythm: 'lungo' },
  { id: 'rap-minore', style: 'Rap malinconico', scales: ['minore'], degrees: '1 1 7 7 6 6 5 5', rhythm: 'lungo' },
  { id: 'roots-maggiore', style: 'Roots', scales: ['maggiore'], degrees: '1 1 4 4', rhythm: 'skank' },
  { id: 'lovers-rock', style: 'Lovers rock', scales: ['maggiore'], degrees: '1 1 6 6 4 4 5 5', rhythm: 'skank' },
  { id: 'dancehall-maggiore', style: 'Dancehall solare', scales: ['maggiore'], degrees: '1 1 5 5 6 6 4 4', rhythm: 'skank-levare' },
  { id: 'hijaz', style: 'Mediterraneo', scales: ['araba'], degrees: '1 1 2 2', rhythm: 'lungo' },
  { id: 'andalusa', style: 'Cadenza andalusa', scales: ['araba'], degrees: '4 4 2 1', rhythm: 'lungo' },
  { id: 'reggaeton-arabo', style: 'Reggaeton arabo', scales: ['araba'], degrees: '1 1 2 2 7 7 1 1', rhythm: 'dembow' },
]

// R = nota dell'accordo, 3 = terza, 5 = quinta, 8 = ottava sopra; '-' tiene, '.' pausa.
// Nessuna nota attraversa metà battuta (step 9): lì l'accordo può cambiare.
export const BASS_LINES: BassLine[] = [
  { id: 'one-drop', name: 'One drop (roots)', pattern: 'R--.R.5.....8-5.', glide: false },
  { id: 'steppers', name: 'Steppers', pattern: 'R.R.R.R.R.R.5.8.', glide: false },
  { id: 'dancehall', name: 'Dancehall', pattern: 'R--R--R.R--R--5.', glide: false },
  { id: 'reggaeton', name: 'Reggaeton', pattern: 'R--R..R.R--R..R.', glide: false },
  { id: 'trap', name: 'Trap 808 col glide', pattern: 'R-------..R---8-', glide: true },
  { id: 'boom-bap', name: 'Boom bap', pattern: 'R--.....R-.R....', glide: false },
]
