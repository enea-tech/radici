// Dalle manopole (0-100) ai valori veri del suono: secondi, hertz, guadagno.
// Le curve sono esponenziali perché l'orecchio sente i rapporti, non le differenze.
import type { EchoTime } from './project'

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

/** quanti battiti dura ogni tempo dell'eco */
const ECHO_BEATS: Record<EchoTime, number> = { '4n': 1, '8n.': 0.75, '8n': 0.5, '8t': 1 / 3 }

/** Eco a tempo: di partenza un ottavo puntato, il classico delay del dub */
export const echoSeconds = (bpm: number, time: EchoTime = '8n.') => (60 / bpm) * ECHO_BEATS[time]

/** Ripetizioni dell'eco → ritorno dell'anello: mai sopra 0,95, così l'eco quasi infinita non esplode */
export const echoFeedback = (repeats: number) => (Math.min(100, Math.max(0, repeats)) / 100) * 0.95

/**
 * Compressore del master: a 0 non fa niente (rapporto 1). Più si alza, più la soglia scende e il rapporto sale;
 * il recupero (makeup) rimette metà del volume tolto ai colpi forti, così il mix sembra più pieno.
 */
export function compressorSettings(amount: number) {
  const a = Math.min(100, Math.max(0, amount)) / 100
  const threshold = -24 * a
  const ratio = 1 + 5 * a
  return { threshold, ratio, makeupDb: 0.5 * -threshold * (1 - 1 / ratio) }
}

/**
 * Il filtro a mano: da -100 (sott'acqua, toglie gli alti) a +100 (sottile, toglie i bassi). Al centro è spento:
 * passa-basso a 20 kHz e passa-alto a 20 Hz. Allontanandosi dal centro il filtro "canta" un po' di più.
 */
export function handFilter(x: number) {
  const v = Math.min(100, Math.max(-100, x)) / 100
  const q = 0.7 + 4.3 * Math.abs(v)
  if (Math.abs(v) < 0.03) return { lowpass: 20000, highpass: 20, q: 0.7 }
  return v < 0 ? { lowpass: 20000 * (150 / 20000) ** -v, highpass: 20, q } : { lowpass: 20000, highpass: 20 * (4000 / 20) ** v, q }
}

/** Il salvavita in fondo al master: dritto fino a 0,9, sopra arrotonda i picchi e non arriva mai a 1 (il WAV non gracchia) */
export function softClip(x: number) {
  const a = Math.abs(x)
  return a <= 0.9 ? x : Math.sign(x) * (0.9 + 0.08 * Math.tanh((a - 0.9) / 0.08))
}

/** VU: da dB a quanto è piena la barra, 0-1 (sotto -48 dB vuota, a 0 dB piena) */
export const meterHeight = (db: number) => (Number.isFinite(db) ? Math.min(1, Math.max(0, (db + 48) / 48)) : 0)
