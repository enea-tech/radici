// Le parti suonate: note del basso e della melodia, accordi. Pure come project.ts: ogni funzione dà un progetto nuovo.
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
import { BAR_OPTIONS, clamp, STEP_COUNT, type BassLine, type Bars, type Note, type NoteTrackId, type Progression, type Project } from './project'

/** Le note che ogni traccia accetta: basso da Do1 a Sol4, melodia da Do2 a Do7 */
export const NOTE_RANGE: Record<NoteTrackId, { min: number; max: number }> = { bass: { min: 24, max: 67 }, lead: { min: 36, max: 96 } }
export const NOTE_TRACKS: readonly NoteTrackId[] = ['bass', 'lead']

/** La nota di casa in fondo al piano roll: la melodia sta due ottave sopra il basso */
export const trackBase = (key: Key, track: NoteTrackId) => bassBase(key.root) + (track === 'lead' ? 24 : 0)

export const loopSteps = (project: Project) => project.bars * STEP_COUNT
export const midiOf = (note: Note) => noteToMidi(note.pitch) ?? 0

/** Porta la nota dentro la portata della traccia, a salti d'ottava (anche le note che arrivano da una tastiera MIDI) */
export function fitToTrack(midi: number, track: NoteTrackId): number {
  const { min, max } = NOTE_RANGE[track]
  while (midi < min) midi += 12
  while (midi > max) midi -= 12
  return midi
}

function withNotes(project: Project, notes: Note[], track: NoteTrackId = 'bass'): Project {
  return { ...project, [track]: { ...project[track], notes: [...notes].sort((a, b) => a.start - b.start) } }
}

function withSlots(project: Project, slots: (string | null)[]): Project {
  return { ...project, chords: { ...project.chords, slots } }
}

/** La nota che suona nello step (basso e melodia ne suonano una alla volta) */
export const noteAt = (project: Project, step: number, track: NoteTrackId = 'bass') =>
  project[track].notes.find((n) => n.start <= step && step < n.start + n.length)

type NewNote = Pick<Note, 'pitch' | 'start' | 'length'> & Partial<Note>

/**
 * Mette una nota. Basso e melodia suonano una nota alla volta, come uno strumento vero:
 * quella prima si accorcia e la nuova si ferma dove parte la successiva.
 */
export function addNote(project: Project, note: NewNote, track: NoteTrackId = 'bass'): Project {
  const end = loopSteps(project)
  const midi = noteToMidi(note.pitch)
  const { min, max } = NOTE_RANGE[track]
  if (midi === null || midi < min || midi > max) throw new Error(`Nota fuori portata: ${note.pitch}`)
  if (!Number.isInteger(note.start) || note.start < 0 || note.start >= end) throw new Error(`Inizio fuori dal giro: ${note.start}`)
  const others = project[track].notes.filter((n) => n.start !== note.start)
  const next = others.find((n) => n.start > note.start)
  const length = clamp(Math.round(note.length) || 1, 1, (next?.start ?? end) - note.start)
  const trimmed = others.map((n) => (n.start < note.start && n.start + n.length > note.start ? { ...n, length: note.start - n.start } : n))
  const added: Note = { pitch: midiToNote(midi), start: note.start, length, velocity: note.velocity ?? 3, glide: note.glide ?? false }
  return withNotes(project, [...trimmed, added], track)
}

/** Una nota registrata copre quelle che partivano mentre suonava: le sostituisce invece di fermarsi prima */
export function recordNote(project: Project, note: NewNote, track: NoteTrackId): Project {
  const end = Math.min(note.start + note.length, loopSteps(project))
  const covered = project[track].notes.filter((n) => n.start > note.start && n.start < end)
  const cleared = covered.reduce((p, n) => removeNote(p, n.start, track), project)
  return addNote(cleared, note, track)
}

export function removeNote(project: Project, start: number, track: NoteTrackId = 'bass'): Project {
  return withNotes(
    project,
    project[track].notes.filter((n) => n.start !== start),
    track,
  )
}

export function setNoteOptions(
  project: Project,
  start: number,
  options: Partial<Pick<Note, 'velocity' | 'glide'>>,
  track: NoteTrackId = 'bass',
): Project {
  return withNotes(
    project,
    project[track].notes.map((n) => (n.start === start ? { ...n, ...options } : n)),
    track,
  )
}

/** Le note di tutte e due le tracce passano dalla stessa trasformazione */
function mapNotes(project: Project, change: (notes: Note[], track: NoteTrackId) => Note[]): Project {
  return NOTE_TRACKS.reduce((p, track) => withNotes(p, change(p[track].notes, track), track), project)
}

/** Allungando, il giro si copia nelle battute nuove (suona uguale); accorciando, si taglia */
export function setBars(project: Project, bars: Bars): Project {
  if (!BAR_OPTIONS.includes(bars) || bars === project.bars) return project
  const oldEnd = loopSteps(project)
  const end = bars * STEP_COUNT
  if (end > oldEnd) {
    const copies = Array.from({ length: end / oldEnd }, (_, k) => k)
    const longer = mapNotes(project, (notes) => copies.flatMap((k) => notes.map((n) => ({ ...n, start: n.start + k * oldEnd }))))
    return { ...withSlots(longer, copies.flatMap(() => project.chords.slots)), bars }
  }
  const shorter = mapNotes(project, (notes) =>
    notes.filter((n) => n.start < end).map((n) => ({ ...n, length: Math.min(n.length, end - n.start) })),
  )
  return { ...withSlots(shorter, project.chords.slots.slice(0, bars * 2)), bars }
}

/** true se accorciare il giro perde qualcosa: le battute tolte non erano la copia di quelle che restano */
export function barsWouldLose(project: Project, bars: Bars): boolean {
  if (bars >= project.bars) return false
  const back = setBars(setBars(project, bars), project.bars)
  const parts = (p: Project) => JSON.stringify([p.bass.notes, p.lead.notes, p.chords.slots])
  return parts(back) !== parts(project)
}

/** Cambia la nota di casa: basso, melodia e accordi si spostano della stessa distanza, il pezzo resta uguale */
export function setKeyRoot(project: Project, root: Root): Project {
  if (root === project.key.root) return project
  const key: Key = { ...project.key, root }
  // la stessa distanza di cui si sposta la griglia del basso: le note restano al loro posto nel piano roll
  const shift = bassBase(root) - bassBase(project.key.root)
  const moved = mapNotes(project, (notes, track) => notes.map((n) => ({ ...n, pitch: midiToNote(fitToTrack(midiOf(n) + shift, track)) })))
  const slots = project.chords.slots.map((c) => c && transposeChord(c, shift, key))
  return { ...withSlots(moved, slots), key }
}

/** Cambia la scala: le note che stonano vanno sulla nota giusta più vicina, gli accordi prendono la forma della scala */
export function setScale(project: Project, scale: ScaleId): Project {
  if (scale === project.key.scale) return project
  const key: Key = { ...project.key, scale }
  const snapped = mapNotes(project, (notes, track) =>
    notes.map((n) => ({ ...n, pitch: midiToNote(fitToTrack(snapToScale(midiOf(n), key), track)) })),
  )
  const chords = scaleChords(key)
  const pcs = scalePcs(key)
  const slots = project.chords.slots.map((c) => {
    const chord = c ? parseChord(c) : null
    return chord ? chords[pcs.indexOf(mod12(snapToScale(60 + chord.root, key)))] : null
  })
  return { ...withSlots(snapped, slots), key }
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
      const midi = fitToTrack(root + { R: 0, 3: third, 5: fifth, 8: 12 }[token as 'R' | '3' | '5' | '8'], 'bass')
      const start = bar * STEP_COUNT + s
      const prev = notes.at(-1)
      const glide = line.glide && prev !== undefined && prev.start + prev.length === start && midiOf(prev) !== midi
      notes.push({ pitch: midiToNote(midi), start, length, velocity: 3, glide })
    })
  }
  return withNotes(project, notes)
}
