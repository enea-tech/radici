// Le parti suonate: note del basso e accordi. Pure come project.ts: ogni funzione dà un progetto nuovo.
import {
  bassBase,
  midiToNote,
  mod12,
  noteToMidi,
  parseChord,
  rootPc,
  scaleChords,
  scalePcs,
  snapToScale,
  transposeChord,
  type Key,
  type Root,
  type ScaleId,
} from './music'
import { BAR_OPTIONS, clamp, STEP_COUNT, type BassLine, type Bars, type Note, type Progression, type Project } from './project'

/** Le note che il basso accetta: da Do1 a Sol4 */
export const BASS_MIN = 24
export const BASS_MAX = 67

export const loopSteps = (project: Project) => project.bars * STEP_COUNT
export const midiOf = (note: Note) => noteToMidi(note.pitch) ?? 0

const fitBass = (midi: number) => (midi > BASS_MAX ? midi - 12 : midi < BASS_MIN ? midi + 12 : midi)

function withNotes(project: Project, notes: Note[]): Project {
  return { ...project, bass: { ...project.bass, notes: [...notes].sort((a, b) => a.start - b.start) } }
}

function withSlots(project: Project, slots: (string | null)[]): Project {
  return { ...project, chords: { ...project.chords, slots } }
}

/** La nota che suona nello step (il basso ne suona una alla volta) */
export const noteAt = (project: Project, step: number) =>
  project.bass.notes.find((n) => n.start <= step && step < n.start + n.length)

/**
 * Mette una nota. Il basso suona una nota alla volta, come uno vero:
 * quella prima si accorcia e la nuova si ferma dove parte la successiva.
 */
export function addNote(project: Project, note: Pick<Note, 'pitch' | 'start' | 'length'> & Partial<Note>): Project {
  const end = loopSteps(project)
  const midi = noteToMidi(note.pitch)
  if (midi === null || midi < BASS_MIN || midi > BASS_MAX) throw new Error(`Nota fuori portata: ${note.pitch}`)
  if (!Number.isInteger(note.start) || note.start < 0 || note.start >= end) throw new Error(`Inizio fuori dal giro: ${note.start}`)
  const others = project.bass.notes.filter((n) => n.start !== note.start)
  const next = others.find((n) => n.start > note.start)
  const length = clamp(Math.round(note.length) || 1, 1, (next?.start ?? end) - note.start)
  const trimmed = others.map((n) => (n.start < note.start && n.start + n.length > note.start ? { ...n, length: note.start - n.start } : n))
  const added: Note = { pitch: midiToNote(midi), start: note.start, length, velocity: note.velocity ?? 3, glide: note.glide ?? false }
  return withNotes(project, [...trimmed, added])
}

export function removeNote(project: Project, start: number): Project {
  return withNotes(
    project,
    project.bass.notes.filter((n) => n.start !== start),
  )
}

export function setNoteOptions(project: Project, start: number, options: Partial<Pick<Note, 'velocity' | 'glide'>>): Project {
  return withNotes(
    project,
    project.bass.notes.map((n) => (n.start === start ? { ...n, ...options } : n)),
  )
}

/** Allungando, il giro si copia nelle battute nuove (suona uguale); accorciando, si taglia */
export function setBars(project: Project, bars: Bars): Project {
  if (!BAR_OPTIONS.includes(bars) || bars === project.bars) return project
  const oldEnd = loopSteps(project)
  const end = bars * STEP_COUNT
  if (end > oldEnd) {
    const copies = Array.from({ length: end / oldEnd }, (_, k) => k)
    const notes = copies.flatMap((k) => project.bass.notes.map((n) => ({ ...n, start: n.start + k * oldEnd })))
    return { ...withSlots(withNotes(project, notes), copies.flatMap(() => project.chords.slots)), bars }
  }
  const notes = project.bass.notes.filter((n) => n.start < end).map((n) => ({ ...n, length: Math.min(n.length, end - n.start) }))
  return { ...withSlots(withNotes(project, notes), project.chords.slots.slice(0, bars * 2)), bars }
}

/** true se accorciare il giro perde qualcosa: le battute tolte non erano la copia di quelle che restano */
export function barsWouldLose(project: Project, bars: Bars): boolean {
  if (bars >= project.bars) return false
  const back = setBars(setBars(project, bars), project.bars)
  return JSON.stringify([back.bass.notes, back.chords.slots]) !== JSON.stringify([project.bass.notes, project.chords.slots])
}

/** Cambia la nota di casa: basso e accordi si spostano della stessa distanza, il pezzo resta uguale */
export function setKeyRoot(project: Project, root: Root): Project {
  if (root === project.key.root) return project
  const key: Key = { ...project.key, root }
  // la stessa distanza di cui si sposta la griglia del basso: le note restano al loro posto nel piano roll
  const shift = bassBase(root) - bassBase(project.key.root)
  const notes = project.bass.notes.map((n) => ({ ...n, pitch: midiToNote(fitBass(midiOf(n) + shift)) }))
  const slots = project.chords.slots.map((c) => c && transposeChord(c, shift, key))
  return { ...withSlots(withNotes(project, notes), slots), key }
}

/** Cambia la scala: le note che stonano vanno sulla nota giusta più vicina, gli accordi prendono la forma della scala */
export function setScale(project: Project, scale: ScaleId): Project {
  if (scale === project.key.scale) return project
  const key: Key = { ...project.key, scale }
  const notes = project.bass.notes.map((n) => ({ ...n, pitch: midiToNote(fitBass(snapToScale(midiOf(n), key))) }))
  const chords = scaleChords(key)
  const pcs = scalePcs(key)
  const slots = project.chords.slots.map((c) => {
    const chord = c ? parseChord(c) : null
    return chord ? chords[pcs.indexOf(mod12(snapToScale(60 + chord.root, key)))] : null
  })
  return { ...withSlots(withNotes(project, notes), slots), key }
}

export function setChord(project: Project, slot: number, symbol: string | null): Project {
  if (!Number.isInteger(slot) || slot < 0 || slot >= project.chords.slots.length) throw new Error(`Casella inesistente: ${slot}`)
  if (symbol !== null && !parseChord(symbol)) throw new Error(`Accordo sconosciuto: ${symbol}`)
  return withSlots(
    project,
    project.chords.slots.map((c, i) => (i === slot ? symbol : c)),
  )
}

export function setChordRhythm(project: Project, rhythm: string): Project {
  return { ...project, chords: { ...project.chords, rhythm } }
}

/** '1 1 4 4' → [1, 1, 4, 4]: un grado della scala per casella, 1, 2 o 4 battute */
export function parseDegrees(text: string): number[] {
  const degrees = text.trim().split(/\s+/).map(Number)
  if (![2, 4, 8].includes(degrees.length)) throw new Error(`Un giro ha 2, 4 o 8 caselle: "${text}"`)
  if (degrees.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) throw new Error(`Gradi da 1 a 7: "${text}"`)
  return degrees
}

/** Gli accordi del giro nella tonalità, es. ['Am', 'Am', 'Dm', 'Dm'] */
export function progressionChords(progression: Progression, key: Key): string[] {
  const chords = scaleChords(key)
  return parseDegrees(progression.degrees).map((d) => chords[d - 1])
}

/** Riempie le caselle col giro (ripetuto se il giro attuale è più lungo) e mette il suo ritmo. Non toglie mai battute. */
export function applyProgression(project: Project, progression: Progression): Project {
  const chords = progressionChords(progression, project.key)
  const bars = (chords.length / 2) as Bars
  const longer = bars > project.bars ? setBars(project, bars) : project
  const slots = longer.chords.slots.map((_, i) => chords[i % chords.length])
  return { ...longer, chords: { ...longer.chords, slots, rhythm: progression.rhythm } }
}

const LINE_NOTES = 'R358'

/**
 * Scrive una linea di basso che segue gli accordi, battuta per battuta.
 * Una casella senza accordo usa l'accordo di casa, così il basso c'è anche senza accordi.
 */
export function bassFromChords(project: Project, line: BassLine): Project {
  const tokens = [...line.pattern]
  const tonic = scaleChords(project.key)[0]
  const base = bassBase(project.key.root)
  const notes: Note[] = []
  for (let bar = 0; bar < project.bars; bar++) {
    tokens.forEach((token, s) => {
      if (!LINE_NOTES.includes(token)) return
      let length = 1
      while (tokens[s + length] === '-') length++
      const chord = parseChord(project.chords.slots[bar * 2 + (s >= 8 ? 1 : 0)] ?? tonic) ?? parseChord(tonic)!
      // la nota dell'accordo nell'ottava del basso, sopra la nota di casa
      const root = base + mod12(chord.root - rootPc(project.key.root))
      const third = chord.quality === 'maj' || chord.quality === 'aug' ? 4 : 3
      const fifth = chord.quality === 'dim' ? 6 : chord.quality === 'aug' ? 8 : 7
      const midi = fitBass(root + { R: 0, 3: third, 5: fifth, 8: 12 }[token as 'R' | '3' | '5' | '8'])
      const start = bar * STEP_COUNT + s
      const prev = notes.at(-1)
      const glide = line.glide && prev !== undefined && prev.start + prev.length === start && midiOf(prev) !== midi
      notes.push({ pitch: midiToNote(midi), start, length, velocity: 3, glide })
    })
  }
  return withNotes(project, notes)
}
