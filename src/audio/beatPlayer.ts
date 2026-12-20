// Il sequencer: a ogni sedicesimo legge il beat attuale e programma i colpi con Tone.
import * as Tone from 'tone'
import { bassBase, chordMidis, scaleChords } from '../core/music'
import { loopStep } from '../core/playback'
import { BAR_OPTIONS, getTrack, isInstrument, STEP_COUNT, type ChannelId, type InstrumentId, type Project } from '../core/project'
import { useBeat } from '../state/useBeat'
import { createBand, playStep, type Band } from './band'
import { isAudioSupported, unlockAudio } from './engine'
import { renderWav } from './exportWav'
import { findInstrument } from '../data/sounds'
import { loadBank, loadInstrument } from './sampleBank'

/** il contatore gira sul giro più lungo: ogni giro più corto ci sta un numero intero di volte */
const COUNTER_STEPS = Math.max(...BAR_OPTIONS) * STEP_COUNT

let band: Band | null = null
let preparing: Promise<Band> | null = null
let transport: ReturnType<typeof Tone.getTransport> | null = null
let nextStep = 0
let starting = false // vale anche prima che lo stato diventi 'carica': due tocchi veloci su Play avviano una volta sola
let exporting = false // durante l'export Tone usa il contesto offline: niente Play né Prova

function applyProject(project: Project) {
  if (!transport || !band) return
  transport.bpm.value = project.bpm
  transport.swing = project.swing / 100
  band.update(project, 0.03)
}

// Tone chiama questa funzione circa 0,1 s prima, con l'orario esatto del sedicesimo (time)
function onStep(time: number) {
  const step = nextStep
  nextStep = (nextStep + 1) % COUNTER_STEPS
  const project = useBeat.getState().project
  if (band) playStep(band, project, step, time)
  const at = loopStep(project, step)
  // la luce si accende quando il suono esce davvero, non quando viene programmato;
  // dopo Stop una luce già in coda non deve riaccendersi
  Tone.getDraw().schedule(() => {
    if (useBeat.getState().audio === 'suona') useBeat.setState({ playhead: at })
  }, time)
}

/** Carica i suoni e costruisce la band una volta sola, anche se Play e Prova arrivano insieme */
function prepare(): Promise<Band> {
  preparing ??= (async () => {
    // anche i campioni degli strumenti del beat aperto, così il primo Play non parte muto (senza rete: i synth)
    const { bass, chords } = useBeat.getState().project
    const instruments = [bass.sound, chords.sound].map(findInstrument)
    const [bank] = await Promise.all([loadBank(), ...instruments.map((i) => i && loadInstrument(i).catch(() => undefined))])
    band = await createBand(bank)
    // il transport si fissa ora: durante l'export Tone.getTransport() darebbe quello offline
    transport = Tone.getTransport()
    transport.swingSubdivision = '16n'
    transport.scheduleRepeat(onStep, '16n')
    applyProject(useBeat.getState().project)
    // ogni modifica al beat arriva subito al motore audio, anche mentre suona
    useBeat.subscribe((s, prev) => {
      if (s.project !== prev.project) applyProject(s.project)
    })
    return band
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
    if (!band) useBeat.setState({ audio: 'carica' })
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
  band?.releaseAll(Tone.now())
  useBeat.setState({ audio: 'spento', playhead: -1 })
}

/** Prepara l'audio e poi suona qualcosa subito, anche a beat fermo */
async function soundNow(play: (band: Band, project: Project, time: number) => void) {
  if (exporting || !isAudioSupported()) return
  try {
    await unlockAudio()
    if (exporting) return
    const ready = await prepare()
    if (exporting) return // l'export è partito nel frattempo: ora Tone usa il contesto offline
    play(ready, useBeat.getState().project, Tone.now() + 0.02)
  } catch (error) {
    console.error('Prova non riuscita:', error)
    useBeat.setState({ audio: 'errore' })
  }
}

// mentre il beat suona, basso e accordi sono già occupati: una prova cancellerebbe le note già programmate
const busy = () => useBeat.getState().audio === 'suona'

/** Il tasto Prova: suona una volta il suono della traccia (per basso e accordi la nota o l'accordo di casa) */
export function preview(id: ChannelId) {
  if (isInstrument(id) && busy()) return Promise.resolve()
  return soundNow((band, project, time) => {
    if (!isInstrument(id)) {
      band.drums.trigger({ trackId: id, sound: getTrack(project, id).sound, velocity: 3, roll: 1 }, time)
    } else if (id === 'bass') band.bass.play([bassBase(project.key.root)], time, 0.6, 1, false)
    else band.chords.play(chordMidis(project.chords.slots.find(Boolean) ?? scaleChords(project.key)[0]), time, 0.8, 0.8, false)
  })
}

/** Fa sentire delle note: un tocco nel piano roll o su un tasto accordo */
export function previewNotes(id: InstrumentId, midis: number[], seconds: number) {
  if (busy()) return Promise.resolve()
  return soundNow((band, _project, time) => band[id].play(midis, time, seconds, id === 'bass' ? 1 : 0.8, false))
}

/** Ferma il beat e lo calcola in WAV: le battute richieste più 2 secondi di coda */
export async function exportAudio(bars: number): Promise<Blob> {
  // Play appena toccato: la band si sta costruendo nel contesto dal vivo e l'export lo cambierebbe a metà
  if (exporting || starting) throw new Error('Audio occupato: riprova tra un attimo')
  stop()
  exporting = true
  try {
    await preparing?.catch(() => undefined) // una Prova che sta preparando la band finisce prima
    return await renderWav(useBeat.getState().project, bars)
  } finally {
    exporting = false
  }
}
