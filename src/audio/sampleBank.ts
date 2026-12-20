// Il magazzino dei suoni: i campioni 808 scaricati una volta sola e le percussioni sintetizzate
// "registrate" in un buffer. Lo usano sia il beat dal vivo sia l'export WAV.
import * as Tone from 'tone'
import { noteToMidi } from '../core/music'
import { SOUNDS, type Instrument, type Sound } from '../data/sounds'

const SAMPLE_URL = `${import.meta.env.BASE_URL}samples/tr808/`

export interface SampleBank {
  /** il suono pronto da suonare, oppure una sua copia al contrario */
  get(id: string, reverse: boolean): Tone.ToneAudioBuffer | undefined
}

/** Toglie il silenzio finale (sotto -66 dB): al contrario il suono deve partire subito */
function trimTail(buffer: Tone.ToneAudioBuffer): Tone.ToneAudioBuffer {
  let last = 0
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = data.length - 1; i > last; i--) {
      if (Math.abs(data[i]) > 0.0005) {
        last = i
        break
      }
    }
  }
  const end = Math.min(buffer.duration, (last + 1) / buffer.sampleRate + 0.01)
  return end < buffer.duration - 0.02 ? buffer.slice(0, end) : buffer
}

// Le percussioni sintetizzate suonano una volta in un contesto offline e diventano campioni:
// così intonazione, lunghezza e "al contrario" funzionano come sulla 808.
function renderSynth(kind: NonNullable<Sound['synth']>): Promise<Tone.ToneAudioBuffer> {
  return Tone.Offline(() => {
    if (kind === 'bongo') {
      // pelle piccola e tesa, il suono scende di poco e si spegne subito
      new Tone.MembraneSynth({
        pitchDecay: 0.008,
        octaves: 2,
        envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
        volume: -6,
      })
        .toDestination()
        .triggerAttackRelease('G4', 0.1, 0)
    } else if (kind === 'darbuka') {
      // corpo accordato più un colpetto di rumore per il "tek" sul bordo
      new Tone.MembraneSynth({
        pitchDecay: 0.01,
        octaves: 3,
        envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
        volume: -6,
      })
        .toDestination()
        .triggerAttackRelease('D4', 0.08, 0)
      new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.01 },
        volume: -14,
      })
        .toDestination()
        .triggerAttackRelease(0.03, 0)
    } else {
      // tamburello della pizzica: la pelle grande e morbida...
      new Tone.MembraneSynth({
        pitchDecay: 0.02,
        octaves: 1.5,
        envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
        volume: -12,
      })
        .toDestination()
        .triggerAttackRelease('A2', 0.1, 0)
      // ...e i sonagli: rumore acuto che rimbalza tre volte, più un riflesso metallico
      const sonagli = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.002, decay: 0.09, sustain: 0, release: 0.05 },
        volume: -10,
      }).connect(new Tone.Filter(6000, 'highpass').toDestination())
      sonagli.triggerAttackRelease(0.06, 0, 1)
      sonagli.triggerAttackRelease(0.05, 0.02, 0.6)
      sonagli.triggerAttackRelease(0.05, 0.045, 0.35)
      new Tone.MetalSynth({
        envelope: { attack: 0.001, decay: 0.25, release: 0.1 },
        harmonicity: 5.1,
        modulationIndex: 24,
        resonance: 8000,
        octaves: 1,
        volume: -28,
      })
        .toDestination()
        .triggerAttackRelease(300, 0.15, 0, 0.6)
    }
  }, 0.6)
}

let loading: Promise<SampleBank> | null = null

async function load(): Promise<SampleBank> {
  const buffers = new Map<string, Tone.ToneAudioBuffer>()
  // un'attesa per file: se uno non si scarica, l'errore arriva (Tone.loaded() non lo vedrebbe)
  await Promise.all(
    SOUNDS.filter((s) => s.file).map(async (s) => {
      buffers.set(s.id, trimTail(await Tone.ToneAudioBuffer.fromUrl(SAMPLE_URL + s.file)))
    }),
  )
  // uno alla volta: Tone.Offline cambia il contesto audio di tutta l'app mentre calcola
  for (const s of SOUNDS) {
    if (s.synth) buffers.set(s.id, trimTail(await renderSynth(s.synth)))
  }
  const reversed = new Map<string, Tone.ToneAudioBuffer>()
  return {
    get(id, reverse) {
      const buffer = buffers.get(id)
      if (!reverse || !buffer) return buffer
      let copy = reversed.get(id)
      if (!copy) {
        // una copia: il reverse di Tone gira i dati sul posto e rovinerebbe l'originale
        copy = buffer.slice(0)
        copy.reverse = true
        reversed.set(id, copy)
      }
      return copy
    },
  }
}

/** Carica tutto la prima volta; dopo restituisce lo stesso magazzino. Se fallisce si può riprovare. */
export function loadBank(): Promise<SampleBank> {
  loading ??= load().catch((error) => {
    loading = null
    throw error
  })
  return loading
}

const INSTRUMENT_URL = `${import.meta.env.BASE_URL}samples/strumenti/`

/** Campioni di uno strumento: numero MIDI della nota → suono */
export type InstrumentSamples = Map<number, Tone.ToneAudioBuffer>

const instrumentLoads = new Map<string, Promise<InstrumentSamples>>()
const instrumentReady = new Map<string, InstrumentSamples>()

/** I campioni già scaricati di uno strumento (vuoto per i synth, undefined se non ancora pronti) */
export function instrumentSamples(instrument: Instrument): InstrumentSamples | undefined {
  return instrument.samples ? instrumentReady.get(instrument.id) : new Map()
}

/** Scarica i campioni di uno strumento la prima volta che serve; se fallisce si può riprovare */
export function loadInstrument(instrument: Instrument): Promise<InstrumentSamples> {
  const { samples } = instrument
  if (!samples) return Promise.resolve(new Map())
  let loading = instrumentLoads.get(instrument.id)
  if (!loading) {
    loading = Promise.all(
      samples.files.map(async (file) => {
        // "As1" → La#1: il nome del file usa la "s" al posto del diesis
        const midi = noteToMidi(file.replace('s', '#'))!
        return [midi, await Tone.ToneAudioBuffer.fromUrl(`${INSTRUMENT_URL}${samples.folder}/${file}.mp3`)] as const
      }),
    ).then(
      (entries) => {
        const map: InstrumentSamples = new Map(entries)
        instrumentReady.set(instrument.id, map)
        return map
      },
      (error) => {
        instrumentLoads.delete(instrument.id)
        throw error
      },
    )
    instrumentLoads.set(instrument.id, loading)
  }
  return loading
}
