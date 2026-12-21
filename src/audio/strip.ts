// Il mixer. Ogni traccia è un piccolo circuito: suono → filtro (Tono) → spinta → EQ → canale (volume, pan),
// più due mandate verso un riverbero (sala o molla) e un'eco in comune.
// Tutto finisce nel master: filtro a mano → compressore → volume generale → limiter.
// Si costruisce nel contesto audio attuale: quello dal vivo oppure quello offline dell'export.
import * as Tone from 'tone'
import { DEFAULT_SETTINGS, type Channel, type Mix, type SoundSettings } from '../core/project'
import { compressorSettings, cutoffHz, driveShape, echoFeedback, echoSeconds, filterQ, handFilter, sendGain, softClip } from '../core/soundMath'
import { createEcho, createSpring, springHitBuffer, startSiren, type SirenType } from './dub'

export interface Strip {
  /** dove si collega il suono */
  input: Tone.Filter
  /** le manopole attuali, lette da chi suona */
  settings: SoundSettings
  /**
   * porta nel circuito volume, mute/solo e manopole; ramp = secondi per arrivarci senza scatti.
   * time = da quando (cambio di pattern nella canzone); senza, da subito
   */
  update(channel: Channel, audible: boolean, ramp: number, time?: number): void
}

/** I comandi da suonare a mano nella vista Dub: valgono solo dal vivo, nel beat non si salvano */
export interface DubControls {
  /** da -100 (sott'acqua) a +100 (sottile); 0 = spento */
  setHandFilter(x: number, ramp: number): void
  throwEcho(on: boolean, time: number): void
  sirenOn(type: SirenType, bpm: number, time: number): void
  sirenOff(time: number): void
  springHit(time: number): void
}

export interface Mixer {
  /** il contesto in cui è nato: gli strumenti creati dopo (campioni scaricati in ritardo) nascono qui */
  context: Tone.BaseContext
  addStrip(): Strip
  /** eco, riverbero e master come li vuole il beat */
  setMix(mix: Mix, bpm: number, ramp: number): void
  /** l'uscita finale, dopo il limiter e il salvavita: qui si attacca il registratore */
  output: Tone.ToneAudioNode
  /** VU: il picco in dB di sinistra e destra */
  levels(): number[]
  dub: DubControls
  dispose(): void
}

type Param = {
  value: unknown
  rampTo(value: number, time: number, start?: number): unknown
  linearRampTo(value: number, time: number, start?: number): unknown
}
// con time la rampa parte a quell'orario (5 ms almeno, per non fare clic); senza parte subito
const move = (param: Param, value: number, ramp: number, time?: number) => {
  if (time !== undefined) param.rampTo(value, Math.max(ramp, 0.005), time)
  else if (ramp > 0) param.rampTo(value, ramp)
  else param.value = value
}
// i valori in dB possono essere negativi o zero: la rampa esponenziale di Tone lì si blocca
const moveDb = (param: Param, value: number, ramp: number, time?: number) => {
  if (time !== undefined) param.linearRampTo(value, Math.max(ramp, 0.005), time)
  else if (ramp > 0) param.linearRampTo(value, ramp)
  else param.value = value
}

const THRESHOLD_MAX = -0.1

/** Crea il mixer e aspetta che il riverbero sia pronto */
export async function createMixer(): Promise<Mixer> {
  const context = Tone.getContext()
  const nodes: { dispose(): unknown }[] = []
  const keep = <T extends { dispose(): unknown }>(node: T) => {
    nodes.push(node)
    return node
  }
  const dispose = () => nodes.forEach((n) => n.dispose())

  // il master: il limiter tiene la somma sotto 0 dB; i colpi più rapidi che gli scappano li arrotonda il salvavita
  const safety = keep(new Tone.WaveShaper({ context, mapping: softClip, length: 4096 }).toDestination())
  const limiter = keep(new Tone.Limiter({ context, threshold: -1 }).connect(safety))
  const meter = keep(new Tone.Meter({ context, channelCount: 2 }))
  safety.connect(meter)
  const level = keep(new Tone.Gain({ context }).connect(limiter))
  // Tone fa partire le rampe da 0 con 0,0000001: la soglia (massimo 0 dB) resta appena sotto, tanto con rapporto 1 non comprime
  const compressor = keep(new Tone.Compressor({ context, threshold: THRESHOLD_MAX, ratio: 1, attack: 0.01, release: 0.15, knee: 6 }).connect(level))
  const highpass = keep(new Tone.Filter({ context, type: 'highpass', frequency: 20, Q: 0.7 }).connect(compressor))
  const lowpass = keep(new Tone.Filter({ context, type: 'lowpass', frequency: 20000, Q: 0.7 }).connect(highpass))
  // le tracce passano dal bus asciutto: da qui il lancio d'eco prende il beat senza le code
  const dry = keep(new Tone.Gain({ context }).connect(lowpass))

  // i ritorni degli effetti entrano prima del filtro a mano: il filtro prende anche le code, come nel dub
  const hall = keep(new Tone.Reverb({ context, decay: 2.2, preDelay: 0.01, wet: 1 }).connect(lowpass))
  const spring = keep(createSpring(context))
  spring.output.connect(lowpass)
  const echo = keep(createEcho(context))
  echo.output.connect(lowpass)
  // la mandata Riverbero delle tracce passa da un deviatore: sala o molla
  const reverbBus = keep(new Tone.Gain({ context }))
  const toHall = keep(new Tone.Gain({ context, gain: 1 }).connect(hall))
  const toSpring = keep(new Tone.Gain({ context, gain: 0 }).connect(spring.input))
  reverbBus.fan(toHall, toSpring)
  const throwSend = keep(new Tone.Gain({ context, gain: 0 }).connect(echo.input))
  dry.connect(throwSend)
  // la sirena suona nel bus asciutto, con una mandata fissa a eco e riverbero
  const sirenOut = keep(new Tone.Gain({ context, gain: 0.4 }).connect(dry))
  sirenOut.connect(keep(new Tone.Gain({ context, gain: 0.45 }).connect(echo.input)))
  sirenOut.connect(keep(new Tone.Gain({ context, gain: 0.25 }).connect(reverbBus)))
  try {
    await hall.ready
  } catch (error) {
    dispose()
    throw error
  }

  let siren: ReturnType<typeof startSiren> | null = null
  let hitBuffer: Tone.ToneAudioBuffer | null = null

  return {
    context,
    output: safety,
    addStrip() {
      // le mandate le colleghiamo a mano: send/receive di Tone usano un elenco unico per tutti i contesti
      // e nell'export si romperebbero
      const channel = keep(new Tone.Channel({ context }).connect(dry))
      // EQ: a 0 dB i tre filtri sono piatti e il suono non cambia
      const low = keep(new Tone.Filter({ context, type: 'lowshelf', frequency: 200, gain: 0 }))
      const mid = keep(new Tone.Filter({ context, type: 'peaking', frequency: 1000, Q: 0.8, gain: 0 }))
      const high = keep(new Tone.Filter({ context, type: 'highshelf', frequency: 4000, gain: 0 }))
      low.chain(mid, high, channel)
      const shaper = keep(new Tone.WaveShaper({ context }))
      shaper.oversample = '2x'
      shaper.connect(low)
      // con la spinta a zero il filtro va dritto all'EQ (la spinta taglierebbe i picchi sopra 1)
      const filter = keep(new Tone.Filter({ context, type: 'lowpass', frequency: cutoffHz(100), Q: filterQ(0), rolloff: -12 }))
      filter.connect(low)
      const reverbSend = keep(new Tone.Gain({ context, gain: 0 }).connect(reverbBus))
      const echoSend = keep(new Tone.Gain({ context, gain: 0 }).connect(echo.input))
      channel.connect(reverbSend)
      channel.connect(echoSend)
      let drive = 0
      const strip: Strip = {
        input: filter,
        settings: DEFAULT_SETTINGS,
        update(ch, audible, ramp, time) {
          const set = ch.settings
          strip.settings = set
          // un solo valore per volume e mute: il mute di Tone scambia il volume 0 per "muto"
          // e, togliendolo, rimetterebbe la traccia a tutto volume. Il mute taglia anche le code già partite.
          // Volume e mute valgono per tutta la canzone: non cambiano col pattern.
          channel.volume.value = audible ? Tone.gainToDb(ch.volume) : -Infinity
          move(channel.pan, set.pan / 100, ramp, time)
          // shortcut: tipo di filtro e spinta scattano subito, circa 0,1 s prima del cambio di pattern; servirebbero due circuiti per pattern
          filter.type = set.filter
          move(filter.frequency, cutoffHz(set.tone), ramp, time)
          move(filter.Q, filterQ(set.resonance), ramp, time)
          moveDb(low.gain, set.low, ramp, time)
          moveDb(mid.gain, set.mid, ramp, time)
          moveDb(high.gain, set.high, ramp, time)
          move(reverbSend.gain, sendGain(set.reverb), ramp, time)
          move(echoSend.gain, sendGain(set.echo), ramp, time)
          if (set.drive !== drive) {
            if (set.drive > 0) shaper.setMap(driveShape(set.drive))
            if (set.drive > 0 !== drive > 0) {
              filter.disconnect()
              filter.connect(set.drive > 0 ? shaper : low)
            }
            drive = set.drive
          }
        },
      }
      return strip
    },
    setMix(mix, bpm, ramp) {
      // l'eco che cambia tempo mentre suona scivola come un nastro rallentato: è un effetto dub voluto
      move(echo.delay.delayTime, echoSeconds(bpm, mix.echoTime), ramp > 0 ? 0.25 : 0)
      move(echo.feedback.gain, echoFeedback(mix.echoRepeats), ramp)
      move(toHall.gain, mix.reverb === 'sala' ? 1 : 0, ramp)
      move(toSpring.gain, mix.reverb === 'molla' ? 1 : 0, ramp)
      const comp = compressorSettings(mix.compress)
      moveDb(compressor.threshold, Math.min(comp.threshold, THRESHOLD_MAX), ramp)
      move(compressor.ratio, comp.ratio, ramp)
      move(level.gain, mix.volume * Tone.dbToGain(comp.makeupDb), ramp)
    },
    levels() {
      const value = meter.getValue()
      return Array.isArray(value) ? value : [value, value]
    },
    dub: {
      setHandFilter(x, ramp) {
        const f = handFilter(x)
        move(lowpass.frequency, f.lowpass, ramp)
        move(highpass.frequency, f.highpass, ramp)
        // canta solo il filtro che si sta girando
        move(lowpass.Q, x < 0 ? f.q : 0.7, ramp)
        move(highpass.Q, x > 0 ? f.q : 0.7, ramp)
      },
      throwEcho(on, time) {
        throwSend.gain.cancelScheduledValues(time)
        throwSend.gain.setTargetAtTime(on ? 1 : 0, time, 0.005)
      },
      sirenOn(type, bpm, time) {
        siren?.stop(time)
        siren = startSiren(context, type, bpm, time, [sirenOut])
      },
      sirenOff(time) {
        siren?.stop(time)
        siren = null
      },
      springHit(time) {
        hitBuffer ??= springHitBuffer(context.sampleRate)
        const hit = new Tone.ToneBufferSource({ context, url: hitBuffer }).connect(spring.input)
        hit.onended = () => hit.dispose()
        hit.start(time)
      },
    },
    dispose,
  }
}
