// Basso, accordi e melodia: lo strumento della traccia (un synth di Tone.js o dei campioni) collegato al suo circuito del mixer.
// Gli strumenti nascono nel contesto del mixer: anche quando i campioni arrivano in ritardo dalla rete.
import * as Tone from 'tone'
import { isAudible } from '../core/playback'
import { INSTRUMENT_SOUNDS, type InstrumentId, type Project } from '../core/project'
import { attackSeconds, lengthSeconds, releaseSeconds } from '../core/soundMath'
import { findInstrument, type Instrument } from '../data/sounds'
import { instrumentSamples, loadInstrument, type InstrumentSamples } from './sampleBank'
import type { Mixer } from './strip'

/** quanto dura lo scivolamento del glide (808 e synth lead) */
const GLIDE_SECONDS = 0.09

type Voice = Tone.MonoSynth | Tone.PolySynth | Tone.Sampler

export interface InstrumentTrack {
  /** porta nel suono volume, mute/solo, manopole e il suono scelto; time = da quando (cambio di pattern) */
  update(project: Project, ramp: number, time?: number): void
  /** suona le note (numeri MIDI) del beat per duration secondi; il glide vale solo coi synth a una voce */
  play(midis: number[], time: number, duration: number, velocity: number, glide: boolean): void
  /** come play, ma con la voce "dal vivo": una prova non cancella le note del beat già programmate */
  preview(midis: number[], time: number, duration: number, velocity: number): void
  /** tastiera e MIDI: la nota parte subito e suona finché non arriva noteOff (una alla volta) */
  noteOn(midi: number, velocity: number): void
  noteOff(midi: number): void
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
    case 'lead':
      // dente di sega (tante armoniche: si sente sopra il beat) con un filtro che si apre all'attacco
      return new Tone.MonoSynth({
        context,
        volume: -13,
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', Q: 2, rolloff: -24 },
        filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.2, baseFrequency: 600, octaves: 3, exponent: 2 },
        envelope: { attack: 0.005, decay: 0.2, sustain: 0.8, release: 0.15 },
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
  let live: Voice | null = null // la seconda voce, per tastiera, MIDI e prove
  let held: { midi: number; hz: number } | null = null // la nota tenuta sulla tastiera
  let lastLive = 0
  // due tocchi nello stesso istante: Tone vuole che sulla stessa voce ogni nota parta dopo la precedente
  const liveTime = (time: number) => (lastLive = Math.max(time, lastLive + 0.002))
  let soundId = ''
  let wanted = '' // il suono che si sta scaricando
  let failed = '' // il suono che non si è scaricato
  let envelope = ''
  let latest: Project | null = null
  let disposed = false

  const setVoice = (instrument: Instrument, samples: InstrumentSamples) => {
    // le note già programmate sulla voce vecchia (fine del pattern di prima) finiscono di suonare: si spegne dopo 4 s
    const old = [voice, live]
    if (voice || live) mixer.context.setTimeout(() => old.forEach((v) => v?.dispose()), 4)
    voice = buildVoice(instrument, samples, mixer.context).connect(strip.input)
    live = buildVoice(instrument, samples, mixer.context).connect(strip.input)
    held = null
    soundId = instrument.id
    envelope = ''
  }

  const fallback = findInstrument(INSTRUMENT_SOUNDS[id])!

  const playOn = (v: Voice, midis: number[], time: number, duration: number, velocity: number, glide: boolean) => {
    const set = strip.settings
    const length = lengthSeconds(set.length)
    const seconds = Math.max(0.03, length === null ? duration : Math.min(duration, length))
    const notes = midis.map((m) => hz(m + set.pitch))
    if (v instanceof Tone.MonoSynth) {
      // Tone fa scivolare la nota solo se quella prima suona ancora in quell'istante
      v.portamento = glide ? GLIDE_SECONDS : 0
      v.triggerAttackRelease(notes[0], seconds, time, velocity)
    } else v.triggerAttackRelease(notes, seconds, time, velocity)
  }

  const track: InstrumentTrack = {
    update(project, ramp, time) {
      latest = project
      const ch = project[id]
      strip.update(ch, isAudible(project, ch), ramp, time)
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
      if (voice && live && key !== envelope) {
        envelope = key
        // un attacco a zero vero in un synth fa "clic": almeno 3 ms
        const attack = Math.max(0.003, attackSeconds(set.attack))
        const release = releaseSeconds(set.release)
        for (const v of [voice, live]) {
          if (v instanceof Tone.PolySynth) v.set({ envelope: { attack, release } })
          else if (v instanceof Tone.MonoSynth) {
            v.envelope.attack = attack
            v.envelope.release = release
          } else {
            v.attack = attackSeconds(set.attack)
            v.release = release
          }
        }
      }
    },

    play(midis, time, duration, velocity, glide) {
      if (voice) playOn(voice, midis, time, duration, velocity, glide)
    },

    preview(midis, time, duration, velocity) {
      if (live) playOn(live, midis, liveTime(time), duration, velocity, false)
    },

    noteOn(midi, velocity) {
      if (!live) return
      const now = liveTime(live.immediate())
      const note = { midi, hz: hz(midi + strip.settings.pitch) }
      if (live instanceof Tone.MonoSynth) {
        live.portamento = 0
        live.triggerAttack(note.hz, now, velocity)
      } else {
        // una nota alla volta anche coi campioni: la nuova ferma quella di prima
        if (held) live.triggerRelease(held.hz, now)
        live.triggerAttack(note.hz, now, velocity)
      }
      held = note
    },

    noteOff(midi) {
      // si lascia un tasto che è già stato sostituito da un altro: la nota nuova continua
      if (!live || held?.midi !== midi) return
      // mai prima dell'attacco: una nota lasciata prima di partire resterebbe accesa
      const now = liveTime(live.immediate())
      if (live instanceof Tone.MonoSynth) live.triggerRelease(now)
      else live.triggerRelease(held.hz, now)
      held = null
    },

    releaseAll(time) {
      for (const v of [voice, live]) {
        if (v instanceof Tone.MonoSynth) v.triggerRelease(time)
        else v?.releaseAll(time)
      }
      held = null
    },

    dispose() {
      disposed = true
      voice?.dispose()
      live?.dispose()
    },
  }
  return track
}
