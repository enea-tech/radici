// Il mixer. Ogni traccia è un piccolo circuito: suono → filtro (Tono) → spinta → canale (volume, pan),
// più due mandate verso un riverbero e un'eco in comune, tutto dentro un limiter.
// Si costruisce nel contesto audio attuale: quello dal vivo oppure quello offline dell'export.
import * as Tone from 'tone'
import { DEFAULT_SETTINGS, type Channel, type SoundSettings } from '../core/project'
import { cutoffHz, driveShape, echoSeconds, filterQ, sendGain } from '../core/soundMath'

export interface Strip {
  /** dove si collega il suono */
  input: Tone.Filter
  /** le manopole attuali, lette da chi suona */
  settings: SoundSettings
  /** porta nel circuito volume, mute/solo e manopole; ramp = secondi per arrivarci senza scatti */
  update(channel: Channel, audible: boolean, ramp: number): void
}

export interface Mixer {
  /** il contesto in cui è nato: gli strumenti creati dopo (campioni scaricati in ritardo) nascono qui */
  context: Tone.BaseContext
  addStrip(): Strip
  setTempo(bpm: number, ramp: number): void
  dispose(): void
}

type Param = { value: unknown; rampTo(value: number, time: number): unknown }
const move = (param: Param, value: number, ramp: number) => {
  if (ramp > 0) param.rampTo(value, ramp)
  else param.value = value
}

/** Crea il mixer e aspetta che il riverbero sia pronto */
export async function createMixer(): Promise<Mixer> {
  const context = Tone.getContext()
  const nodes: Tone.ToneAudioNode[] = []
  const keep = <T extends Tone.ToneAudioNode>(node: T) => {
    nodes.push(node)
    return node
  }
  const dispose = () => nodes.forEach((n) => n.dispose())

  // il limiter tiene la somma sotto 0 dB: niente distorsione quando suonano tutte
  const limiter = keep(new Tone.Limiter(-1).toDestination())
  const reverb = keep(new Tone.Reverb({ decay: 2.2, preDelay: 0.01, wet: 1 }).connect(limiter))
  const echo = keep(new Tone.FeedbackDelay({ delayTime: 0.5, maxDelay: 1, feedback: 0.35, wet: 1 }).connect(limiter))
  try {
    await reverb.ready
  } catch (error) {
    dispose()
    throw error
  }

  return {
    context,
    addStrip() {
      // le mandate le colleghiamo a mano: send/receive di Tone usano un elenco unico per tutti i contesti
      // e nell'export si romperebbero
      const channel = keep(new Tone.Channel({ context }).connect(limiter))
      const shaper = keep(new Tone.WaveShaper({ context }))
      shaper.oversample = '2x'
      shaper.connect(channel)
      // con la spinta a zero il filtro va dritto al canale (la spinta taglierebbe i picchi sopra 1)
      const filter = keep(new Tone.Filter({ context, type: 'lowpass', frequency: cutoffHz(100), Q: filterQ(0), rolloff: -12 }))
      filter.connect(channel)
      const reverbSend = keep(new Tone.Gain({ context, gain: 0 }).connect(reverb))
      const echoSend = keep(new Tone.Gain({ context, gain: 0 }).connect(echo))
      channel.connect(reverbSend)
      channel.connect(echoSend)
      let drive = 0
      const strip: Strip = {
        input: filter,
        settings: DEFAULT_SETTINGS,
        update(ch, audible, ramp) {
          const set = ch.settings
          strip.settings = set
          // un solo valore per volume e mute: il mute di Tone scambia il volume 0 per "muto"
          // e, togliendolo, rimetterebbe la traccia a tutto volume. Il mute taglia anche le code già partite.
          channel.volume.value = audible ? Tone.gainToDb(ch.volume) : -Infinity
          move(channel.pan, set.pan / 100, ramp)
          filter.type = set.filter
          move(filter.frequency, cutoffHz(set.tone), ramp)
          move(filter.Q, filterQ(set.resonance), ramp)
          move(reverbSend.gain, sendGain(set.reverb), ramp)
          move(echoSend.gain, sendGain(set.echo), ramp)
          if (set.drive !== drive) {
            if (set.drive > 0) shaper.setMap(driveShape(set.drive))
            if (set.drive > 0 !== drive > 0) {
              filter.disconnect()
              filter.connect(set.drive > 0 ? shaper : channel)
            }
            drive = set.drive
          }
        },
      }
      return strip
    },
    setTempo(bpm, ramp) {
      move(echo.delayTime, echoSeconds(bpm), ramp)
    },
    dispose,
  }
}
