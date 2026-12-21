// La batteria: 8 tracce di campioni, ognuna sul suo circuito del mixer (strip.ts).
// Ogni colpo è un ToneBufferSource nuovo, nel contesto del mixer: dal vivo o offline per l'export.
import * as Tone from 'tone'
import { isAudible, rollOffsets, stepLength, VELOCITY_GAIN, whoPlays, type Hit } from '../core/playback'
import { TRACK_IDS, type Project, type TrackId } from '../core/project'
import { attackSeconds, lengthSeconds, releaseSeconds, sixteenthSeconds } from '../core/soundMath'
import type { SampleBank } from './sampleBank'
import type { Mixer, Strip } from './strip'

export interface DrumKit {
  trigger(hit: Hit, time: number): void
  /** porta nei circuiti volume, mute/solo e manopole; ramp = secondi per arrivarci senza scatti, time = da quando */
  update(project: Project, ramp: number, time?: number): void
  dispose(): void
}

interface Voice {
  source: Tone.ToneBufferSource
  start: number
  end: number
}

interface DrumStrip {
  strip: Strip
  voices: Set<Voice>
}

export function createDrumKit(bank: SampleBank, mixer: Mixer): DrumKit {
  const strips = Object.fromEntries(TRACK_IDS.map((id) => [id, { strip: mixer.addStrip(), voices: new Set() }])) as Record<
    TrackId,
    DrumStrip
  >

  return {
    trigger(hit, time) {
      const strip = strips[hit.trackId]
      const set = strip.strip.settings
      const buffer = bank.get(hit.sound, set.reverse)
      if (!buffer) return
      // l'hi-hat chiuso taglia quello aperto, come sulla 808 vera
      if (hit.trackId === 'closedHat') {
        for (const v of strips.openHat.voices) {
          if (v.start < time && time < v.end) {
            v.source.stop(time)
            v.end = time
          }
        }
      }
      const rate = 2 ** (set.pitch / 12) // l'intonazione cambia la velocità di lettura, come un giradischi
      const full = buffer.duration / rate
      const length = lengthSeconds(set.length)
      const source = new Tone.ToneBufferSource({
        context: mixer.context,
        url: buffer,
        playbackRate: rate,
        fadeIn: attackSeconds(set.attack),
        fadeOut: releaseSeconds(set.release),
        curve: 'exponential',
      }).connect(strip.strip.input)
      const voice: Voice = { source, start: time, end: time + Math.min(length ?? full, full) }
      strip.voices.add(voice)
      // con onended impostato Tone libera la sorgente da solo quando finisce
      source.onended = () => strip.voices.delete(voice)
      try {
        source.start(time, 0, length !== null && length < full ? length : undefined, VELOCITY_GAIN[hit.velocity])
      } catch (error) {
        // un colpo che non parte non deve restare appeso
        strip.voices.delete(voice)
        source.dispose()
        throw error
      }
    },

    update(project, ramp, time) {
      for (const t of project.drums.tracks) strips[t.id].strip.update(t, isAudible(project, t), ramp, time)
    },

    dispose() {
      for (const s of Object.values(strips)) s.voices.forEach((v) => v.source.dispose())
    },
  }
}

/** Programma i colpi della batteria in uno step (0-15) */
export function playDrums(kit: DrumKit, project: Project, step: number, time: number) {
  // la raffica riempie lo step com'è davvero, cioè allungato o accorciato dallo swing
  const length = stepLength(step, sixteenthSeconds(project.bpm), project.swing)
  for (const hit of whoPlays(project, step)) {
    for (const offset of rollOffsets(hit.roll, length)) {
      try {
        kit.trigger(hit, time + offset)
      } catch (error) {
        // se il telefono rallenta, Tone rifiuta un colpo "nel passato": si perde quel colpo, non lo step
        console.warn('Colpo saltato:', error)
      }
    }
  }
}
