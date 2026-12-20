// Il sequencer: a ogni sedicesimo legge il beat attuale e programma i colpi con Tone.
import * as Tone from 'tone'
import { chordMidis, midiToNote, scaleChords } from '../core/music'
import { fitToTrack, loopSteps, recordNote, trackBase } from '../core/parts'
import { loopStep, VELOCITY_GAIN } from '../core/playback'
import {
  BAR_OPTIONS,
  getTrack,
  isInstrument,
  STEP_COUNT,
  type ChannelId,
  type InstrumentId,
  type Note,
  type NoteTrackId,
  type Project,
} from '../core/project'
import { quantizeNote, unswing } from '../core/record'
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
    const { bass, chords, lead } = useBeat.getState().project
    const instruments = [bass.sound, chords.sound, lead.sound].map(findInstrument)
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
    useBeat.setState({ audio: 'nonSupportato', recording: false })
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
    useBeat.setState({ audio: 'errore', recording: false })
  } finally {
    starting = false
  }
}

export function stop() {
  if (useBeat.getState().audio !== 'suona') return
  releaseHeld() // un tasto tenuto mentre si registra si scrive fin qui
  Tone.getTransport().stop()
  Tone.getDraw().cancel()
  band?.releaseAll(Tone.now())
  useBeat.setState({ audio: 'spento', playhead: -1, recording: false })
}

/** Il tasto Registra: acceso fa partire il beat se è fermo; spento lascia suonare il beat */
export function toggleRecording() {
  const { recording, audio } = useBeat.getState()
  if (exporting) return // durante l'export il beat non parte: Registra resterebbe acceso a vuoto
  useBeat.setState({ recording: !recording })
  if (!recording && audio !== 'suona') void play()
}

/** Prepara l'audio e poi suona qualcosa subito, anche a beat fermo */
async function soundNow(play: (band: Band, project: Project, time: number) => void) {
  if (exporting || !isAudioSupported()) return
  let ready: Band
  try {
    await unlockAudio()
    if (exporting) return
    ready = await prepare()
    if (exporting) return // l'export è partito nel frattempo: ora Tone usa il contesto offline
  } catch (error) {
    console.error('Audio non avviato:', error)
    useBeat.setState({ audio: 'errore' })
    return
  }
  try {
    play(ready, useBeat.getState().project, Tone.now() + 0.02)
  } catch (error) {
    console.error('Prova non riuscita:', error) // una nota persa non ferma il beat
  }
}

/** Il tasto Prova: suona una volta il suono della traccia (per gli strumenti la nota o l'accordo di casa) */
export function preview(id: ChannelId) {
  return soundNow((band, project, time) => {
    if (!isInstrument(id)) {
      band.drums.trigger({ trackId: id, sound: getTrack(project, id).sound, velocity: 3, roll: 1 }, time)
    } else if (id === 'chords') {
      band.chords.preview(chordMidis(project.chords.slots.find(Boolean) ?? scaleChords(project.key)[0]), time, 0.8, 0.8)
    } else band[id].preview([trackBase(project.key, id)], time, 0.6, 1)
  })
}

/** Fa sentire delle note: un tocco nel piano roll o su un tasto accordo */
export function previewNotes(id: InstrumentId, midis: number[], seconds: number) {
  return soundNow((band, _project, time) => band[id].preview(midis, time, seconds, id === 'chords' ? 0.8 : 1))
}

/** I tasti tenuti adesso (tastiera e MIDI) e dove eravamo nel beat quando sono stati premuti (null se non si registrava) */
const pressed = new Map<string, { at: number | null; velocity: Note['velocity'] }>()

/** Dove siamo nel beat, in sedicesimi da Play (con la virgola), per quello che si sente adesso */
function heardStep(): number | null {
  if (!transport || useBeat.getState().audio !== 'suona') return null
  const raw = transport.context.rawContext as { baseLatency?: number; outputLatency?: number }
  // quello che esce ora dalle casse è stato calcolato un attimo fa: si toglie il ritardo d'uscita, se il browser lo dice
  const latency = (raw.baseLatency || 0) + (raw.outputLatency || 0)
  const step = transport.getTicksAtTime(transport.immediate() - latency) / (transport.PPQ / 4)
  return unswing(step, useBeat.getState().project.swing)
}

/** Lascia tutti i tasti tenuti: Stop, app in secondo piano, tastiera MIDI staccata */
export function releaseHeld() {
  for (const key of [...pressed.keys()]) {
    const [track, midi] = key.split(':')
    noteOff(track as NoteTrackId, Number(midi))
  }
}

// iPhone che va in secondo piano non manda il dito alzato: le note tenute si fermano qui
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseHeld()
  })
}

/** Tastiera e MIDI: la nota suona subito sulla traccia, finché non arriva noteOff */
export function noteOn(track: NoteTrackId, note: number, velocity: Note['velocity']) {
  const midi = fitToTrack(note, track)
  const key = `${track}:${midi}`
  if (exporting || pressed.has(key)) return
  pressed.set(key, { at: useBeat.getState().recording ? heardStep() : null, velocity })
  void soundNow((band) => {
    if (pressed.has(key)) band[track].noteOn(midi, VELOCITY_GAIN[velocity])
  })
}

/** Si lascia il tasto: se si registrava, la nota si scrive nel piano roll agganciata ai sedicesimi */
export function noteOff(track: NoteTrackId, note: number) {
  const midi = fitToTrack(note, track)
  const key = `${track}:${midi}`
  const press = pressed.get(key)
  if (!press) return
  pressed.delete(key)
  band?.[track].noteOff(midi)
  const end = heardStep()
  const { recording, project, edit } = useBeat.getState()
  if (press.at === null || end === null || !recording) return
  const { start, length } = quantizeNote(press.at, end, loopSteps(project))
  edit((p) => recordNote(p, { pitch: midiToNote(midi), start, length, velocity: press.velocity }, track))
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
