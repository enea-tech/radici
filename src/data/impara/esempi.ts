// I piccoli beat della modalità Impara: si sentono senza toccare il beat dell'utente.
// Sono fatti con i pezzi che l'app ha già: groove, kit, giri, linee di basso e il generatore di idee.
import { idea } from '../../core/idee'
import { chordMidis, midiToNote, SCALES, type Key, type ScaleId } from '../../core/music'
import { applyProgression, bassFromChords, trackBase } from '../../core/parts'
import {
  applyGroove,
  applyKit,
  createProject,
  DEFAULT_KEY,
  emptyTrack,
  setBpm,
  setSoundSetting,
  setSwing,
  stepsFromText,
  type Note,
  type Project,
  type TrackId,
} from '../../core/project'
import { GROOVES } from '../grooves'
import { findKit } from '../kits'
import { BASS_LINES } from '../parts'
import { findStile } from '../stili'

/** Le viste dell'app: "Portami lì" ne apre una */
export type Vista = 'batteria' | 'basso' | 'accordi' | 'melodia' | 'sampler' | 'mixer' | 'dub'

/** Un esempio da sentire: crea un piccolo beat a parte */
export interface Esempio {
  id: string
  nome: string
  crea: () => Project
}

const progetto = (key: Key = DEFAULT_KEY): Project => ({ ...createProject(), key })

/** Solo le tracce scelte della batteria suonano */
function soloTracce(p: Project, tracce: TrackId[]): Project {
  const tracks = p.drums.tracks.map((t) => (tracce.includes(t.id) ? t : { ...t, steps: emptyTrack(t.id).steps, rolls: emptyTrack(t.id).rolls }))
  return { ...p, drums: { ...p.drums, tracks } }
}

/** Un groove pronto, se serve solo con alcune tracce */
export function daGroove(id: string, tracce?: TrackId[]): Project {
  const p = applyGroove(createProject(), GROOVES.find((g) => g.id === id)!)
  return tracce ? soloTracce(p, tracce) : p
}

/** Righe di batteria scritte come testo sul kit scelto; le altre tracce restano vuote */
export function righe(kit: string, rows: Partial<Record<TrackId, string>>, p: Project = progetto()): Project {
  const conKit = applyKit(p, findKit(kit))
  const tracks = conKit.drums.tracks.map((t) => {
    const row = rows[t.id]
    return { ...t, steps: row ? stepsFromText(row) : emptyTrack(t.id).steps, rolls: emptyTrack(t.id).rolls }
  })
  return { ...conKit, drums: { ...conKit.drums, tracks } }
}

/** Un giro di accordi in gradi ('1 1 4 4') col suo ritmo */
export function accordi(p: Project, degrees: string, rhythm: string, sound?: string): Project {
  const conGiro = applyProgression(p, { id: 'esempio', style: 'esempio', scales: [p.key.scale], degrees, rhythm })
  return sound ? { ...conGiro, chords: { ...conGiro.chords, sound } } : conGiro
}

export function basso(p: Project, line: string, sound?: string): Project {
  const conBasso = bassFromChords(p, BASS_LINES.find((l) => l.id === line)!)
  return sound ? { ...conBasso, bass: { ...conBasso.bass, sound } } : conBasso
}

const senzaAccordi = (p: Project): Project => ({ ...p, chords: { ...p.chords, slots: p.chords.slots.map(() => null) } })
const tempo = (p: Project, bpm: number, swing = p.swing) => setSwing(setBpm(p, bpm), swing)

/** Un genere completo: batteria, accordi e basso del generatore, sempre gli stessi (seme fisso) */
export function genere(stile: string, key: Key, seed = 7): Project {
  const rule = findStile(stile)
  return tempo(idea(progetto(key), rule, ['drums', 'chords', 'bass'], seed), rule.bpm, rule.swing)
}

/* ---------- strumenti ---------- */

export const ESEMPI_STRUMENTI: Record<string, Esempio> = {
  batteria: { id: 'batteria', nome: 'One drop: tutta la batteria', crea: () => daGroove('one-drop') },
  kick: { id: 'kick', nome: 'La kick della dancehall', crea: () => daGroove('dancehall', ['kick']) },
  snare: { id: 'snare', nome: 'Clap e rimshot della dancehall', crea: () => daGroove('dancehall', ['clap', 'rimshot']) },
  hihat: { id: 'hihat', nome: 'Hi-hat della trap con le raffiche', crea: () => daGroove('trap', ['closedHat']) },
  percussioni: {
    id: 'percussioni',
    nome: 'Tamburello, darbuka e claves',
    crea: () =>
      tempo(righe('mediterraneo', { kick: '3.......3.......', perc: '..3...3.....3...', shaker: '2121212121212121', rimshot: '3..3..3...3.3...' }), 95),
  },
  basso: {
    id: 'basso',
    nome: 'Basso reggae one drop',
    crea: () => senzaAccordi(basso(accordi(daGroove('one-drop', ['kick', 'rimshot']), '1 1 4 4', 'skank'), 'one-drop')),
  },
  accordi: {
    id: 'accordi',
    nome: 'Chitarra skank in levare',
    crea: () => accordi(daGroove('one-drop', ['kick', 'rimshot']), '1 1 4 4', 'skank', 'chitarra'),
  },
  melodia: {
    id: 'melodia',
    nome: 'Una melodia sugli accordi',
    crea: () => tempo(idea(daGroove('one-drop', ['kick', 'rimshot']), findStile('roots'), ['chords', 'lead'], 5), 80),
  },
  fiati: {
    id: 'fiati',
    nome: 'Un riff di tromba',
    crea: () => {
      const p = idea(daGroove('steppers', ['kick', 'rimshot']), findStile('steppers'), ['chords', 'lead'], 8)
      return { ...p, lead: { ...p.lead, sound: 'tromba' } }
    },
  },
  dub: {
    id: 'dub',
    nome: 'Eco e molla sul rimshot',
    crea: () => {
      const p = basso(accordi(daGroove('one-drop'), '1 1 4 4', 'bubble', 'organo'), 'one-drop')
      const conEco = setSoundSetting(setSoundSetting(p, 'rimshot', 'echo', 75), 'rimshot', 'reverb', 45)
      return { ...conEco, mix: { ...conEco.mix, reverb: 'molla', echoRepeats: 65 } }
    },
  },
}

/* ---------- lezioni ---------- */

/** Lo stesso beat di rap a velocità diverse */
export const aVelocita = (bpm: number): Esempio => ({
  id: `bpm-${bpm}`,
  nome: `${bpm} BPM`,
  crea: () => tempo(basso(senzaAccordi(accordi(daGroove('boom-bap'), '1 1 6 6', 'lungo')), 'boom-bap'), bpm, 0),
})

/** Hi-hat a sedicesimi: lo swing si sente proprio lì */
export const conSwing = (swing: number, nome: string): Esempio => ({
  id: `swing-${swing}`,
  nome,
  crea: () =>
    tempo(righe('boom-bap', { kick: '3......2..3.....', snare: '....3.......3...', closedHat: '2121212121212121' }), 90, swing),
})

/** Kick su ogni battito e un giro di 1 o 4 battute */
export const giroDi = (bars: 1 | 4): Esempio => ({
  id: `giro-${bars}`,
  nome: bars === 1 ? 'Giro da 1 battuta' : 'Giro da 4 battute',
  crea: () => tempo(accordi(righe('808', { kick: '3...3...3...3...' }), bars === 1 ? '1 1' : '1 1 6 6 3 3 7 7', 'lungo'), 90),
})

/** Accordi sul battere o in levare, con la kick che segna i battiti */
export const accordiIn = (dove: 'battere' | 'levare'): Esempio => ({
  id: `accordi-${dove}`,
  nome: dove === 'battere' ? 'Sul battere' : 'In levare',
  crea: () =>
    tempo(accordi(righe('roots', { kick: '3...3...3...3...' }), '1 1', dove === 'battere' ? 'battere' : 'skank-levare', 'organo'), 80),
})

/** La scala che sale e scende sulla nota di casa (La) */
export const scala = (scale: ScaleId, nome: string): Esempio => ({
  id: `scala-${scale}`,
  nome,
  crea: () => {
    const key: Key = { root: 'A', scale }
    const casa = trackBase(key, 'lead') + 12
    const su = [...SCALES[scale], 12].map((i) => casa + i)
    const giu = [...su].reverse()
    const notes: Note[] = [...su, ...giu].map((m, i) => ({ pitch: midiToNote(m), start: i * 2, length: 2, velocity: 3, glide: false }))
    const p = accordi(progetto(key), '1 1 1 1', 'lungo')
    return tempo({ ...p, lead: { ...p.lead, notes } }, 90, 0)
  },
})

/** Un accordo che nasce: la nota di casa, poi la terza, poi la quinta, poi tutte insieme */
export const accordoCheNasce = (symbol: string, nome: string): Esempio => ({
  id: `accordo-${symbol}`,
  nome,
  crea: () => {
    const notes: Note[] = chordMidis(symbol).map((m, i) => ({ pitch: midiToNote(m), start: i * 4, length: 4, velocity: 3, glide: false }))
    const p = progetto()
    const due = { ...p, bars: 2 as const, chords: { ...p.chords, slots: [null, null, symbol, symbol], rhythm: 'lungo' } }
    return tempo({ ...due, lead: { ...due.lead, notes } }, 80, 0)
  },
})
