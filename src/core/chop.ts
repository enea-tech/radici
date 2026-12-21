// Il sampler come dati: un suono tagliato in pezzi (chop), un pad per pezzo.
import { CHOP_MIN, clamp, emptyRow, PAD_COUNTS, type Project, type SamplerTrack } from './project'

const ms = (s: number) => Math.round(s * 1000) / 1000

/** n pezzi uguali */
export const equalChops = (seconds: number, n: number): number[] => Array.from({ length: n }, (_, i) => ms((seconds * i) / n))

/**
 * n pezzi che partono dove il suono "attacca": si misura il volume ogni 10 ms e si prendono
 * i punti dove sale di più, lontani almeno 50 ms. Se i colpi sono meno di n,
 * i pezzi che mancano si ottengono dividendo a metà i più lunghi.
 */
export function onsetChops(samples: Float32Array, sampleRate: number, n: number): number[] {
  const hop = Math.max(1, Math.round(sampleRate * 0.01))
  const frames = Math.floor(samples.length / hop)
  const seconds = samples.length / sampleRate
  const level = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let sum = 0
    for (let i = f * hop; i < (f + 1) * hop; i++) sum += samples[i] * samples[i]
    level[f] = Math.sqrt(sum / hop)
  }
  const rise = (f: number) => level[f] - (f > 0 ? level[f - 1] : 0)
  let strongest = 0
  for (let f = 0; f < frames; f++) strongest = Math.max(strongest, rise(f))
  // i candidati: punte di salita sopra il 10% della più forte
  const peaks: number[] = []
  for (let f = 0; f < frames; f++) {
    const r = rise(f)
    if (r > strongest * 0.1 && (f === 0 || r >= rise(f - 1)) && (f + 1 >= frames || r > rise(f + 1))) peaks.push(f)
  }
  peaks.sort((a, b) => rise(b) - rise(a))
  const gap = Math.ceil(0.05 / 0.01)
  const chosen: number[] = []
  for (const f of peaks) {
    if (chosen.length === n) break
    if (chosen.every((c) => Math.abs(c - f) >= gap)) chosen.push(f)
  }
  // un pelo prima della salita, per non tagliare l'attacco
  const starts = chosen.map((f) => ms(Math.max(0, (f * hop) / sampleRate - 0.005))).sort((a, b) => a - b)
  if (starts.length === 0) starts.push(0)
  while (starts.length < n) {
    // divide a metà il pezzo più lungo
    let longest = 0
    let size = -1
    starts.forEach((s, i) => {
      const len = (starts[i + 1] ?? seconds) - s
      if (len > size) [longest, size] = [i, len]
    })
    starts.splice(longest + 1, 0, ms(starts[longest] + size / 2))
  }
  return starts
}

/** Dove finisce il pezzo di un pad: dove parte il successivo, o alla fine del suono */
export const chopEnd = (s: SamplerTrack, pad: number) => s.chops[pad + 1] ?? s.sampleSeconds

/** In ordine e dentro il suono: lo usano i tagli nuovi e la lettura dei file */
export function cleanChops(chops: number[], seconds: number): number[] {
  return chops.map((c) => ms(clamp(c, 0, seconds))).sort((a, b) => a - b)
}

/** Nuovi tagli: le righe di step restano ai loro pad, quelle in più nascono vuote */
export function setChops(p: Project, chops: number[]): Project {
  if (!(PAD_COUNTS as readonly number[]).includes(chops.length) || !p.sampler.sound) return p
  const pads = chops.map((_, i) => p.sampler.pads[i] ?? emptyRow())
  return { ...p, sampler: { ...p.sampler, chops: cleanChops(chops, p.sampler.sampleSeconds), pads } }
}

/** Mette un suono nel sampler, tagliato in parti uguali; il ritmo dei pad resta */
export function setSample(p: Project, sample: { id: string; name: string; seconds: number }, count = p.sampler.pads.length || PAD_COUNTS[0]): Project {
  const sampler = { ...p.sampler, sound: sample.id, sampleName: sample.name.slice(0, 60), sampleSeconds: ms(sample.seconds) }
  return setChops({ ...p, sampler }, equalChops(sample.seconds, count))
}

/** Sposta l'inizio di un pezzo, senza scavalcare quelli vicini */
export function moveChop(p: Project, pad: number, seconds: number): Project {
  const s = p.sampler
  if (s.chops[pad] === undefined || !Number.isFinite(seconds)) return p
  const min = pad === 0 ? 0 : s.chops[pad - 1] + CHOP_MIN
  const max = chopEnd(s, pad) - CHOP_MIN
  const at = ms(clamp(seconds, min, Math.max(min, max)))
  return { ...p, sampler: { ...s, chops: s.chops.map((c, i) => (i === pad ? at : c)) } }
}
