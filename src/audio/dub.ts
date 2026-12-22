// Gli effetti dub, fatti in casa con i pezzi di Tone: l'eco "a nastro", la molla, il suo colpo e la sirena.
// Progettati con le regole della sintesi, senza ascolto: vanno giudicati a orecchio.
import * as Tone from 'tone'

type Context = Tone.BaseContext

// Filtri dentro gli anelli: senza gobba (Butterworth), così non alzano mai il suono e ogni giro esce più piano.
// Il browser legge il Q di passa-basso e passa-alto in dB: col Q 1 di Tone.Filter la gobba (+2 dB) faceva
// crescere molla ed eco all'infinito, come un microfono davanti alla cassa. Tone.Filter non accetta Q sotto 0.
const NO_GOBBA = 20 * Math.log10(Math.SQRT1_2)
const loopFilter = (context: Context, type: 'lowpass' | 'highpass', frequency: number) =>
  new Tone.BiquadFilter({ context, type, frequency, Q: NO_GOBBA })

/** Un pezzo di circuito con un ingresso e un'uscita */
export interface Effect {
  input: Tone.Gain
  output: Tone.ToneAudioNode
  dispose(): void
}

/**
 * Eco a nastro: un anello ritardo → filtri → ritorno. I filtri stanno dentro l'anello,
 * così ogni ripetizione esce più scura e più sottile della precedente, come su un nastro consumato.
 */
export function createEcho(context: Context): Effect & { delay: Tone.Delay; feedback: Tone.Gain } {
  const input = new Tone.Gain({ context })
  const sum = new Tone.Gain({ context })
  // 1,1 s basta per un quarto a 60 BPM, il tempo più lungo che l'app permette
  const delay = new Tone.Delay({ context, delayTime: 0.5, maxDelay: 1.1 })
  const highpass = loopFilter(context, 'highpass', 150)
  const lowpass = loopFilter(context, 'lowpass', 3000)
  const feedback = new Tone.Gain({ context, gain: 0.35 })
  input.connect(sum)
  sum.chain(delay, highpass, lowpass, feedback, sum)
  const nodes = [input, sum, delay, highpass, lowpass, feedback]
  return { input, output: lowpass, delay, feedback, dispose: () => nodes.forEach((n) => n.dispose()) }
}

/**
 * Riverbero a molla: due anelli corti (sinistra e destra) con dentro dei filtri passa-tutto.
 * I passa-tutto ritardano gli alti più dei bassi: è la "dispersione" che fa il boing metallico della molla.
 * La banda è stretta (250 Hz - 4 kHz) come in una molla vera.
 */
export function createSpring(context: Context): Effect {
  const input = new Tone.Gain({ context })
  const output = new Tone.Gain({ context, gain: 0.7 })
  const band = [
    new Tone.Filter({ context, type: 'highpass', frequency: 250 }),
    new Tone.Filter({ context, type: 'lowpass', frequency: 4000 }),
  ]
  input.chain(...band)
  const nodes: Tone.ToneAudioNode[] = [input, output, ...band]
  for (const [seconds, pan, shift] of [
    [0.033, -0.6, 1],
    [0.041, 0.6, 1.13],
  ]) {
    const sum = new Tone.Gain({ context })
    const delay = new Tone.Delay({ context, delayTime: seconds, maxDelay: 0.1 })
    const allpass = [700, 1100, 1600, 2200, 2900, 3600].map(
      (hz) => new Tone.Filter({ context, type: 'allpass', frequency: hz * shift, Q: 0.6 }),
    )
    const damp = loopFilter(context, 'lowpass', 3500)
    const feedback = new Tone.Gain({ context, gain: 0.85 }) // circa 1,5 s di coda
    const panner = new Tone.Panner({ context, pan })
    band[1].connect(sum)
    sum.chain(delay, ...allpass, damp, feedback, sum)
    damp.chain(panner, output)
    nodes.push(sum, delay, ...allpass, damp, feedback, panner)
  }
  return { input, output, dispose: () => nodes.forEach((n) => n.dispose()) }
}

/** Il colpo di molla: un soffio di rumore di 40 ms che si spegne subito, da mandare dentro la molla */
export function springHitBuffer(sampleRate: number): Tone.ToneAudioBuffer {
  const data = new Float32Array(Math.round(sampleRate * 0.04))
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.008))
  return Tone.ToneAudioBuffer.fromArray(data)
}

export const SIREN_TYPES = ['classica', 'sale', 'laser'] as const
export type SirenType = (typeof SIREN_TYPES)[number]

/** Come si muove l'altezza: Classica va su e giù ogni battito, Sale sale per due battute, Laser scende ogni sedicesimo */
function sirenShape(type: SirenType, bpm: number) {
  if (type === 'classica') return { type: 'triangle', frequency: bpm / 60, min: 500, max: 1000 } as const
  if (type === 'sale') return { type: 'sawtooth', frequency: bpm / 480, min: 300, max: 2400 } as const
  return { type: 'sawtooth', frequency: bpm / 15, min: 2000, max: 250 } as const
}

/**
 * La sirena dub: un'onda quadra addolcita, con l'altezza mossa a tempo di beat.
 * Ogni pressione ne crea una nuova, che si smonta da sola quando ha finito (come un colpo di batteria).
 */
export function startSiren(context: Context, type: SirenType, bpm: number, time: number, outputs: Tone.InputNode[]) {
  const shape = sirenShape(type, bpm)
  const osc = new Tone.Oscillator({ context, type: 'square', frequency: shape.min })
  const lfo = new Tone.LFO({ context, ...shape })
  const soft = new Tone.Filter({ context, type: 'lowpass', frequency: 2500 })
  const amp = new Tone.Gain({ context, gain: 0 })
  lfo.connect(osc.frequency)
  osc.chain(soft, amp)
  for (const out of outputs) amp.connect(out)
  lfo.start(time)
  osc.start(time)
  amp.gain.setTargetAtTime(0.5, time, 0.01)
  osc.onstop = () => [osc, lfo, soft, amp].forEach((n) => n.dispose())
  let stopped = false
  return {
    /** si lascia il tasto: si spegne in un attimo, l'eco la porta avanti */
    stop(at: number) {
      if (stopped) return
      stopped = true
      amp.gain.cancelScheduledValues(at)
      amp.gain.setTargetAtTime(0, at, 0.06)
      osc.stop(at + 0.4)
      lfo.stop(at + 0.4)
    },
  }
}
