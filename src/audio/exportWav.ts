// L'export: il beat calcolato in un contesto audio offline (più veloce del tempo reale e senza scatti)
// con la stessa batteria del beat dal vivo, poi scritto in un file WAV.
import * as Tone from 'tone'
import { stepStart } from '../core/playback'
import { STEP_COUNT, type Project } from '../core/project'
import { sixteenthSeconds } from '../core/soundMath'
import { encodeWav } from '../core/wav'
import { createDrumKit, playStep } from './drumKit'
import { loadBank } from './sampleBank'

/** secondi in più alla fine, per le code di riverbero ed eco */
export const TAIL_SECONDS = 2

export async function renderWav(project: Project, bars: number): Promise<Blob> {
  const bank = await loadBank()
  const steps = bars * STEP_COUNT
  const sixteenth = sixteenthSeconds(project.bpm)
  const audio = await Tone.Offline(async () => {
    // qui dentro Tone usa il contesto offline: i nodi nascono lì
    const kit = await createDrumKit(bank)
    kit.update(project)
    // tutti i colpi programmati subito, con i tempi calcolati a mano: niente transport
    for (let n = 0; n < steps; n++) playStep(kit, project, n % STEP_COUNT, stepStart(n, sixteenth, project.swing))
  }, steps * sixteenth + TAIL_SECONDS)
  const channels = audio.toArray()
  return new Blob([encodeWav(Array.isArray(channels) ? channels : [channels], audio.sampleRate)], { type: 'audio/wav' })
}
