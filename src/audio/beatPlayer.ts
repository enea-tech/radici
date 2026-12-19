// Il sequencer: a ogni sedicesimo legge il beat attuale e programma i colpi con Tone.
import * as Tone from 'tone'
import { STEP_COUNT, getTrack, type Project, type TrackId } from '../core/project'
import { useBeat } from '../state/useBeat'
import { createDrumKit, playStep, type DrumKit } from './drumKit'
import { isAudioSupported, unlockAudio } from './engine'
import { renderWav } from './exportWav'
import { loadBank } from './sampleBank'

let kit: DrumKit | null = null
let preparing: Promise<DrumKit> | null = null
let transport: ReturnType<typeof Tone.getTransport> | null = null
let nextStep = 0
let starting = false // vale anche prima che lo stato diventi 'carica': due tocchi veloci su Play avviano una volta sola
let exporting = false // durante l'export Tone usa il contesto offline: niente Play né Prova

function applyProject(project: Project) {
  if (!transport || !kit) return
  transport.bpm.value = project.bpm
  transport.swing = project.swing / 100
  kit.update(project, 0.03)
}

// Tone chiama questa funzione circa 0,1 s prima, con l'orario esatto del sedicesimo (time)
function onStep(time: number) {
  const step = nextStep
  nextStep = (nextStep + 1) % STEP_COUNT
  if (kit) playStep(kit, useBeat.getState().project, step, time)
  // la luce si accende quando il suono esce davvero, non quando viene programmato;
  // dopo Stop una luce già in coda non deve riaccendersi
  Tone.getDraw().schedule(() => {
    if (useBeat.getState().audio === 'suona') useBeat.setState({ playhead: step })
  }, time)
}

/** Carica i suoni e costruisce la batteria una volta sola, anche se Play e Prova arrivano insieme */
function prepare(): Promise<DrumKit> {
  preparing ??= (async () => {
    kit = await createDrumKit(await loadBank())
    // il transport si fissa ora: durante l'export Tone.getTransport() darebbe quello offline
    transport = Tone.getTransport()
    transport.swingSubdivision = '16n'
    transport.scheduleRepeat(onStep, '16n')
    applyProject(useBeat.getState().project)
    // ogni modifica al beat arriva subito al motore audio, anche mentre suona
    useBeat.subscribe((s, prev) => {
      if (s.project !== prev.project) applyProject(s.project)
    })
    return kit
  })().catch((error) => {
    preparing = null
    throw error
  })
  return preparing
}

export async function play() {
  if (starting || exporting || useBeat.getState().audio === 'suona') return
  if (!isAudioSupported()) {
    useBeat.setState({ audio: 'nonSupportato' })
    return
  }
  starting = true
  try {
    await unlockAudio()
    if (!kit) useBeat.setState({ audio: 'carica' })
    await prepare()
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

/** Il tasto Prova: suona una volta il suono della traccia, anche a beat fermo */
export async function preview(trackId: TrackId) {
  if (exporting || !isAudioSupported()) return
  try {
    await unlockAudio()
    if (exporting) return
    const ready = await prepare()
    if (exporting) return // l'export è partito nel frattempo: ora Tone usa il contesto offline
    const track = getTrack(useBeat.getState().project, trackId)
    ready.trigger({ trackId, sound: track.sound, velocity: 3, roll: 1 }, Tone.now() + 0.02)
  } catch (error) {
    console.error('Prova non riuscita:', error)
    useBeat.setState({ audio: 'errore' })
  }
}

/** Ferma il beat e lo calcola in WAV: le battute richieste più 2 secondi di coda */
export async function exportAudio(bars: number): Promise<Blob> {
  // Play appena toccato: la batteria si sta costruendo nel contesto dal vivo e l'export lo cambierebbe a metà
  if (exporting || starting) throw new Error('Audio occupato: riprova tra un attimo')
  stop()
  exporting = true
  try {
    await preparing?.catch(() => undefined) // una Prova che sta preparando la batteria finisce prima
    return await renderWav(useBeat.getState().project, bars)
  } finally {
    exporting = false
  }
}
