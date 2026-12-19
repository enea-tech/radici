// La batteria: un canale per traccia, i campioni 808 e le percussioni sintetizzate.
import * as Tone from 'tone'
import { VELOCITY_GAIN, type Hit } from '../core/playback'
import { TRACK_IDS, type TrackId } from '../core/project'
import { SOUNDS } from '../data/sounds'

const SAMPLE_URL = `${import.meta.env.BASE_URL}samples/tr808/`
const NOTE = 'C3' // ogni campione suona alla sua altezza originale

export interface DrumKit {
  trigger(hit: Hit, time: number): void
  setTrack(id: TrackId, volume: number, audible: boolean): void
}

/** Crea i suoni e aspetta che i campioni siano caricati */
export async function createDrumKit(): Promise<DrumKit> {
  const nodes: Tone.ToneAudioNode[] = []
  const keep = <T extends Tone.ToneAudioNode>(node: T) => {
    nodes.push(node)
    return node
  }

  // il limiter tiene la somma delle tracce sotto 0 dB: niente distorsione quando suonano tutte
  const limiter = keep(new Tone.Limiter(-1).toDestination())
  const channels = Object.fromEntries(
    TRACK_IDS.map((id) => [id, keep(new Tone.Channel().connect(limiter))]),
  ) as Record<TrackId, Tone.Channel>

  const samplers = new Map<string, Tone.Sampler>()
  // un'attesa per campione: Tone.loaded() non vede un download fallito mentre ne aspetta un altro
  const loads: Promise<void>[] = []
  for (const s of SOUNDS) {
    if (!s.file) continue
    let sampler!: Tone.Sampler
    loads.push(
      new Promise((onload, onerror) => {
        sampler = new Tone.Sampler({ urls: { [NOTE]: s.file! }, baseUrl: SAMPLE_URL, release: 0.04, onload, onerror })
      }),
    )
    samplers.set(s.id, keep(sampler.connect(channels[s.track])))
  }
  const openHats = SOUNDS.filter((s) => s.track === 'openHat' && s.file).map((s) => samplers.get(s.id)!)

  // bongo: pelle piccola e tesa, il suono scende di poco e si spegne subito
  const bongo = keep(
    new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
      volume: -6,
    }).connect(channels.perc),
  )
  // darbuka: corpo accordato più un colpetto di rumore per il "tek" sul bordo
  const darbuka = keep(
    new Tone.MembraneSynth({
      pitchDecay: 0.01,
      octaves: 3,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
      volume: -6,
    }).connect(channels.perc),
  )
  const tek = keep(
    new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.01 },
      volume: -14,
    }).connect(channels.perc),
  )

  try {
    await Promise.all(loads)
  } catch (error) {
    nodes.forEach((n) => n.dispose())
    throw error
  }

  return {
    trigger(hit, time) {
      const gain = VELOCITY_GAIN[hit.velocity]
      // l'hi-hat chiuso taglia quello aperto, come sulla 808 vera
      if (hit.trackId === 'closedHat') openHats.forEach((s) => s.releaseAll(time))
      if (hit.sound === 'bongo') {
        bongo.triggerAttackRelease('G4', 0.1, time, gain)
      } else if (hit.sound === 'darbuka') {
        darbuka.triggerAttackRelease('D4', 0.08, time, gain)
        tek.triggerAttackRelease(0.03, time, gain)
      } else {
        samplers.get(hit.sound)?.triggerAttack(NOTE, time, gain)
      }
    },
    setTrack(id, volume, audible) {
      // un solo valore per volume e mute: il mute di Tone scambia il volume 0 per "muto"
      // e, togliendolo, rimetterebbe la traccia a tutto volume. Il mute taglia anche le code già partite.
      channels[id].volume.value = audible ? Tone.gainToDb(volume) : -Infinity
    },
  }
}
