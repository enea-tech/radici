// L'export: il beat calcolato in un contesto audio offline (più veloce del tempo reale e senza scatti)
// con la stessa band del beat dal vivo, poi scritto in un file WAV.
import * as Tone from 'tone'
import { stepStart } from '../core/playback'
import { STEP_COUNT, type Project } from '../core/project'
import { sixteenthSeconds, softClip } from '../core/soundMath'
import { patternView, songBlocks, songPatterns, songSteps, usedSamples } from '../core/song'
import { encodeWav } from '../core/wav'
import { findInstrument } from '../data/sounds'
import { createBand, playStep } from './band'
import { loadBank, loadInstrument, type SampleBank } from './sampleBank'
import { loadSample } from './sampler'

/** secondi in più alla fine, per le code di riverbero ed eco */
export const TAIL_SECONDS = 2
/** la canzone più lunga che si esporta: oltre, un iPhone rischia di finire la memoria */
export const SONG_MAX_SECONDS = 360

/** Quanto dura la canzone in secondi, coda esclusa */
export const songSeconds = (project: Project) => songSteps(project) * sixteenthSeconds(project.bpm)

/** Strumenti campionati e suoni del sampler di tutti i pattern della canzone (e di quello aperto) */
export async function preloadSounds(project: Project) {
  const views = [...new Set([project.pattern, ...project.song])].map((id) => patternView(project, id))
  const instruments = new Set(views.flatMap((v) => [v.bass.sound, v.chords.sound, v.lead.sound]))
  await Promise.all([
    ...[...instruments].map((id) => findInstrument(id)).map((i) => i && loadInstrument(i)),
    // un suono del sampler che manca dal magazzino resta muto, il resto suona lo stesso
    ...usedSamples(project).map((id) => loadSample(id).catch((error) => console.warn('Suono del sampler mancante:', id, error))),
  ])
}

interface Rendered {
  channels: Float32Array[]
  rate: number
}

/** Calcola gli step di un pattern più la coda */
async function render(bank: SampleBank, project: Project, steps: number): Promise<Rendered> {
  const sixteenth = sixteenthSeconds(project.bpm)
  const audio = await Tone.Offline(async () => {
    // qui dentro Tone usa il contesto offline: i nodi nascono lì
    const band = await createBand(bank)
    band.update(project)
    // tutti i colpi programmati subito, con i tempi calcolati a mano: niente transport
    for (let n = 0; n < steps; n++) playStep(band, project, n, stepStart(n, sixteenth, project.swing))
  }, steps * sixteenth + TAIL_SECONDS)
  const channels = audio.toArray()
  return { channels: Array.isArray(channels) ? channels : [channels], rate: audio.sampleRate }
}

const wav = ({ channels, rate }: Rendered) => new Blob([encodeWav(channels, rate)], { type: 'audio/wav' })

/** Il pattern aperto: le battute richieste più la coda */
export async function renderWav(project: Project, bars: number): Promise<Blob> {
  const bank = await loadBank()
  // i campioni devono esserci prima: dentro l'export non si aspetta la rete
  await preloadSounds({ ...project, song: [project.pattern], patterns: {} })
  return wav(await render(bank, project, bars * STEP_COUNT))
}

/**
 * Tutta la canzone: ogni pattern si calcola una volta sola, poi le copie si mettono in fila.
 * Le code si sommano: l'eco della strofa continua sotto il ritornello.
 */
export async function renderSong(project: Project): Promise<Blob> {
  if (songSeconds(project) > SONG_MAX_SECONDS) throw new Error('La canzone è troppo lunga per l’export')
  const bank = await loadBank()
  await preloadSounds(project)
  const rendered = new Map<string, Rendered>()
  // uno alla volta: Tone.Offline cambia il contesto audio di tutta l'app mentre calcola
  for (const id of songPatterns(project)) {
    const view = patternView(project, id)
    rendered.set(id, await render(bank, view, view.bars * STEP_COUNT))
  }
  const rate = rendered.values().next().value!.rate
  const sixteenth = sixteenthSeconds(project.bpm)
  const length = Math.ceil((songSeconds(project) + TAIL_SECONDS) * rate)
  const out = [new Float32Array(length), new Float32Array(length)]
  for (const block of songBlocks(project)) {
    const piece = rendered.get(block.id)!.channels
    // ogni blocco parte a inizio battuta: lì lo swing non sposta niente
    const offset = Math.round(block.start * sixteenth * rate)
    out.forEach((channel, c) => {
      const src = piece[c] ?? piece[0]
      const n = Math.min(src.length, length - offset)
      for (let i = 0; i < n; i++) channel[offset + i] += src[i]
    })
  }
  // dove due code si sommano il salvavita arrotonda di nuovo, come in fondo al master
  for (const channel of out) for (let i = 0; i < channel.length; i++) channel[i] = softClip(channel[i])
  return wav({ channels: out, rate })
}
