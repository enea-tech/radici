// Registrare dalla tastiera: da "dove eravamo nel beat" a una nota del piano roll, e i messaggi MIDI.
// Logica pura: chi chiama legge il tempo dal Transport di Tone.

/**
 * La nota suonata dal tasto premuto a pressStep e lasciato a releaseStep (sedicesimi contati da Play, con la virgola).
 * L'inizio si aggancia al sedicesimo più vicino, la durata a quanti sedicesimi è stato tenuto (almeno 1).
 * Il giro ricomincia da solo: l'inizio si conta dentro il giro, e la nota non va oltre la sua fine.
 */
export function quantizeNote(pressStep: number, releaseStep: number, loopSteps: number): { start: number; length: number } {
  const start = Math.round(Math.max(0, pressStep)) % loopSteps
  const length = Math.max(1, Math.round(releaseStep - pressStep))
  return { start, length: Math.min(length, loopSteps - start) }
}

/**
 * Con lo swing Tone ritarda i sedicesimi dispari di 2/3 × swing: il tempo sentito torna sulla griglia dritta,
 * così una nota suonata sul sedicesimo "in ritardo" si aggancia a quello e non al successivo.
 */
export function unswing(step: number, swing: number): number {
  const delay = (2 / 3) * (swing / 100)
  const pair = Math.floor(step / 2) * 2
  const at = step - pair
  return pair + (at < 1 + delay ? at / (1 + delay) : 1 + (at - 1 - delay) / (1 - delay))
}

export interface MidiNote {
  on: boolean
  /** numero MIDI: 60 = Do centrale (Do4) */
  midi: number
  /** forza: 1 piano, 2 medio, 3 forte */
  velocity: 1 | 2 | 3
}

/** Legge un messaggio MIDI: solo "tasto giù" e "tasto su", su qualsiasi canale; il resto (pedali, rotelle) si ignora */
export function parseMidi(data: ArrayLike<number>): MidiNote | null {
  const [status = 0, midi = 0, force = 0] = Array.from(data)
  const kind = status & 0xf0
  // molte tastiere mandano il "tasto su" come "tasto giù" con forza 0
  if (kind === 0x80 || (kind === 0x90 && force === 0)) return { on: false, midi, velocity: 1 }
  if (kind === 0x90) return { on: true, midi, velocity: force < 43 ? 1 : force < 86 ? 2 : 3 }
  return null
}
