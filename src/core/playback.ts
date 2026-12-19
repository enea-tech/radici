// Il "quadro elettrico" del sequencer: chi suona, con che forza, quante volte.
import type { DrumTrack, Project, Roll, TrackId } from './project'

export interface Hit {
  trackId: TrackId
  sound: string
  velocity: 1 | 2 | 3
  roll: Roll
}

/** Forza del colpo → volume del campione (lineare) */
export const VELOCITY_GAIN: Record<Hit['velocity'], number> = { 1: 0.35, 2: 0.65, 3: 1 }

/** Il mute vince sempre; se qualcuno è in solo, suonano solo le tracce in solo */
export function isAudible(project: Project, track: DrumTrack): boolean {
  if (track.mute) return false
  const anySolo = project.drums.tracks.some((t) => t.solo)
  return !anySolo || track.solo
}

export function whoPlays(project: Project, step: number): Hit[] {
  return project.drums.tracks.flatMap((t) => {
    const velocity = t.steps[step]
    if (!velocity || !isAudible(project, t)) return []
    return [{ trackId: t.id, sound: t.sound, velocity, roll: t.rolls[step] }]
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
