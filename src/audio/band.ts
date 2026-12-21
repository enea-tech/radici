// La band: batteria, basso, accordi, melodia e sampler sullo stesso mixer. La stessa per il beat dal vivo e per l'export,
// così il WAV suona come l'app.
import { midiOf, NOTE_TRACKS } from '../core/parts'
import { chordHitAt, noteStartAt, isAudible, padsPlaying, rollOffsets, spanSeconds, stepLength, VELOCITY_GAIN } from '../core/playback'
import { STEP_COUNT, type Project } from '../core/project'
import { sixteenthSeconds } from '../core/soundMath'
import { findRhythm } from '../data/parts'
import { createDrumKit, playDrums, type DrumKit } from './drumKit'
import { createInstrumentTrack, type InstrumentTrack } from './instruments'
import type { SampleBank } from './sampleBank'
import { createSampler, type SamplerAudio } from './sampler'
import { createMixer, type Mixer } from './strip'

/** gli accordi stanno un passo dietro, in levare: un po' più piano del basso */
const CHORD_VELOCITY = 0.8

export interface Band {
  drums: DrumKit
  bass: InstrumentTrack
  chords: InstrumentTrack
  lead: InstrumentTrack
  sampler: SamplerAudio
  /** master, effetti dub e VU */
  mixer: Mixer
  /** time = da quando valgono suoni e manopole (cambio di pattern nella canzone); senza, da subito */
  update(project: Project, ramp?: number, time?: number): void
  releaseAll(time: number): void
  dispose(): void
}

/** Costruisce la band nel contesto audio attuale e aspetta che il riverbero sia pronto */
export async function createBand(bank: SampleBank): Promise<Band> {
  const mixer = await createMixer()
  const drums = createDrumKit(bank, mixer)
  const bass = createInstrumentTrack('bass', mixer)
  const chords = createInstrumentTrack('chords', mixer)
  const lead = createInstrumentTrack('lead', mixer)
  const sampler = createSampler(mixer)
  const instruments = [bass, chords, lead]
  return {
    drums,
    bass,
    chords,
    lead,
    sampler,
    mixer,
    update(project, ramp = 0, time) {
      drums.update(project, ramp, time)
      for (const i of instruments) i.update(project, ramp, time)
      sampler.update(project, ramp, time)
      mixer.setMix(project.mix, project.bpm, ramp)
    },
    releaseAll(time) {
      for (const i of instruments) i.releaseAll(time)
      sampler.releaseAll(time)
    },
    dispose() {
      drums.dispose()
      for (const i of instruments) i.dispose()
      sampler.dispose()
      mixer.dispose()
    },
  }
}

// se il telefono rallenta, Tone rifiuta una nota "nel passato": si perde quella nota, non lo step
function safely(play: () => void) {
  try {
    play()
  } catch (error) {
    console.warn('Nota saltata:', error)
  }
}

/** Programma tutto quello che suona nello step n, contato dall'inizio: il giro di basso e accordi si ripete da solo */
export function playStep(band: Band, project: Project, n: number, time: number) {
  playDrums(band.drums, project, n % STEP_COUNT, time)
  const sixteenth = sixteenthSeconds(project.bpm)
  // i pad del sampler: come la batteria, una battuta che si ripete, con le raffiche
  const step = n % STEP_COUNT
  for (const hit of padsPlaying(project, step)) {
    for (const offset of rollOffsets(hit.roll, stepLength(step, sixteenth, project.swing))) {
      safely(() => band.sampler.trigger(hit.pad, VELOCITY_GAIN[hit.velocity], time + offset))
    }
  }
  for (const id of NOTE_TRACKS) {
    const note = noteStartAt(project, n, id)
    if (note && isAudible(project, project[id])) {
      const seconds = spanSeconds(n, note.length, sixteenth, project.swing)
      safely(() => band[id].play([midiOf(note)], time, seconds, VELOCITY_GAIN[note.velocity], note.glide))
    }
  }
  const hit = chordHitAt(project, n, findRhythm(project.chords.rhythm))
  if (hit && isAudible(project, project.chords)) {
    const seconds = spanSeconds(n, hit.length, sixteenth, project.swing)
    safely(() => band.chords.play(hit.midis, time, seconds, CHORD_VELOCITY, false))
  }
}
