// L'export: il beat calcolato in un contesto audio offline (più veloce del tempo reale e senza scatti)
// con la stessa band del beat dal vivo, poi scritto in un file WAV.
import * as Tone from 'tone'
import { stepStart } from '../core/playback'
import { STEP_COUNT, type Project } from '../core/project'
import { sixteenthSeconds } from '../core/soundMath'
import { encodeWav } from '../core/wav'
import { findInstrument } from '../data/sounds'
import { createBand, playStep } from './band'
import { loadBank, loadInstrument } from './sampleBank'

/** secondi in più alla fine, per le code di riverbero ed eco */
export const TAIL_SECONDS = 2

export async function renderWav(project: Project, bars: number): Promise<Blob> {
  const bank = await loadBank()
  // i campioni degli strumenti devono esserci prima: dentro l'export non si aspetta la rete
  await Promise.all(
    [project.bass.sound, project.chords.sound, project.lead.sound].map((id) => findInstrument(id)).map((i) => i && loadInstrument(i)),
  )
  const steps = bars * STEP_COUNT
  const sixteenth = sixteenthSeconds(project.bpm)
  const audio = await Tone.Offline(async () => {
    // qui dentro Tone usa il contesto offline: i nodi nascono lì
    const band = await createBand(bank)
    band.update(project)
    // tutti i colpi programmati subito, con i tempi calcolati a mano: niente transport
    for (let n = 0; n < steps; n++) playStep(band, project, n, stepStart(n, sixteenth, project.swing))
  }, steps * sixteenth + TAIL_SECONDS)
  const channels = audio.toArray()
  return new Blob([encodeWav(Array.isArray(channels) ? channels : [channels], audio.sampleRate)], { type: 'audio/wav' })
}
