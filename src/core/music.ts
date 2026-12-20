// La musica come numeri: note, scale e accordi. Tutto puro e testato.
// Nel file le note sono in inglese ("A2", "C#3"), come vuole il formato per Claude; sullo schermo in Do Re Mi.

export type ScaleId = 'minore' | 'maggiore' | 'araba'
export const SCALE_IDS: readonly ScaleId[] = ['minore', 'maggiore', 'araba']
export const SCALE_NAMES: Record<ScaleId, string> = { minore: 'minore', maggiore: 'maggiore', araba: 'araba (hijaz)' }

/** Distanze in semitoni dalla nota di casa */
export const SCALES: Record<ScaleId, readonly number[]> = {
  maggiore: [0, 2, 4, 5, 7, 9, 11],
  minore: [0, 2, 3, 5, 7, 8, 10],
  // frigia dominante (hijaz): il secondo grado attaccato alla nota di casa dà il sapore arabo
  araba: [0, 1, 4, 5, 7, 8, 10],
}

/** Le 12 note di casa, scritte come si usa di solito */
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const
export type Root = (typeof ROOTS)[number]

export interface Key {
  root: Root
  scale: ScaleId
}

type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'
const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ITALIAN: Record<Letter, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' }
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

export const mod12 = (n: number) => ((n % 12) + 12) % 12

/** 'A2' → 45, 'C#3' → 49, 'Bb1' → 34 (C4 = 60, il Do centrale); null se non è una nota */
export function noteToMidi(name: string): number | null {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name)
  if (!m) return null
  const pc = LETTER_PC[m[1] as Letter] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
  return (Number(m[3]) + 1) * 12 + pc
}

/** 45 → 'A2' (sempre col diesis: è il modo unico di scriverla nel file) */
export const midiToNote = (midi: number) => `${SHARPS[mod12(midi)]}${Math.floor(midi / 12) - 1}`

export const rootPc = (root: Root) => noteToMidi(`${root}4`)! - 60

/** Le note della scala come altezze (0 = Do … 11 = Si) */
export const scalePcs = (key: Key) => SCALES[key.scale].map((i) => mod12(rootPc(key.root) + i))

interface Spelled {
  letter: Letter
  accidental: number
}

// una lettera per grado: così in Fa maggiore si legge Sib e in Re araba Mib e Fa#
function spellScale(key: Key): Spelled[] {
  const first = LETTERS.indexOf(key.root[0] as Letter)
  return scalePcs(key).map((pc, i) => {
    const letter = LETTERS[(first + i) % 7]
    let accidental = mod12(pc - LETTER_PC[letter])
    if (accidental > 6) accidental -= 12
    return { letter, accidental }
  })
}

// Mi#, Si#, Fab, Dob o doppi diesis confondono chi impara: meglio il nome semplice
const isPlain = (s: Spelled) =>
  Math.abs(s.accidental) <= 1 && !(s.accidental === 1 && 'EB'.includes(s.letter)) && !(s.accidental === -1 && 'FC'.includes(s.letter))

function spell(pc: number, key: Key): Spelled {
  const scale = spellScale(key)
  const inScale = scale.find((s) => mod12(LETTER_PC[s.letter] + s.accidental) === pc)
  if (inScale && isPlain(inScale)) return inScale
  const name = (scale.some((s) => s.accidental < 0) ? FLATS : SHARPS)[pc]
  return { letter: name[0] as Letter, accidental: name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0 }
}

const mark = (accidental: number) => (accidental > 0 ? '#' : accidental < 0 ? 'b' : '')

/** Nome italiano di un'altezza nella tonalità: 10 in Fa maggiore → 'Sib' */
export function italianPc(pc: number, key: Key): string {
  const s = spell(mod12(pc), key)
  return ITALIAN[s.letter] + mark(s.accidental)
}

export const italianRoot = (root: Root) => ITALIAN[root[0] as Letter] + mark(root[1] === '#' ? 1 : root[1] === 'b' ? -1 : 0)

/** "La minore", "Sib maggiore" */
export const keyName = (key: Key) => `${italianRoot(key.root)} ${SCALE_NAMES[key.scale]}`

export function snapToScale(midi: number, key: Key): number {
  const pcs = scalePcs(key)
  // a pari distanza si scende: il basso preferisce la nota sotto
  for (const d of [0, -1, 1, -2, 2]) if (pcs.includes(mod12(midi + d))) return midi + d
  return midi
}

/** La nota di casa nel registro del basso: tra Mi1 (28) e Re#2 (39), dove suona profondo ma ancora chiaro */
export const bassBase = (root: Root) => 28 + mod12(rootPc(root) - 4)

/* ---------- accordi ---------- */

export type Quality = 'maj' | 'min' | 'dim' | 'aug'
const SUFFIX: Record<Quality, string> = { maj: '', min: 'm', dim: 'dim', aug: 'aug' }
const ITALIAN_SUFFIX: Record<Quality, string> = { maj: '', min: 'm', dim: '°', aug: '+' }
const INTERVALS: Record<Quality, readonly number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8] }

export interface Chord {
  root: number
  quality: Quality
}

/** 'Am' → La minore; null se il nome non è un accordo di tre note conosciuto */
export function parseChord(symbol: string): Chord | null {
  const m = /^([A-G])(#|b)?(m|dim|aug)?$/.exec(symbol)
  if (!m) return null
  const root = mod12(LETTER_PC[m[1] as Letter] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0))
  const quality: Quality = m[3] === 'm' ? 'min' : m[3] === 'dim' ? 'dim' : m[3] === 'aug' ? 'aug' : 'maj'
  return { root, quality }
}

export function chordSymbol(chord: Chord, key: Key): string {
  const s = spell(chord.root, key)
  return s.letter + mark(s.accidental) + SUFFIX[chord.quality]
}

/** 'Bdim' in La minore → 'Si°' */
export function chordItalian(symbol: string, key: Key): string {
  const chord = parseChord(symbol)
  return chord ? italianPc(chord.root, key) + ITALIAN_SUFFIX[chord.quality] : symbol
}

// per VoiceOver: "Sib" e "Lam" letti come parole non si capiscono
const SPOKEN_QUALITY: Record<Quality, string> = { maj: 'maggiore', min: 'minore', dim: 'diminuito', aug: 'aumentato' }

/** 10 in Fa maggiore → 'Si bemolle' */
export function spokenPc(pc: number, key: Key): string {
  const s = spell(mod12(pc), key)
  return ITALIAN[s.letter] + (s.accidental > 0 ? ' diesis' : s.accidental < 0 ? ' bemolle' : '')
}

/** 'Am' → 'La minore', 'Bdim' → 'Si diminuito' */
export function chordSpoken(symbol: string, key: Key): string {
  const chord = parseChord(symbol)
  return chord ? `${spokenPc(chord.root, key)} ${SPOKEN_QUALITY[chord.quality]}` : symbol
}

/** I 7 accordi della scala: tre note prese a salti di una (terze) dentro la scala */
export function scaleChords(key: Key): string[] {
  const steps = SCALES[key.scale]
  const pcs = scalePcs(key)
  return pcs.map((pc, i) => {
    const third = mod12(steps[(i + 2) % 7] - steps[i])
    const fifth = mod12(steps[(i + 4) % 7] - steps[i])
    const quality: Quality = third === 4 ? (fifth === 8 ? 'aug' : 'maj') : fifth === 6 ? 'dim' : 'min'
    return chordSymbol({ root: pc, quality }, key)
  })
}

/** Le note dell'accordo, con la nota di base tra Fa3 e Mi4: il registro dove gli accordi non coprono il basso */
export function chordMidis(symbol: string): number[] {
  const chord = parseChord(symbol)
  if (!chord) return []
  const root = 53 + mod12(chord.root - 5)
  return INTERVALS[chord.quality].map((i) => root + i)
}

export function transposeChord(symbol: string, semitones: number, key: Key): string {
  const chord = parseChord(symbol)
  return chord ? chordSymbol({ ...chord, root: mod12(chord.root + semitones) }, key) : symbol
}
