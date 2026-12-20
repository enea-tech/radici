// Basso e accordi: lo strumento della traccia (un synth di Tone.js o dei campioni) collegato al suo circuito del mixer.
// Gli strumenti nascono nel contesto del mixer: anche quando i campioni arrivano in ritardo dalla rete.
import * as Tone from 'tone'
import { isAudible } from '../core/playback'
import { INSTRUMENT_SOUNDS, type InstrumentId, type Project } from '../core/project'
import { attackSeconds, lengthSeconds, releaseSeconds } from '../core/soundMath'
import { findInstrument, type Instrument } from '../data/sounds'
import { instrumentSamples, loadInstrument, type InstrumentSamples } from './sampleBank'
import type { Mixer } from './strip'

/** quanto dura lo scivolamento del glide dell'808 */
const GLIDE_SECONDS = 0.09

type Voice = Tone.MonoSynth | Tone.PolySynth | Tone.Sampler

export interface InstrumentTrack {
  /** porta nel suono volume, mute/solo, manopole e il suono scelto */
  update(project: Project, ramp: number): void
  /** suona le note (numeri MIDI) per duration secondi; il glide vale solo coi synth del basso */
  play(midis: number[], time: number, duration: number, velocity: number, glide: boolean): void
  releaseAll(time: number): void
  dispose(): void
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// Suoni progettati con le regole della sintesi, senza ascolto: vanno giudicati a orecchio
function buildVoice(instrument: Instrument, samples: InstrumentSamples, context: Tone.BaseContext): Voice {
  switch (instrument.synth) {
    case 'reggae':
      // rotondo e profondo: un triangolo (qualche armonica, così la nota si sente anche dal telefono) chiuso da un filtro
      return new Tone.MonoSynth({
        context,
        volume: -4,
        oscillator: { type: 'triangle' },
        filter: { type: 'lowpass', Q: 1, rolloff: -24 },
        filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.35, release: 0.1, baseFrequency: 160, octaves: 2.2, exponent: 2 },
        envelope: { attack: 0.005, decay: 0.3, sustain: 0.8, release: 0.08 },
      })
    case '808':
      // sinusoide con un filo di seconda e terza armonica: il sub resta e dal telefono si capisce la nota
      return new Tone.MonoSynth({
        context,
        volume: -3,
        oscillator: { type: 'custom', partials: [1, 0.3, 0.12] },
        filter: { type: 'lowpass', Q: 0, rolloff: -12 },
        filterEnvelope: { baseFrequency: 6000, octaves: 0 },
        envelope: { attack: 0.003, decay: 0.9, sustain: 0.85, release: 0.15 },
      })
    case 'rhodes':
      // piano elettrico in FM: il modulatore alla stessa altezza si spegne presto e lascia il suono "a campana"
      return new Tone.PolySynth({
        context,
        voice: Tone.FMSynth,
        maxPolyphony: 9,
        volume: -7,
        options: {
          harmonicity: 1,
          modulationIndex: 2.5,
          oscillator: { type: 'sine' },
          modulation: { type: 'sine' },
          envelope: { attack: 0.003, decay: 1.4, sustain: 0.25, release: 0.5 },
          modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0.15, release: 0.5 },
        },
      })
    case 'organo':
      // registri tipo Hammond: la nota e le sue armoniche, acceso e spento come un interruttore
      return new Tone.PolySynth({
        context,
        voice: Tone.Synth,
        maxPolyphony: 9,
        volume: -15,
        options: {
          oscillator: { type: 'custom', partials: [1, 0.7, 0.45, 0.5, 0, 0.3, 0, 0.25] },
          envelope: { attack: 0.004, decay: 0.05, sustain: 0.9, release: 0.05 },
        },
      })
    default:
      // le note che mancano le ricava il Sampler spostando l'intonazione del campione più vicino
      return new Tone.Sampler({ context, urls: Object.fromEntries(samples), volume: instrument.track === 'bass' ? -2 : -8 })
  }
}

export function createInstrumentTrack(id: InstrumentId, mixer: Mixer): InstrumentTrack {
  const strip = mixer.addStrip()
  let voice: Voice | null = null
  let soundId = ''
  let wanted = '' // il suono che si sta scaricando
  let failed = '' // il suono che non si è scaricato
  let envelope = ''
  let latest: Project | null = null
  let disposed = false

  const setVoice = (instrument: Instrument, samples: InstrumentSamples) => {
    voice?.dispose()
    voice = buildVoice(instrument, samples, mixer.context).connect(strip.input)
    soundId = instrument.id
    envelope = ''
  }

  const fallback = findInstrument(INSTRUMENT_SOUNDS[id])!

  const track: InstrumentTrack = {
    update(project, ramp) {
      latest = project
      const ch = project[id]
      strip.update(ch, isAudible(project, ch), ramp)
      const instrument = findInstrument(ch.sound) ?? fallback
      if (instrument.id !== failed) failed = ''
      if (instrument.id === soundId) wanted = ''
      else if (instrument.id !== wanted && instrument.id !== failed) {
        const samples = instrumentSamples(instrument)
        if (samples) {
          wanted = ''
          setVoice(instrument, samples)
        } else {
          // la prima volta i campioni arrivano dalla rete: intanto resta il suono di prima
          wanted = instrument.id
          loadInstrument(instrument).then(
            (loaded) => {
              if (disposed || wanted !== instrument.id) return
              wanted = ''
              setVoice(instrument, loaded)
              if (latest) track.update(latest, 0)
            },
            (error) => {
              console.warn('Suono non scaricato:', instrument.id, error)
              if (disposed || wanted !== instrument.id) return
              wanted = ''
              failed = instrument.id
              // senza rete si sente almeno il suono di base della traccia
              if (!voice) setVoice(fallback, new Map())
            },
          )
        }
      }
      const set = strip.settings
      const key = `${set.attack}/${set.release}`
      if (voice && key !== envelope) {
        envelope = key
        // un attacco a zero vero in un synth fa "clic": almeno 3 ms
        const attack = Math.max(0.003, attackSeconds(set.attack))
        const release = releaseSeconds(set.release)
        if (voice instanceof Tone.PolySynth) voice.set({ envelope: { attack, release } })
        else if (voice instanceof Tone.MonoSynth) {
          voice.envelope.attack = attack
          voice.envelope.release = release
        } else {
          voice.attack = attackSeconds(set.attack)
          voice.release = release
        }
      }
    },

    play(midis, time, duration, velocity, glide) {
      if (!voice) return
      const set = strip.settings
      const length = lengthSeconds(set.length)
      const seconds = Math.max(0.03, length === null ? duration : Math.min(duration, length))
      const notes = midis.map((m) => hz(m + set.pitch))
      if (voice instanceof Tone.MonoSynth) {
        // Tone fa scivolare la nota solo se quella prima suona ancora in quell'istante
        voice.portamento = glide ? GLIDE_SECONDS : 0
        voice.triggerAttackRelease(notes[0], seconds, time, velocity)
      } else voice.triggerAttackRelease(notes, seconds, time, velocity)
    },

    releaseAll(time) {
      if (voice instanceof Tone.MonoSynth) voice.triggerRelease(time)
      else voice?.releaseAll(time)
    },

    dispose() {
      disposed = true
      voice?.dispose()
    },
  }
  return track
}
