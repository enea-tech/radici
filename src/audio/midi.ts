// Tastiera MIDI (solo computer, Chrome o Edge: su iPhone il MIDI web non esiste).
// Le note vanno alla traccia aperta, Basso o Melodia, e registrano come i tasti sullo schermo.
import { create } from 'zustand'
import type { NoteTrackId } from '../core/project'
import { parseMidi } from '../core/record'
import { noteOff, noteOn, releaseHeld } from './beatPlayer'
import { unlockAudio } from './engine'

export const midiSupported = () => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator

export type MidiStatus = 'spento' | 'attesa' | 'collegato' | 'negato'
export const useMidi = create<{ status: MidiStatus; inputs: string[] }>(() => ({ status: 'spento', inputs: [] }))

let target: NoteTrackId | null = null
/** la traccia che si sta guardando; null nelle viste senza note: la tastiera MIDI tace */
export const setMidiTarget = (track: NoteTrackId | null) => {
  target = track
}

// un tasto tenuto mentre cambi vista si spegne sulla traccia dove si è acceso
const held = new Map<number, NoteTrackId>()

function onMessage(event: MIDIMessageEvent) {
  const note = event.data && parseMidi(event.data)
  if (!note) return
  if (note.on) {
    if (!target) return
    held.set(note.midi, target)
    noteOn(target, note.midi, note.velocity)
  } else {
    const track = held.get(note.midi)
    held.delete(note.midi)
    if (track) noteOff(track, note.midi)
  }
}

let access: MIDIAccess | null = null

/** Va chiamata da un tocco: il browser chiede il permesso, e l'audio si accende già ora */
export async function connectMidi() {
  void unlockAudio().catch(() => undefined)
  if (access) return
  useMidi.setState({ status: 'attesa' })
  try {
    access = await navigator.requestMIDIAccess()
  } catch {
    useMidi.setState({ status: 'negato' })
    return
  }
  const midi = access
  // anche le tastiere attaccate dopo; una tastiera staccata non manda più "tasto lasciato"
  const listen = () => {
    if (held.size) releaseHeld()
    held.clear()
    const inputs = [...midi.inputs.values()]
    for (const input of inputs) input.onmidimessage = onMessage
    useMidi.setState({ status: 'collegato', inputs: inputs.map((i) => i.name || 'Tastiera MIDI') })
  }
  midi.onstatechange = listen
  listen()
}
