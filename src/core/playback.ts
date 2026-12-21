// Il "quadro elettrico" del sequencer: chi suona, con che forza, quante volte.
import { chordMidis } from './music'
import { STEP_COUNT, allChannels, type Channel, type ChordRhythm, type Note, type NoteTrackId, type Project, type Roll, type TrackId } from './project'

export interface Hit {
  trackId: TrackId
  sound: string
  velocity: 1 | 2 | 3
  roll: Roll
}

/** Forza del colpo → volume del campione (lineare) */
export const VELOCITY_GAIN: Record<Hit['velocity'], number> = { 1: 0.35, 2: 0.65, 3: 1 }

/** Il mute vince sempre; se qualcuno è in solo (batteria o strumenti), suonano solo le tracce in solo */
export function isAudible(project: Project, track: Channel): boolean {
  if (track.mute) return false
  const anySolo = allChannels(project).some((t) => t.solo)
  return !anySolo || track.solo
}

export function whoPlays(project: Project, step: number): Hit[] {
  return project.drums.tracks.flatMap((t) => {
    const velocity = t.steps[step]
    if (!velocity || !isAudible(project, t)) return []
    return [{ trackId: t.id, sound: t.sound, velocity, roll: t.rolls[step] }]
  })
}

export interface PadHit {
  pad: number
  velocity: 1 | 2 | 3
  roll: Roll
}

/** I pad del sampler che suonano in uno step (0-15) */
export function padsPlaying(project: Project, step: number): PadHit[] {
  const s = project.sampler
  if (!s.sound || !isAudible(project, s)) return []
  return s.pads.flatMap((row, pad) => {
    const velocity = row.steps[step]
    return velocity ? [{ pad, velocity, roll: row.rolls[step] }] : []
  })
}

/**
 * Durata vera di uno step con lo swing di Tone: i sedicesimi dispari partono in ritardo
 * di 2/3 × swing, quindi gli step pari si allungano e i dispari si accorciano.
 */
export function stepLength(step: number, stepSeconds: number, swing: number): number {
  const ritardo = (2 / 3) * stepSeconds * (swing / 100)
  return step % 2 ? stepSeconds - ritardo : stepSeconds + ritardo
}

/** Quando parte lo step n (contato dall'inizio del beat), con lo stesso swing di Tone: serve all'export */
export function stepStart(n: number, stepSeconds: number, swing: number): number {
  return n * stepSeconds + (n % 2 ? (2 / 3) * stepSeconds * (swing / 100) : 0)
}

/** Quando cade ogni colpo della raffica, in secondi dall'inizio dello step */
export function rollOffsets(roll: Roll, stepSeconds: number): number[] {
  return Array.from({ length: roll }, (_, i) => (i * stepSeconds) / roll)
}

/** Lo step dentro il giro di basso e accordi: il contatore del sequencer gira sempre, il giro si ripete */
export const loopStep = (project: Project, step: number) => step % (project.bars * STEP_COUNT)

/** La nota del basso o della melodia che parte in questo step, se c'è */
export const noteStartAt = (project: Project, step: number, track: NoteTrackId): Note | undefined =>
  project[track].notes.find((n) => n.start === loopStep(project, step))

export interface ChordHit {
  /** le note dell'accordo, numeri MIDI */
  midis: number[]
  /** quanti step dura */
  length: number
}

/** L'accordo che parte in questo step secondo il ritmo: 'x' colpisce, i '-' dopo lo tengono */
export function chordHitAt(project: Project, step: number, rhythm: ChordRhythm): ChordHit | null {
  const at = loopStep(project, step)
  const s = at % STEP_COUNT
  if (rhythm.pattern[s] !== 'x') return null
  const slot = project.chords.slots[Math.floor(at / STEP_COUNT) * 2 + (s >= 8 ? 1 : 0)]
  if (!slot) return null
  let length = 1
  // il colpo si ferma a metà battuta: lì può cambiare accordo
  while (rhythm.pattern[s + length] === '-' && (s + length) % 8 !== 0) length++
  return { midis: chordMidis(slot), length }
}

/** Quanto dura, in secondi, un tratto di step che parte dallo step n (contato dall'inizio), swing compreso */
export const spanSeconds = (n: number, steps: number, stepSeconds: number, swing: number) =>
  stepStart(n + steps, stepSeconds, swing) - stepStart(n, stepSeconds, swing)
