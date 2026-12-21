// Da dove arrivano i suoni del sampler: un file audio del telefono o il microfono.
// Il file si tiene com'è nel magazzino dell'app e si decodifica una volta per suonarlo.
import * as Tone from 'tone'
import { SAMPLE_MAX_SECONDS } from '../core/project'
import { encodeWav } from '../core/wav'
import { newId, putSample } from '../storage/db'
import { unlockAudio } from './engine'
import { preferPlaybackSession, recordSession } from './iosSession'
import { keepSample } from './sampler'

export const SAMPLE_MAX_BYTES = 20_000_000

export interface NewSample {
  id: string
  name: string
  /** quanto se ne usa: al massimo il primo minuto */
  seconds: number
  /** il suono era più lungo di un minuto: si tiene solo il primo */
  trimmed: boolean
}

/** Errore con un messaggio da mostrare così com'è */
export class SampleError extends Error {}

async function store(data: ArrayBuffer, name: string, type: string): Promise<NewSample> {
  let audio: AudioBuffer
  try {
    // decodeAudioData consuma i byte: gli si passa una copia, l'originale va nel magazzino
    audio = await Tone.getContext().decodeAudioData(data.slice(0))
  } catch {
    throw new SampleError('Non riesco ad aprire questo audio: prova con un file m4a, mp3 o wav.')
  }
  if (audio.duration < 0.05) throw new SampleError('Il suono è troppo corto.')
  // oltre il primo minuto non serve: si tiene un WAV del primo minuto, così memoria e file .json restano piccoli
  const trimmed = audio.duration > SAMPLE_MAX_SECONDS + 0.5
  if (trimmed) {
    const length = Math.floor(SAMPLE_MAX_SECONDS * audio.sampleRate)
    const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c).slice(0, length))
    const cut = new AudioBuffer({ length, numberOfChannels: channels.length, sampleRate: audio.sampleRate })
    channels.forEach((ch, c) => cut.copyToChannel(ch, c))
    data = encodeWav(channels, audio.sampleRate)
    type = 'audio/wav'
    audio = cut
  }
  const id = newId()
  try {
    await putSample({ id, name, type, data })
  } catch {
    throw new SampleError('Il telefono non ha spazio per salvare questo suono nell’app.')
  }
  keepSample(id, audio)
  return { id, name, seconds: Math.min(audio.duration, SAMPLE_MAX_SECONDS), trimmed }
}

export async function importSampleFile(file: File): Promise<NewSample> {
  if (file.size > SAMPLE_MAX_BYTES) throw new SampleError('Il file è troppo grande: al massimo 20 MB.')
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Suono'
  return store(await file.arrayBuffer(), name, file.type)
}

/** Il microfono serve getUserMedia e il registratore del browser (Safari da iOS 14.5) */
export const micSupported = () => typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined'

export interface MicTake {
  /** ferma, decodifica e salva nel magazzino */
  stop(): Promise<NewSample>
  /** ferma e butta via */
  cancel(): void
}

/** Accende il microfono e registra; dopo un minuto chiama onLimit (contato con l'orologio dell'audio) */
export async function startMic(onLimit: () => void): Promise<MicTake> {
  await unlockAudio()
  recordSession()
  let stream: MediaStream
  try {
    // niente filtri del telefono: si vuole il suono vero (voce, chitarra), non quello di una telefonata
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  } catch (error) {
    preferPlaybackSession()
    const negato = error instanceof DOMException && error.name === 'NotAllowedError'
    throw new SampleError(negato ? 'Il microfono non è permesso: consentilo nelle impostazioni del browser e riprova.' : 'Non trovo il microfono.')
  }
  const chunks: Blob[] = []
  let recorder: MediaRecorder
  let ended: Promise<void>
  try {
    recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    // anche un errore del registratore chiude la registrazione: stop() non deve restare appeso
    ended = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => resolve()
    })
    recorder.start()
  } catch (error) {
    console.error(error)
    stream.getTracks().forEach((t) => t.stop())
    preferPlaybackSession()
    throw new SampleError('Questo browser non riesce a registrare dal microfono: puoi aprire un file audio.')
  }
  const context = Tone.getContext()
  const limit = context.setTimeout(onLimit, SAMPLE_MAX_SECONDS)
  const close = () => {
    context.clearTimeout(limit)
    stream.getTracks().forEach((t) => t.stop())
    preferPlaybackSession()
  }
  return {
    async stop() {
      try {
        if (recorder.state !== 'inactive') recorder.stop()
        await ended
      } finally {
        close()
      }
      if (!chunks.length) throw new SampleError('La registrazione è vuota: riprova.')
      const blob = new Blob(chunks, { type: recorder.mimeType })
      const ora = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      return store(await blob.arrayBuffer(), `Microfono ${ora}`, blob.type)
    },
    cancel() {
      if (recorder.state !== 'inactive') recorder.stop()
      close()
    },
  }
}
