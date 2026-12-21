// Il sequencer: a ogni sedicesimo legge il beat attuale e programma i colpi con Tone.
import * as Tone from 'tone'
import { chordMidis, midiToNote, scaleChords } from '../core/music'
import { fitToTrack, loopSteps, recordNote, trackBase } from '../core/parts'
import { loopStep, VELOCITY_GAIN } from '../core/playback'
import {
  getTrack,
  isDrum,
  STEP_COUNT,
  type ChannelId,
  type InstrumentId,
  type Note,
  type NoteTrackId,
  type Project,
} from '../core/project'
import { quantizeNote, unswing } from '../core/record'
import { blockAt, patternView } from '../core/song'
import { encodeWav } from '../core/wav'
import { useBeat } from '../state/useBeat'
import { createBand, playStep, type Band } from './band'
import { isAudioSupported, unlockAudio } from './engine'
import type { SirenType } from './dub'
import { preloadSounds, renderSong, renderWav, TAIL_SECONDS } from './exportWav'
import { loadBank } from './sampleBank'
import { loadSample } from './sampler'

let band: Band | null = null
let preparing: Promise<Band> | null = null
let transport: ReturnType<typeof Tone.getTransport> | null = null
/** il contatore dei sedicesimi da Play: non torna mai a zero, i giri e la canzone si ripetono col resto della divisione */
let nextStep = 0
/** lo step del contatore da cui parte la canzone: acceso a beat fermo è 0, a beat che suona la battuta dopo */
let songStart = 0
/** il pattern che suona adesso nella canzone, e la versione del beat che la band ha nei circuiti */
let songPattern: Project['pattern'] | null = null
let playing: Project | null = null
let starting = false // vale anche prima che lo stato diventi 'carica': due tocchi veloci su Play avviano una volta sola
let exporting = false // durante l'export Tone usa il contesto offline: niente Play né Prova
/** l'esempio della modalità Impara: suona al posto del beat, che resta com'è */
let example: Project | null = null

/** Il beat come lo suona la band: un esempio, il pattern che suona nella canzone o quello aperto */
const heard = (project: Project) => example ?? (songPattern ? patternView(project, songPattern) : project)

function applyProject(project: Project) {
  if (!transport || !band) return
  const tempo = example ?? project
  transport.bpm.value = tempo.bpm
  transport.swing = tempo.swing / 100
  playing = heard(project)
  band.update(playing, 0.03)
}

// Tone chiama questa funzione circa 0,1 s prima, con l'orario esatto del sedicesimo (time)
function onStep(time: number) {
  const step = nextStep++
  const { project, playMode } = useBeat.getState()
  const songStep = !example && playMode === 'canzone' ? step - songStart : -1
  let view = example ?? project
  let n = step
  let block = -1
  if (songStep >= 0) {
    const b = blockAt(project, songStep)
    songPattern = b.id
    view = patternView(project, b.id)
    n = b.local
    block = b.index
  } else songPattern = null
  if (band) {
    // un altro pattern (o un'altra versione del beat): suoni e manopole cambiano proprio all'orario di questo step
    if (view !== playing) band.update(view, 0.005, time)
    playing = view
    playStep(band, view, n, time)
  }
  const at = songStep >= 0 ? n : loopStep(view, step)
  // la luce si accende quando il suono esce davvero, non quando viene programmato;
  // dopo Stop una luce già in coda non deve riaccendersi
  Tone.getDraw().schedule(() => {
    if (useBeat.getState().audio === 'suona') useBeat.setState({ playhead: at, songBlock: block })
  }, time)
}

/** Suona la canzone o ripete il pattern aperto. A beat che suona la canzone parte dall'inizio alla battuta dopo */
export function setSongMode(on: boolean) {
  const { audio } = useBeat.getState()
  songStart = audio === 'suona' ? Math.ceil(nextStep / STEP_COUNT) * STEP_COUNT : 0
  // Registra scrive nel pattern aperto: con la canzone si spegne
  useBeat.setState(on ? { playMode: 'canzone', recording: false } : { playMode: 'pattern', songBlock: -1 })
}

/** Carica i suoni e costruisce la band una volta sola, anche se Play e Prova arrivano insieme */
function prepare(): Promise<Band> {
  preparing ??= (async () => {
    // anche i campioni degli strumenti e del sampler di tutta la canzone, così il primo Play non parte muto (senza rete: i synth)
    const [bank] = await Promise.all([loadBank(), preloadSounds(useBeat.getState().project).catch(() => undefined)])
    band = await createBand(bank)
    // il transport si fissa ora: durante l'export Tone.getTransport() darebbe quello offline
    transport = Tone.getTransport()
    transport.swingSubdivision = '16n'
    transport.scheduleRepeat(onStep, '16n')
    applyProject(useBeat.getState().project)
    band.mixer.dub.setHandFilter(useBeat.getState().handFilter, 0)
    // ogni modifica al beat arriva subito al motore audio, anche mentre suona
    useBeat.subscribe((s, prev) => {
      if (s.project !== prev.project) applyProject(s.project)
      if (s.handFilter !== prev.handFilter) band?.mixer.dub.setHandFilter(s.handFilter, 0.05)
    })
    return band
  })().catch((error) => {
    preparing = null
    throw error
  })
  return preparing
}

export async function play() {
  const { audio, mixRec } = useBeat.getState()
  // mentre Registra il mix prende la coda, il beat resta fermo
  if (starting || exporting || audio === 'suona' || mixRec === 'prepara') return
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
    songStart = 0
    Tone.getTransport().start('+0.05')
    useBeat.setState({ audio: 'suona' })
  } catch (error) {
    console.error('Audio non avviato:', error)
    useBeat.setState({ audio: 'errore', recording: false })
  } finally {
    starting = false
  }
}

/** Stop: se si sta registrando il mix, la registrazione prende ancora la coda e poi si chiude */
export function stop() {
  if (useBeat.getState().mixRec === 'registra') return void finishMixRecording()
  stopBeat()
}

function stopBeat() {
  // da fermo basta riportare la band sul beat (un esempio fermato prima di partire)
  if (useBeat.getState().audio !== 'suona') return clearExample()
  example = null
  releaseHeld() // un tasto tenuto mentre si registra si scrive fin qui
  Tone.getTransport().stop()
  Tone.getDraw().cancel()
  band?.releaseAll(Tone.now())
  // da fermo la band torna sul pattern aperto: è quello che si sente con i pad, la tastiera e Prova
  songPattern = null
  applyProject(useBeat.getState().project)
  useBeat.setState({ audio: 'spento', playhead: -1, recording: false, songBlock: -1, esempio: null })
}

/** Niente più esempio: suoni, manopole e velocità tornano quelli del beat */
function clearExample() {
  if (!example) return
  example = null
  useBeat.setState({ esempio: null })
  applyProject(useBeat.getState().project)
}

/**
 * Modalità Impara: suona un esempio al posto del beat, che non cambia (niente modifiche da salvare, niente Annulla).
 * Il beat che suonava si ferma; un altro esempio prende il posto di quello che suona, senza ripartire
 */
export async function playExample(id: string, project: Project) {
  const { audio, esempio } = useBeat.getState()
  // mentre si registra il mix o si esporta, l'audio è occupato
  if (exporting || starting || recorder) return
  if (audio === 'suona' && !esempio) stopBeat()
  example = project
  useBeat.setState({ esempio: id })
  // i campioni dell'esempio (chitarra, tromba…) prima di partire; senza rete suonano i synth
  await preloadSounds(project).catch(() => undefined)
  if (useBeat.getState().esempio !== id) return // fermato o cambiato nel frattempo
  applyProject(useBeat.getState().project)
  if (useBeat.getState().audio === 'suona') return
  await play()
  const { audio: ora, esempio: suona } = useBeat.getState()
  // fermato mentre l'audio si accendeva: non deve partire il beat al suo posto
  if (ora === 'suona' && suona !== id) stopBeat()
  // l'audio non è partito: il tasto torna "Senti"
  else if (ora !== 'suona') clearExample()
}

/** Ferma l'esempio: la band torna sul beat, fermo */
export function stopExample() {
  if (useBeat.getState().esempio) stopBeat()
}

/** Il tasto Registra: acceso fa partire il beat se è fermo; spento lascia suonare il beat */
export function toggleRecording() {
  const { recording, audio } = useBeat.getState()
  if (exporting) return // durante l'export il beat non parte: Registra resterebbe acceso a vuoto
  // si registra sul pattern aperto, che si ripete: la canzone si spegne
  if (!recording) setSongMode(false)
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
    if (isDrum(id)) {
      band.drums.trigger({ trackId: id, sound: getTrack(project, id).sound, velocity: 3, roll: 1 }, time)
    } else if (id === 'sampler') {
      band.sampler.trigger(0, 1, time, project.sampler)
    } else if (id === 'chords') {
      band.chords.preview(chordMidis(project.chords.slots.find(Boolean) ?? scaleChords(project.key)[0]), time, 0.8, 0.8)
    } else band[id].preview([trackBase(project.key, id)], time, 0.6, 1)
  })
}

/** Un pad del sampler toccato a mano: suona il pezzo del pattern aperto, anche a beat fermo */
export function playPad(pad: number) {
  return soundNow((band, project, time) => {
    if (!project.sampler.sound) return
    // il suono appena scelto potrebbe essere ancora da decodificare: si sente dal tocco dopo
    void loadSample(project.sampler.sound).catch(() => undefined)
    band.sampler.trigger(pad, 1, time, project.sampler)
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

/** Lascia tutti i tasti tenuti, anche lancio d'eco e sirena: Stop, app in secondo piano, tastiera MIDI staccata */
export function releaseHeld() {
  for (const key of [...pressed.keys()]) {
    const [track, midi] = key.split(':')
    noteOff(track as NoteTrackId, Number(midi))
  }
  if (throwHeld) throwEcho(false)
  if (sirenHeld) siren(null)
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

// ---------- vista Dub: i gesti dal vivo ----------

let throwHeld = false
let sirenHeld = false
let pressedAt = 0 // un dito alzato subito non deve cancellare il colpo appena partito

/** quando suona un gesto dal vivo: adesso, senza l'anticipo dello scheduler */
const liveNow = (b: Band) => (pressedAt = b.mixer.context.immediate())
const releaseNow = () => Math.max(Tone.immediate(), pressedAt + 0.02)

/** Il filtro a mano: da -100 (sott'acqua) a +100 (sottile). Resta dove lo lasci, anche a beat fermo */
export const setHandFilter = (x: number) => useBeat.setState({ handFilter: Math.round(Math.min(100, Math.max(-100, x))) })

/** Lancio d'eco: finché tieni il dito il beat entra nell'eco, poi le ripetizioni vanno avanti da sole */
export function throwEcho(on: boolean) {
  throwHeld = on
  if (!on) return band?.mixer.dub.throwEcho(false, releaseNow())
  void soundNow((b) => {
    if (throwHeld) b.mixer.dub.throwEcho(true, liveNow(b))
  })
}

/** La sirena suona finché tieni il dito; null = dito alzato */
export function siren(type: SirenType | null) {
  sirenHeld = type !== null
  if (!type) return band?.mixer.dub.sirenOff(releaseNow())
  void soundNow((b, project) => {
    if (sirenHeld) b.mixer.dub.sirenOn(type, project.bpm, liveNow(b))
  })
}

export const springHit = () => soundNow((b) => b.mixer.dub.springHit(liveNow(b)))

/** VU: il picco in dB di sinistra e destra; null finché l'audio non è pronto */
export const meterLevels = () => band?.mixer.levels() ?? null

// ---------- Registra il mix ----------

const MIX_MAX_SECONDS = 600
let recorder: Tone.Recorder | null = null
let recordStart = 0
let recordLimit = -1

/** Il registratore del browser (MediaRecorder): c'è su Chrome, Edge e Safari da iOS 14.5 */
export const mixRecordSupported = () => Tone.Recorder.supported

/** da quanti secondi si registra il mix, per il cronometro */
export const mixSeconds = () => (recorder && band ? band.mixer.context.immediate() - recordStart : 0)

/** Il tasto Registra il mix: registra quello che esce dalle casse, gesti dal vivo compresi */
export async function toggleMixRecording() {
  const { mixRec } = useBeat.getState()
  if (mixRec === 'registra') return finishMixRecording()
  if (mixRec === 'prepara' || exporting || recorder || !mixRecordSupported()) return
  await play()
  if (!band || recorder || useBeat.getState().audio !== 'suona') return
  const context = band.mixer.context
  const rec = new Tone.Recorder({ context })
  recorder = rec
  try {
    band.mixer.output.connect(rec)
    await rec.start()
  } catch (error) {
    console.error('Registrazione del mix non partita:', error)
    closeRecorder(rec)
    useBeat.setState({ mixRec: 'errore', mixWav: null })
    return
  }
  recordStart = context.immediate()
  // al massimo 10 minuti, contati con l'orologio dell'audio: poi si chiude da sola
  recordLimit = context.setTimeout(() => void finishMixRecording(), MIX_MAX_SECONDS)
  useBeat.setState({ mixRec: 'registra', mixWav: null })
  // Stop toccato mentre il registratore partiva: si chiude subito, con la sua coda
  if (useBeat.getState().audio !== 'suona') void finishMixRecording()
}

/** Stacca il registratore dal master e lo libera, anche se si è fermato a metà */
function closeRecorder(rec: Tone.Recorder) {
  band?.mixer.output.disconnect(rec)
  if (rec.state === 'started') rec.stop().catch(() => undefined)
  rec.dispose()
  recorder = null
}

/** Ferma il beat, prende 2 s di coda per eco e riverbero e scrive il WAV */
async function finishMixRecording() {
  const rec = recorder
  if (!rec || !band || useBeat.getState().mixRec !== 'registra') return
  const context = band.mixer.context
  context.clearTimeout(recordLimit)
  useBeat.setState({ mixRec: 'prepara' })
  stopBeat()
  try {
    // l'orologio di setTimeout corre avanti di lookAhead: lo si aggiunge per avere 2 s veri di coda
    await new Promise((done) => context.setTimeout(done, TAIL_SECONDS + context.lookAhead))
    const blob = await rec.stop()
    // il browser registra compresso (m4a su iPhone, webm su Chrome): si decodifica e si riscrive in WAV
    const audio = await context.decodeAudioData(await blob.arrayBuffer())
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
    useBeat.setState({ mixRec: 'pronto', mixWav: new Blob([encodeWav(channels, audio.sampleRate)], { type: 'audio/wav' }) })
  } catch (error) {
    console.error('Registrazione del mix non riuscita:', error)
    useBeat.setState({ mixRec: 'errore', mixWav: null })
  } finally {
    closeRecorder(rec)
  }
}

/** Il WAV registrato è stato salvato o lasciato: si torna pronti per una registrazione nuova */
export const clearMixRecording = () => useBeat.setState({ mixRec: 'spento', mixWav: null })

/** Ferma il beat e lo calcola in WAV: le battute richieste (del pattern aperto) o tutta la canzone, più 2 secondi di coda */
export async function exportAudio(bars: number | 'canzone'): Promise<Blob> {
  // Play appena toccato: la band si sta costruendo nel contesto dal vivo e l'export lo cambierebbe a metà
  if (exporting || starting || recorder) throw new Error('Audio occupato: riprova tra un attimo')
  stop()
  exporting = true
  try {
    await preparing?.catch(() => undefined) // una Prova che sta preparando la band finisce prima
    const project = useBeat.getState().project
    return await (bars === 'canzone' ? renderSong(project) : renderWav(project, bars))
  } finally {
    exporting = false
  }
}
