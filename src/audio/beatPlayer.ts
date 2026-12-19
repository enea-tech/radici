// Il sequencer: a ogni sedicesimo legge il beat attuale e programma i colpi con Tone.
import * as Tone from 'tone'
import { isAudible, rollOffsets, stepLength, whoPlays } from '../core/playback'
import { STEP_COUNT, type Project } from '../core/project'
import { useBeat } from '../state/useBeat'
import { createDrumKit, type DrumKit } from './drumKit'
import { isAudioSupported, unlockAudio } from './engine'

let kit: DrumKit | null = null
let nextStep = 0
let starting = false // vale anche prima che lo stato diventi 'carica': due tocchi veloci su Play avviano una volta sola

function applyProject(project: Project) {
  const transport = Tone.getTransport()
  transport.bpm.value = project.bpm
  transport.swing = project.swing / 100
  for (const t of project.drums.tracks) kit?.setTrack(t.id, t.volume, isAudible(project, t))
}

// Tone chiama questa funzione circa 0,1 s prima, con l'orario esatto del sedicesimo (time)
function onStep(time: number) {
  const step = nextStep
  nextStep = (nextStep + 1) % STEP_COUNT
  const project = useBeat.getState().project
  // la raffica riempie lo step com'è davvero, cioè allungato o accorciato dallo swing
  const length = stepLength(step, Tone.Time('16n').toSeconds(), project.swing)
  for (const hit of whoPlays(project, step)) {
    for (const offset of rollOffsets(hit.roll, length)) {
      try {
        kit?.trigger(hit, time + offset)
      } catch (error) {
        // se il telefono rallenta, Tone rifiuta un colpo "nel passato": si perde quel colpo, non lo step
        console.warn('Colpo saltato:', error)
      }
    }
  }
  // la luce si accende quando il suono esce davvero, non quando viene programmato;
  // dopo Stop una luce già in coda non deve riaccendersi
  Tone.getDraw().schedule(() => {
    if (useBeat.getState().audio === 'suona') useBeat.setState({ playhead: step })
  }, time)
}

async function prepare() {
  if (kit) return
  useBeat.setState({ audio: 'carica' })
  kit = await createDrumKit()
  const transport = Tone.getTransport()
  transport.swingSubdivision = '16n'
  transport.scheduleRepeat(onStep, '16n')
  // ogni modifica al beat arriva subito al motore audio, anche mentre suona
  useBeat.subscribe((s, prev) => {
    if (s.project !== prev.project) applyProject(s.project)
  })
}

export async function play() {
  if (starting || useBeat.getState().audio === 'suona') return
  if (!isAudioSupported()) {
    useBeat.setState({ audio: 'nonSupportato' })
    return
  }
  starting = true
  try {
    await unlockAudio()
    await prepare()
    applyProject(useBeat.getState().project)
    nextStep = 0
    Tone.getTransport().start('+0.05')
    useBeat.setState({ audio: 'suona' })
  } catch (error) {
    console.error('Audio non avviato:', error)
    useBeat.setState({ audio: 'errore' })
  } finally {
    starting = false
  }
}

export function stop() {
  if (useBeat.getState().audio !== 'suona') return
  Tone.getTransport().stop()
  Tone.getDraw().cancel()
  useBeat.setState({ audio: 'spento', playhead: -1 })
}
