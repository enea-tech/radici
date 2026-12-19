// La batteria. Ogni traccia è un piccolo circuito: suono → filtro (Tono) → spinta → canale (volume, pan),
// più due mandate verso un riverbero e un'eco in comune. Si costruisce nel contesto audio attuale:
// quello dal vivo oppure quello offline dell'export, così il WAV suona come il beat.
import * as Tone from 'tone'
import { isAudible, rollOffsets, stepLength, VELOCITY_GAIN, whoPlays, type Hit } from '../core/playback'
import { DEFAULT_SETTINGS, TRACK_IDS, type Project, type SoundSettings, type TrackId } from '../core/project'
import {
  attackSeconds,
  cutoffHz,
  driveShape,
  echoSeconds,
  filterQ,
  lengthSeconds,
  releaseSeconds,
  sendGain,
  sixteenthSeconds,
} from '../core/soundMath'
import type { SampleBank } from './sampleBank'

export interface DrumKit {
  trigger(hit: Hit, time: number): void
  /** porta nel suono volume, mute/solo, manopole ed eco a tempo; ramp = secondi per arrivarci senza scatti */
  update(project: Project, ramp?: number): void
  dispose(): void
}

interface Voice {
  source: Tone.ToneBufferSource
  start: number
  end: number
}

interface Strip {
  filter: Tone.Filter
  shaper: Tone.WaveShaper
  channel: Tone.Channel
  reverbSend: Tone.Gain
  echoSend: Tone.Gain
  settings: SoundSettings
  drive: number
  voices: Set<Voice>
}

/** Crea la batteria e aspetta che il riverbero sia pronto */
export async function createDrumKit(bank: SampleBank): Promise<DrumKit> {
  const nodes: Tone.ToneAudioNode[] = []
  const keep = <T extends Tone.ToneAudioNode>(node: T) => {
    nodes.push(node)
    return node
  }

  // il limiter tiene la somma sotto 0 dB: niente distorsione quando suonano tutte
  const limiter = keep(new Tone.Limiter(-1).toDestination())
  const reverb = keep(new Tone.Reverb({ decay: 2.2, preDelay: 0.01, wet: 1 }).connect(limiter))
  const echo = keep(new Tone.FeedbackDelay({ delayTime: 0.5, maxDelay: 1, feedback: 0.35, wet: 1 }).connect(limiter))

  // le mandate le colleghiamo a mano: send/receive di Tone usano un elenco unico per tutti i contesti
  // e nell'export si romperebbero
  const strips = Object.fromEntries(
    TRACK_IDS.map((id) => {
      const channel = keep(new Tone.Channel().connect(limiter))
      const shaper = keep(new Tone.WaveShaper())
      shaper.oversample = '2x'
      shaper.connect(channel)
      // con la spinta a zero il filtro va dritto al canale (la spinta taglierebbe i picchi sopra 1)
      const filter = keep(new Tone.Filter({ type: 'lowpass', frequency: cutoffHz(100), Q: filterQ(0), rolloff: -12 }))
      filter.connect(channel)
      const reverbSend = keep(new Tone.Gain(0).connect(reverb))
      const echoSend = keep(new Tone.Gain(0).connect(echo))
      channel.connect(reverbSend)
      channel.connect(echoSend)
      const strip: Strip = { filter, shaper, channel, reverbSend, echoSend, settings: DEFAULT_SETTINGS, drive: 0, voices: new Set() }
      return [id, strip]
    }),
  ) as Record<TrackId, Strip>

  const dispose = () => {
    for (const s of Object.values(strips)) s.voices.forEach((v) => v.source.dispose())
    nodes.forEach((n) => n.dispose())
  }

  try {
    await reverb.ready
  } catch (error) {
    dispose()
    throw error
  }

  return {
    trigger(hit, time) {
      const strip = strips[hit.trackId]
      const set = strip.settings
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
        url: buffer,
        playbackRate: rate,
        fadeIn: attackSeconds(set.attack),
        fadeOut: releaseSeconds(set.release),
        curve: 'exponential',
      }).connect(strip.filter)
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

    update(project, ramp = 0) {
      const move = (param: { value: unknown; rampTo(value: number, time: number): unknown }, value: number) => {
        if (ramp > 0) param.rampTo(value, ramp)
        else param.value = value
      }
      for (const t of project.drums.tracks) {
        const strip = strips[t.id]
        const set = t.settings
        strip.settings = set
        // un solo valore per volume e mute: il mute di Tone scambia il volume 0 per "muto"
        // e, togliendolo, rimetterebbe la traccia a tutto volume. Il mute taglia anche le code già partite.
        strip.channel.volume.value = isAudible(project, t) ? Tone.gainToDb(t.volume) : -Infinity
        move(strip.channel.pan, set.pan / 100)
        strip.filter.type = set.filter
        move(strip.filter.frequency, cutoffHz(set.tone))
        move(strip.filter.Q, filterQ(set.resonance))
        move(strip.reverbSend.gain, sendGain(set.reverb))
        move(strip.echoSend.gain, sendGain(set.echo))
        if (set.drive !== strip.drive) {
          if (set.drive > 0) strip.shaper.setMap(driveShape(set.drive))
          if (set.drive > 0 !== strip.drive > 0) {
            strip.filter.disconnect()
            strip.filter.connect(set.drive > 0 ? strip.shaper : strip.channel)
          }
          strip.drive = set.drive
        }
      }
      move(echo.delayTime, echoSeconds(project.bpm))
    },

    dispose,
  }
}

/** Programma i colpi di uno step: la stessa funzione per il beat dal vivo e per l'export */
export function playStep(kit: DrumKit, project: Project, step: number, time: number) {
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
