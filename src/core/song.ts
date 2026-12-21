// Pattern e canzone. Le tracce del progetto sono il pattern aperto; gli altri aspettano in project.patterns.
// Così tutte le funzioni che modificano il beat lavorano sul pattern aperto senza saperlo.
import {
  emptyRow,
  SONG_MAX,
  STEP_COUNT,
  type Channel,
  type PatternContent,
  type PatternId,
  type PatternPart,
  type Project,
} from './project'

/** Di una traccia tiene suono, manopole e note: volume, mute e solo restano alla canzone */
function part<T extends Channel>(channel: T): PatternPart<T> {
  const { volume: _volume, mute: _mute, solo: _solo, ...rest } = channel
  return rest
}

/** Il contenuto del pattern aperto */
export function extractPattern(p: Project): PatternContent {
  return {
    kit: p.kit,
    bars: p.bars,
    drums: p.drums.tracks.map(part),
    bass: part(p.bass),
    chords: part(p.chords),
    lead: part(p.lead),
    sampler: part(p.sampler),
  }
}

/** Mette un contenuto al posto del pattern aperto: volume, mute e solo delle tracce restano */
export function applyPattern(p: Project, c: PatternContent): Project {
  return {
    ...p,
    kit: c.kit,
    bars: c.bars,
    drums: { ...p.drums, tracks: p.drums.tracks.map((t) => ({ ...t, ...c.drums.find((d) => d.id === t.id) })) },
    bass: { ...p.bass, ...c.bass },
    chords: { ...p.chords, ...c.chords },
    lead: { ...p.lead, ...c.lead },
    sampler: { ...p.sampler, ...c.sampler },
  }
}

/** Gli stessi suoni, senza note */
export function emptyPattern(c: PatternContent): PatternContent {
  return {
    ...c,
    drums: c.drums.map((d) => ({ ...d, ...emptyRow() })),
    bass: { ...c.bass, notes: [] },
    chords: { ...c.chords, slots: c.chords.slots.map(() => null) },
    lead: { ...c.lead, notes: [] },
    sampler: { ...c.sampler, pads: c.sampler.pads.map(emptyRow) },
  }
}

/** Il contenuto di un pattern qualsiasi; uno mai usato è vuoto, con i suoni del pattern A */
export function patternContent(p: Project, id: PatternId): PatternContent {
  if (id === p.pattern) return extractPattern(p)
  const stored = p.patterns[id]
  if (stored) return stored
  return emptyPattern(p.pattern === 'A' || !p.patterns.A ? extractPattern(p) : p.patterns.A)
}

/** true se il pattern ha almeno uno step, una nota o un accordo */
export function hasNotes(c: PatternContent): boolean {
  return (
    c.drums.some((d) => d.steps.some(Boolean)) ||
    c.bass.notes.length > 0 ||
    c.chords.slots.some(Boolean) ||
    c.lead.notes.length > 0 ||
    c.sampler.pads.some((r) => r.steps.some(Boolean))
  )
}

const without = (patterns: Project['patterns'], id: PatternId) => {
  const rest = { ...patterns }
  delete rest[id]
  return rest
}

/** Apre un altro pattern: quello aperto va a riposare in patterns */
export function openPattern(p: Project, id: PatternId): Project {
  if (id === p.pattern) return p
  const target = patternContent(p, id)
  return applyPattern({ ...p, pattern: id, patterns: without({ ...p.patterns, [p.pattern]: extractPattern(p) }, id) }, target)
}

const views = new WeakMap<Project, Map<PatternId, Project>>()

/** Il progetto come se fosse aperto quel pattern: serve a suonarlo e a esportarlo. Sempre lo stesso oggetto per lo stesso progetto */
export function patternView(p: Project, id: PatternId): Project {
  if (id === p.pattern) return p
  let cache = views.get(p)
  if (!cache) views.set(p, (cache = new Map()))
  let view = cache.get(id)
  if (!view) cache.set(id, (view = applyPattern(p, patternContent(p, id))))
  return view
}

/** Copia il pattern aperto in un altro, che perde quello che aveva */
export function copyPattern(p: Project, to: PatternId): Project {
  if (to === p.pattern) return p
  return { ...p, patterns: { ...p.patterns, [to]: extractPattern(p) } }
}

/** Toglie tutte le note del pattern aperto; i suoni restano */
export const clearPattern = (p: Project): Project => applyPattern(p, emptyPattern(extractPattern(p)))

// ---------- la canzone ----------

export function addBlock(p: Project, id: PatternId): Project {
  if (p.song.length >= SONG_MAX) return p
  return { ...p, song: [...p.song, id] }
}

/** Toglie un blocco; l'ultimo resta, una canzone vuota non suonerebbe */
export function removeBlock(p: Project, index: number): Project {
  if (p.song.length <= 1 || !p.song[index]) return p
  return { ...p, song: p.song.filter((_, i) => i !== index) }
}

/** Sposta un blocco prima (-1) o dopo (+1) */
export function moveBlock(p: Project, index: number, delta: -1 | 1): Project {
  const to = index + delta
  if (!p.song[index] || !p.song[to]) return p
  const song = [...p.song]
  ;[song[index], song[to]] = [song[to], song[index]]
  return { ...p, song }
}

export interface Block {
  /** posizione nella canzone, da 0 */
  index: number
  id: PatternId
  /** primo step del blocco, dall'inizio della canzone */
  start: number
  /** quanti step dura: il giro del suo pattern */
  steps: number
}

const blocks = new WeakMap<Project, Block[]>()

export function songBlocks(p: Project): Block[] {
  let list = blocks.get(p)
  if (!list) {
    let start = 0
    list = p.song.map((id, index) => {
      const steps = patternView(p, id).bars * STEP_COUNT
      const block = { index, id, start, steps }
      start += steps
      return block
    })
    blocks.set(p, list)
  }
  return list
}

/** Quanti step dura tutta la canzone */
export function songSteps(p: Project): number {
  const list = songBlocks(p)
  const last = list[list.length - 1]
  return last ? last.start + last.steps : 0
}

/** Il blocco che suona allo step n della canzone (che ricomincia alla fine) e lo step dentro il blocco */
export function blockAt(p: Project, n: number): Block & { local: number } {
  const total = songSteps(p)
  const at = total > 0 ? n % total : 0
  const block = songBlocks(p).find((b) => at < b.start + b.steps) ?? { index: 0, id: p.pattern, start: 0, steps: p.bars * STEP_COUNT }
  return { ...block, local: at - block.start }
}

/** I suoni del sampler usati dal beat, in tutti i pattern (id del magazzino) */
export const usedSamples = (p: Project): string[] =>
  [...new Set([p.sampler.sound, ...Object.values(p.patterns).map((c) => c?.sampler.sound)])].filter((id): id is string => !!id)

/** I pattern usati nella canzone, ognuno una volta */
export const songPatterns = (p: Project): PatternId[] => [...new Set(p.song)]
