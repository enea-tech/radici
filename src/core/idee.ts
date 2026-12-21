// Il generatore di idee: batteria, accordi, basso e melodia a caso, ma dentro le regole di ogni genere.
// Niente intelligenza artificiale: regole musicali e un dado ripetibile (lo stesso seme dà la stessa idea).
import { chordMidis, midiToNote, mod12, rootPc, scaleChords, scalePcs, type ScaleId } from './music'
import { bassFromChords, loopSteps, midiOf, NOTE_RANGE, setBars, trackBase } from './parts'
import {
  applyKit,
  STEP_COUNT,
  stepsFromText,
  TRACK_IDS,
  type Bars,
  type BassLine,
  type Kit,
  type Note,
  type Project,
  type Roll,
  type TrackId,
  type Velocity,
} from './project'

export type IdeaPart = 'drums' | 'bass' | 'chords' | 'lead'
export const IDEA_PARTS: readonly IdeaPart[] = ['drums', 'bass', 'chords', 'lead']

/** Le regole di un genere per il generatore */
export interface StyleRule {
  id: string
  name: string
  bpm: number
  swing: number
  kit: Kit
  /** la parte fissa della batteria, quella che fa riconoscere il genere: se ne sceglie una */
  skeletons: Partial<Record<TrackId, string>>[]
  /** gli ornamenti: per ogni traccia le righe possibili ('' = niente) */
  ornaments: Partial<Record<TrackId, string[]>>
  /** dove possono cadere i colpi fantasma (piano) */
  ghosts?: { track: TrackId; steps: number[] }
  /** dove possono cadere le raffiche (trap) */
  rolls?: { track: TrackId; steps: number[] }
  /** ritmi degli accordi possibili */
  rhythms: string[]
  /** il suono degli accordi per ogni ritmo (skank = chitarra, bubble = organo…) */
  chordSounds: Record<string, string>
  bassLines: BassLine[]
  bassSound: string
  /** battute del giro di accordi */
  bars: Bars
  /** 0-1: quanto è fitta la melodia (probabilità di una nota su ogni ottavo) */
  density: number
}

export type Dice = () => number

/** Un dado ripetibile (mulberry32): da 0 a 1, sempre la stessa sequenza per lo stesso seme */
export function dice(seed: number): Dice {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(list: readonly T[], d: Dice): T => list[Math.floor(d() * list.length)]

/** Batteria: lo scheletro del genere resta, cambiano hi-hat, percussioni, colpi fantasma e raffiche. Prende anche il kit */
export function drumIdea(project: Project, rule: StyleRule, d: Dice): Project {
  const rows: Partial<Record<TrackId, string>> = { ...pick(rule.skeletons, d) }
  for (const track of TRACK_IDS) {
    const options = rule.ornaments[track]
    if (rows[track] || !options) continue
    const row = pick(options, d)
    if (row) rows[track] = row
  }
  const withKit = applyKit(project, rule.kit)
  const tracks = withKit.drums.tracks.map((t) => {
    const text = rows[t.id]
    const steps: Velocity[] = text ? stepsFromText(text) : Array<Velocity>(STEP_COUNT).fill(0)
    const rolls: Roll[] = Array<Roll>(STEP_COUNT).fill(1)
    if (rule.ghosts?.track === t.id) {
      for (const s of rule.ghosts.steps) if (steps[s] === 0 && d() < 0.35) steps[s] = 1
    }
    if (rule.rolls?.track === t.id) {
      const accesi = rule.rolls.steps.filter((s) => steps[s] > 0)
      for (const s of accesi) if (d() < 0.4) rolls[s] = pick([2, 3, 4] as const, d)
      // nella trap almeno una raffica c'è sempre
      if (accesi.length && !rolls.some((r) => r > 1)) rolls[pick(accesi, d)] = pick([2, 3, 4] as const, d)
    }
    return { ...t, steps, rolls }
  })
  return { ...withKit, drums: { ...withKit.drums, tracks } }
}

// Dove può andare ogni accordo (gradi della scala, 1 = casa): le strade più battute di questi generi
const NEXT: Record<ScaleId, Record<number, number[]>> = {
  minore: { 1: [4, 6, 7, 5, 3], 3: [6, 7, 4], 4: [1, 5, 7, 6], 5: [1, 6], 6: [7, 3, 4, 5], 7: [1, 6, 3] },
  maggiore: { 1: [4, 5, 6, 2], 2: [5, 4], 3: [6, 4], 4: [5, 1, 2], 5: [1, 6, 4], 6: [4, 2, 5] },
  // nella scala araba si usano gli accordi maggiori e minori: 1, 2, 4 e 7
  araba: { 1: [2, 4, 7], 2: [1], 4: [2, 1, 7], 7: [2, 1] },
}

/** Una catena di gradi che parte da casa e alla fine ci può tornare: il giro si chiude bene quando ricomincia */
export function chordChain(scale: ScaleId, length: number, d: Dice): number[] {
  const next = NEXT[scale]
  for (let tries = 0; tries < 50; tries++) {
    const chain = [1]
    while (chain.length < length) chain.push(pick(next[chain[chain.length - 1]], d))
    if (length === 1 || next[chain[chain.length - 1]].includes(1)) return chain
  }
  return Array<number>(length).fill(1)
}

/** Accordi: un accordo per battuta, col ritmo e il suono del genere. Il giro non si accorcia mai */
export function chordIdea(project: Project, rule: StyleRule, d: Dice): Project {
  const bars = Math.max(project.bars, rule.bars) as Bars
  const p = setBars(project, bars)
  const chords = scaleChords(p.key)
  const chain = chordChain(p.key.scale, rule.bars, d)
  const slots = Array.from({ length: bars * 2 }, (_, i) => chords[chain[Math.floor(i / 2) % chain.length] - 1])
  const rhythm = pick(rule.rhythms, d)
  return { ...p, chords: { ...p.chords, slots, rhythm, sound: rule.chordSounds[rhythm] ?? p.chords.sound } }
}

/** Basso: segue gli accordi con una linea del genere; ogni tanto salta all'ottava sopra */
export function bassIdea(project: Project, rule: StyleRule, d: Dice): Project {
  const p = bassFromChords(project, pick(rule.bassLines, d))
  const { max } = NOTE_RANGE.bass
  const notes = p.bass.notes.map((n) => {
    const midi = midiOf(n)
    // il primo colpo della battuta resta la nota dell'accordo
    return n.start % STEP_COUNT !== 0 && d() < 0.2 && midi + 12 <= max ? { ...n, pitch: midiToNote(midi + 12) } : n
  })
  return { ...p, bass: { ...p.bass, notes, sound: rule.bassSound } }
}

/** Le note (0-11) dell'accordo che suona nello step; una casella vuota vale come l'accordo di casa */
export function chordTonesAt(project: Project, step: number): number[] {
  const symbol = project.chords.slots[Math.floor(step / 8)] ?? scaleChords(project.key)[0]
  return chordMidis(symbol).map(mod12)
}

const nearest = (options: number[], target: number) =>
  options.reduce((best, m) => (Math.abs(m - target) < Math.abs(best - target) ? m : best), options[0])

/**
 * Melodia: una frase di 1-2 battute ripetuta per tutto il giro, con un finale diverso.
 * Sui battiti le note dell'accordo, in mezzo note vicine della scala (si sale e si scende a piccoli passi).
 */
export function leadIdea(project: Project, rule: StyleRule, d: Dice): Project {
  const end = loopSteps(project)
  const pcs = scalePcs(project.key)
  const center = trackBase(project.key, 'lead') + 12
  const pool: number[] = []
  for (let m = center - 5; m <= center + 12; m++) if (pcs.includes(mod12(m))) pool.push(m)
  const tonesIn = (step: number) => {
    const tones = chordTonesAt(project, step)
    return pool.filter((m) => tones.includes(mod12(m)))
  }
  const strong = (step: number) => step % 4 === 0

  const phrase = Math.min(2, project.bars) * STEP_COUNT
  let onsets: number[] = []
  for (let s = 0; s < phrase; s += 2) if (d() < rule.density) onsets.push(s)
  if (onsets.length < 3) onsets = [0, 6, 8, 12].filter((s) => s < phrase)

  // la prima volta si inventano le altezze
  let prev = center
  const first = onsets.map((s) => {
    if (strong(s)) {
      const tones = tonesIn(s).sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev))
      prev = pick(tones.slice(0, 2), d)
    } else {
      const i = pool.indexOf(nearest(pool, prev))
      prev = pool[Math.min(pool.length - 1, Math.max(0, i + pick([-2, -1, -1, 1, 1, 2], d)))]
    }
    return prev
  })

  // le volte dopo la frase si ripete; sui battiti, se l'accordo è cambiato, va sulla sua nota più vicina
  const starts: { start: number; midi: number }[] = []
  for (let k = 0; k < end; k += phrase) {
    onsets.forEach((s, j) => {
      const start = k + s
      const tones = tonesIn(start)
      const midi = strong(start) && !tones.includes(first[j]) ? nearest(tones, first[j]) : first[j]
      starts.push({ start, midi })
    })
  }
  // la risposta: l'ultima nota va sulla nota dell'accordo più vicina alla nota di casa
  const last = starts[starts.length - 1]
  const home = nearest(
    pool.filter((m) => mod12(m) === mod12(rootPc(project.key.root))),
    center,
  )
  last.midi = nearest(tonesIn(last.start), home)

  const notes: Note[] = starts.map(({ start, midi }, i) => {
    const next = starts[i + 1]?.start ?? end
    return { pitch: midiToNote(midi), start, length: Math.max(1, Math.min(next - start, 4)), velocity: strong(start) ? 3 : 2, glide: false }
  })
  return { ...project, lead: { ...project.lead, notes } }
}

/** Un'idea nel pattern aperto: solo le parti scelte cambiano, il resto resta com'è */
export function idea(project: Project, rule: StyleRule, parts: readonly IdeaPart[], seed: number): Project {
  const d = dice(seed)
  let p = project
  if (parts.includes('drums')) p = drumIdea(p, rule, d)
  if (parts.includes('chords')) p = chordIdea(p, rule, d)
  if (parts.includes('bass')) p = bassIdea(p, rule, d)
  if (parts.includes('lead')) p = leadIdea(p, rule, d)
  return p
}
