// Il sampler: il tuo suono, decodificato una volta, e ogni colpo che legge solo il suo pezzo.
// Come la batteria: un ToneBufferSource nuovo per colpo, nel contesto del mixer (dal vivo o export).
import * as Tone from 'tone'
import { chopEnd } from '../core/chop'
import { isAudible } from '../core/playback'
import type { Project, SamplerTrack } from '../core/project'
import { attackSeconds, lengthSeconds, releaseSeconds } from '../core/soundMath'
import { getSample } from '../storage/db'
import type { Mixer } from './strip'

const loading = new Map<string, Promise<Tone.ToneAudioBuffer>>()
const ready = new Map<string, Tone.ToneAudioBuffer>()
const reversed = new Map<string, Tone.ToneAudioBuffer>()

/** Un suono appena decodificato (file aperto o microfono): così non si decodifica di nuovo */
export function keepSample(id: string, audio: AudioBuffer) {
  const buffer = new Tone.ToneAudioBuffer(audio)
  ready.set(id, buffer)
  loading.set(id, Promise.resolve(buffer))
}

/** Decodifica un suono del magazzino una volta sola; se fallisce si può riprovare */
export function loadSample(id: string): Promise<Tone.ToneAudioBuffer> {
  let promise = loading.get(id)
  if (!promise) {
    promise = (async () => {
      const stored = await getSample(id)
      if (!stored) throw new Error('Il suono non è nel magazzino di questo telefono')
      // decodeAudioData consuma i byte: gli si passa una copia
      const buffer = new Tone.ToneAudioBuffer(await Tone.getContext().decodeAudioData(stored.data.slice(0)))
      ready.set(id, buffer)
      return buffer
    })()
    loading.set(id, promise)
    promise.catch(() => loading.delete(id))
  }
  return promise
}

/** Il buffer pronto, dritto o al contrario; undefined se non è ancora decodificato */
export function sampleBuffer(id: string, reverse: boolean): Tone.ToneAudioBuffer | undefined {
  const buffer = ready.get(id)
  if (!reverse || !buffer) return buffer
  let copy = reversed.get(id)
  if (!copy) {
    // una copia: il reverse di Tone gira i dati sul posto
    copy = buffer.slice(0)
    copy.reverse = true
    reversed.set(id, copy)
  }
  return copy
}

export interface SamplerAudio {
  update(project: Project, ramp: number, time?: number): void
  /**
   * suona il pezzo di un pad; velocity = volume lineare. track = di quale sampler prendere suono e tagli
   * (i pad toccati a mano suonano il pattern aperto anche se la canzone ne suona un altro)
   */
  trigger(pad: number, velocity: number, time: number, track?: SamplerTrack): void
  /** Stop: anche un pezzo lungo smette, con la sua coda di rilascio */
  releaseAll(time: number): void
  dispose(): void
}

export function createSampler(mixer: Mixer): SamplerAudio {
  const strip = mixer.addStrip()
  const voices = new Set<Tone.ToneBufferSource>()
  let sampler: SamplerTrack | null = null

  return {
    update(project, ramp, time) {
      sampler = project.sampler
      strip.update(sampler, isAudible(project, sampler), ramp, time)
      if (sampler.sound && !ready.has(sampler.sound)) loadSample(sampler.sound).catch((error) => console.warn('Suono del sampler non caricato:', error))
    },

    trigger(pad, velocity, time, track) {
      const s = track ?? sampler
      const start = s?.chops[pad]
      const buffer = s?.sound ? sampleBuffer(s.sound, strip.settings.reverse) : undefined
      if (!s || start === undefined || !buffer) return
      const set = strip.settings
      const end = Math.min(chopEnd(s, pad), buffer.duration)
      const rate = 2 ** (set.pitch / 12)
      const length = lengthSeconds(set.length)
      // secondi veri: l'intonazione cambia la velocità di lettura, come un giradischi
      const piece = (end - start) / rate
      const seconds = Math.max(0.005, length === null ? piece : Math.min(piece, length))
      // la coda (rilascio) sta dentro il pezzo: dopo comincerebbe il pezzo seguente
      const fade = Math.min(releaseSeconds(set.release), seconds / 2)
      const source = new Tone.ToneBufferSource({
        context: mixer.context,
        url: buffer,
        playbackRate: rate,
        fadeIn: Math.min(attackSeconds(set.attack), seconds / 2),
        fadeOut: fade,
        curve: 'linear',
      }).connect(strip.input)
      voices.add(source)
      source.onended = () => voices.delete(source)
      try {
        // al contrario il pezzo si legge dalla fine: nel buffer girato sta a specchio
        source.start(time, set.reverse ? buffer.duration - end : start, seconds - fade, velocity)
      } catch (error) {
        voices.delete(source)
        source.dispose()
        throw error
      }
    },

    releaseAll(time) {
      voices.forEach((v) => v.stop(time))
    },

    dispose() {
      voices.forEach((v) => v.dispose())
    },
  }
}
