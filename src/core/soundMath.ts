// Dalle manopole (0-100) ai valori veri del suono: secondi, hertz, guadagno.
// Le curve sono esponenziali perché l'orecchio sente i rapporti, non le differenze.

const expMap = (v: number, min: number, max: number) => min * (max / min) ** (v / 100)

/** Lunghezza: 100 = tutto il campione (null); sotto, da 20 ms a quasi 2 s */
export const lengthSeconds = (length: number): number | null => (length >= 100 ? null : expMap(length, 0.02, 2))

/** Attacco: 0 = subito; poi fino a mezzo secondo */
export const attackSeconds = (attack: number) => (attack <= 0 ? 0 : expMap(attack, 0.001, 0.5))

/** Rilascio: da 10 ms a 2 s (25 ≈ 40 ms, la coda corta della Fase 1) */
export const releaseSeconds = (release: number) => expMap(release, 0.01, 2)

/** Tono: frequenza di taglio del filtro, da 40 Hz a 18 kHz */
export const cutoffHz = (tone: number) => expMap(tone, 40, 18000)

/** Risonanza: Q del filtro, da 0,7 (piatto) a 12 (fischia) */
export const filterQ = (resonance: number) => 0.7 + (resonance / 100) * 11.3

/** Mandata a riverbero ed eco: guadagno 0-1, con curva morbida */
export const sendGain = (send: number) => (send / 100) ** 2

/** Spinta: curva della saturazione. A 0 il segnale passa uguale; il picco resta sempre a 1. */
export function driveShape(drive: number): (x: number) => number {
  const k = (drive / 100) * 12
  return k <= 0 ? (x) => x : (x) => Math.tanh(k * x) / Math.tanh(k)
}

/** Durata di un sedicesimo, in secondi */
export const sixteenthSeconds = (bpm: number) => 60 / bpm / 4

/** Eco a tempo: un ottavo puntato, il classico delay del dub */
export const echoSeconds = (bpm: number) => (60 / bpm) * 0.75
