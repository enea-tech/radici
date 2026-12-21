// Il beat scritto come testo a griglie per Claude, e la risposta di Claude riletta come beat.
// La regola: una riga presente sostituisce quella parte, una riga assente la lascia com'è.
// Alla fine tutto passa da parseProject, lo stesso controllo dei file: numeri nei limiti, note con le regole di addNote.
import { midiToNote, noteToMidi, parseChord, ROOTS, SCALE_IDS, type ScaleId } from './music'
import { addNote, NOTE_RANGE, setBars } from './parts'
import {
  BAR_OPTIONS,
  DEFAULT_SETTINGS,
  ECHO_TIMES,
  PATTERN_IDS,
  SCHEMA_VERSION,
  SETTING_LIMITS,
  SONG_MAX,
  STEP_COUNT,
  TRACK_IDS,
  clamp,
  getChannel,
  setBpm,
  setSwing,
  type Bars,
  type Channel,
  type ChannelId,
  type Note,
  type NoteTrackId,
  type NumericSetting,
  type PatternId,
  type Project,
  type Roll,
  type SoundSettings,
  type StepRow,
  type TrackId,
  type Velocity,
} from './project'
import { parseProject, ProjectFileError, type Catalog } from './projectFile'
import { extractPattern, hasNotes, patternContent, patternView } from './song'

export interface ClaudeImport {
  project: Project
  /** le righe saltate perché sbagliate, da mostrare all'utente */
  avvisi: string[]
}

/** I canali con il nome che hanno nel testo: la batteria come nel file, gli strumenti in italiano */
export const CHANNEL_IDS: readonly ChannelId[] = [...TRACK_IDS, 'bass', 'chords', 'lead', 'sampler']
const NOME_CANALE: Record<ChannelId, string> = {
  kick: 'kick',
  snare: 'snare',
  rimshot: 'rimshot',
  clap: 'clap',
  closedHat: 'closedHat',
  openHat: 'openHat',
  shaker: 'shaker',
  perc: 'perc',
  bass: 'basso',
  chords: 'accordi',
  lead: 'melodia',
  sampler: 'sampler',
}
const CANALE_DAL_NOME = new Map(CHANNEL_IDS.map((id) => [NOME_CANALE[id].toLowerCase(), id]))

/** Le manopole con il nome del testo, nell'ordine in cui si scrivono */
export const NOMI_MANOPOLE: Record<NumericSetting, string> = {
  pitch: 'intonazione',
  length: 'lunghezza',
  tone: 'tono',
  drive: 'spinta',
  reverb: 'riverbero',
  echo: 'eco',
  attack: 'attacco',
  release: 'rilascio',
  resonance: 'risonanza',
  pan: 'pan',
  low: 'bassi',
  mid: 'medi',
  high: 'alti',
}
const MANOPOLE = Object.keys(NOMI_MANOPOLE) as NumericSetting[]
const MANOPOLA_DAL_NOME = new Map(MANOPOLE.map((k) => [NOMI_MANOPOLE[k], k]))

const NOTE_TRACCIA: Record<NoteTrackId, string> = { bass: 'note basso', lead: 'note melodia' }
const FORZA = ['.', 'o', 'x', 'X'] as const
const FORZA_NOTA = ['', 'piano', 'medio', ''] as const
const percento = (v: number) => Math.round(v * 100)

// ---------- dal beat al testo ----------

function grid(row: StepRow): string {
  const tokens = row.steps.map((v, i) => FORZA[v] + (v && row.rolls[i] > 1 ? row.rolls[i] : ''))
  return [0, 4, 8, 12].map((i) => tokens.slice(i, i + 4).join(' ')).join(' | ')
}

function notesText(notes: Note[]): string {
  if (!notes.length) return 'nessuna'
  return notes
    .map((n) => [n.start + 1, n.pitch, n.length, FORZA_NOTA[n.velocity], n.glide ? 'glide' : ''].filter(Boolean).join(' '))
    .join(', ')
}

function chordsText(slots: (string | null)[]): string {
  const bars: string[] = []
  for (let i = 0; i < slots.length; i += 2) bars.push(slots.slice(i, i + 2).map((s) => s ?? '-').join(' '))
  return bars.join(' | ')
}

function soundText(id: ChannelId, sound: string, s: SoundSettings): string {
  const items = id === 'sampler' ? [] : [sound]
  for (const k of MANOPOLE) if (s[k] !== DEFAULT_SETTINGS[k]) items.push(`${NOMI_MANOPOLE[k]} ${s[k]}`)
  if (s.filter === 'highpass') items.push('passa-alto')
  if (s.reverse) items.push('al contrario')
  return items.join(', ') || 'normale'
}

const elenco = (set: ReadonlySet<string>) => [...set].join(', ')

/** Le istruzioni in testa al testo: Claude capisce il formato senza che l'utente spieghi niente */
function legenda(catalog: Catalog): string[] {
  const range = (t: NoteTrackId) => `${midiToNote(NOTE_RANGE[t].min)}-${midiToNote(NOTE_RANGE[t].max)}`
  return [
    '# Ciao Claude! Questo è un beat fatto con Radici, una drum machine (reggae, dancehall, reggaeton, rap, trap, sapori mediterranei).',
    '# Non puoi sentirlo, ma qui c’è tutto, nota per nota. Cosa ti chiedo è nella riga "note per claude".',
    '# Se lo modifichi, rispondimi con il beat intero in questo stesso formato, dentro un blocco di codice: lo incollo in Radici con "Importa da Claude".',
    '# Le righe che non scrivi restano come sono; quelle che iniziano con # le salto. Le spiegazioni mettile fuori dal blocco.',
    '#',
    '# Batteria: una riga per traccia, 16 step (sedicesimi) = 1 battuta che si ripete. X forte, x medio, o piano, . vuoto;',
    '#   X3 = raffica di 3 colpi nello stesso step (da 2 a 4). Le | servono solo a leggere.',
    '# giro: 1, 2 o 4 battute per basso, accordi e melodia.',
    '# Note di basso e melodia: "passo nota durata", separate da virgole. Passo da 1 (inizio del giro) a 16 × giro,',
    '#   nota in inglese con l’ottava (A2, C#3), durata in step; poi "piano" o "medio" (se no è forte) e "glide"',
    `#   (scivola dalla nota prima, che deve finire attaccata). Una nota alla volta. Basso ${range('bass')}, melodia ${range('lead')}. "nessuna" = vuota.`,
    '# Accordi: 2 per battuta (mezza battuta l’uno), | tra le battute, - = casella vuota. Nomi inglesi: Am, C, F#m, Bdim.',
    `# Ritmi degli accordi: ${elenco(catalog.rhythms)}.`,
    `# tonalità: nota (${ROOTS.join(' ')}) e scala (${SCALE_IDS.join(', ')}). canzone: i pattern A-D in fila (massimo ${SONG_MAX}).`,
    `# Suoni della batteria: ${elenco(catalog.drums)}.`,
    `# Suoni del basso: ${elenco(catalog.bass)}. Accordi: ${elenco(catalog.chords)}. Melodia: ${elenco(catalog.lead)}.`,
    '# Nelle righe "suono", dopo il suono, solo le manopole diverse dal normale: intonazione (-12..12 semitoni),',
    '#   lunghezza e tono (0-100, normale 100), rilascio (0-100, normale 25), spinta, riverbero, eco, attacco, risonanza (0-100, normale 0),',
    '#   pan (-100..100), bassi, medi, alti (-12..12 dB); "passa-alto" e "al contrario" se servono.',
    '# volumi: 0-100 per traccia. mix: riverbero sala o molla, eco 4n / 8n. / 8n / 8t, ripetizioni, compressore e volume 0-100.',
    '# Il suono del sampler è un audio: si cambiano solo i colpi dei pad e le manopole.',
  ]
}

/** I pattern da scrivere: quello aperto, quelli della canzone e quelli con qualcosa dentro */
function patternsToWrite(p: Project): PatternId[] {
  return PATTERN_IDS.filter((id) => id === p.pattern || p.song.includes(id) || hasNotes(patternContent(p, id)))
}

export function projectToClaudeText(p: Project, catalog: Catalog): string {
  const lines = [
    ...legenda(catalog),
    '',
    `nome: ${p.name}`,
    `note per claude: ${p.note.replace(/\s*\n\s*/g, ' ').trim() || 'nessuna'}`,
    `bpm: ${p.bpm}`,
    `swing: ${p.swing}`,
    `tonalità: ${p.key.root} ${p.key.scale}`,
    `canzone: ${p.song.join(' ')}`,
    `volumi: ${CHANNEL_IDS.map((id) => `${NOME_CANALE[id]} ${percento(getChannel(p, id).volume)}`).join(', ')}`,
    `mix: riverbero ${p.mix.reverb}, eco ${p.mix.echoTime}, ripetizioni ${p.mix.echoRepeats}, compressore ${p.mix.compress}, volume ${percento(p.mix.volume)}`,
  ]
  for (const id of patternsToWrite(p)) {
    const v = patternView(p, id)
    lines.push('', `== Pattern ${id} ==`, `kit: ${v.kit}`, `giro: ${v.bars}`)
    for (const t of v.drums.tracks) lines.push(`${NOME_CANALE[t.id]}: ${grid(t)}`)
    lines.push(`${NOTE_TRACCIA.bass}: ${notesText(v.bass.notes)}`)
    lines.push(`accordi: ${chordsText(v.chords.slots)}`, `ritmo accordi: ${v.chords.rhythm}`)
    lines.push(`${NOTE_TRACCIA.lead}: ${notesText(v.lead.notes)}`)
    if (v.sampler.sound) {
      lines.push(`# sampler: «${v.sampler.sampleName}», ${v.sampler.pads.length} pezzi`)
      v.sampler.pads.forEach((row, i) => lines.push(`pad ${i + 1}: ${grid(row)}`))
    }
    for (const c of CHANNEL_IDS) {
      if (c === 'sampler' && !v.sampler.sound) continue
      const ch = getChannel(v, c)
      lines.push(`suono ${NOME_CANALE[c]}: ${soundText(c, ch.sound, ch.settings)}`)
    }
  }
  return lines.join('\n') + '\n'
}

// ---------- dal testo al beat ----------

interface Riga {
  key: string
  value: string
}

const CHIAVI_GLOBALI = new Set(['nome', 'note per claude', 'bpm', 'swing', 'tonalità', 'tonalita', 'canzone', 'volumi', 'mix'])
const STRUMENTI = new Set(['basso', 'accordi', 'melodia', 'sampler'])

function isPatternKey(key: string): boolean {
  return (
    ['kit', 'giro', 'accordi', 'ritmo accordi', NOTE_TRACCIA.bass, NOTE_TRACCIA.lead].includes(key) ||
    (CANALE_DAL_NOME.has(key) && !STRUMENTI.has(key)) ||
    /^pad \d+$/.test(key) ||
    (key.startsWith('suono ') && CANALE_DAL_NOME.has(key.slice(6).trim()))
  )
}

/** Una riga di 16 step, o il motivo per cui non va */
export function parseGrid(value: string): StepRow | string {
  let tokens = value.replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean)
  // anche scritta tutta attaccata: "X...x..."
  if (tokens.length === 1 && tokens[0].length === STEP_COUNT) tokens = [...tokens[0]]
  if (tokens.length !== STEP_COUNT) return `${tokens.length} step invece di ${STEP_COUNT}`
  const steps: Velocity[] = []
  const rolls: Roll[] = []
  for (const t of tokens) {
    const m = /^([.\-oxX0-3])([1-4])?$/.exec(t)
    if (!m) return `non capisco "${t}"`
    const v = ('.-0'.includes(m[1]) ? 0 : m[1] === 'o' || m[1] === '1' ? 1 : m[1] === 'x' || m[1] === '2' ? 2 : 3) as Velocity
    steps.push(v)
    rolls.push((v ? Number(m[2] ?? 1) : 1) as Roll)
  }
  return { steps, rolls }
}

const fixCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function parseNotes(value: string): { notes: Note[]; sbagliate: string[] } {
  const notes: Note[] = []
  const sbagliate: string[] = []
  if (!value || /^(nessun|-$)/i.test(value)) return { notes, sbagliate }
  for (const part of value.split(/[,;]/)) {
    const t = part.trim().split(/\s+/).filter(Boolean)
    if (!t.length) continue
    const step = Number(t[0])
    const pitch = fixCase(t[1] ?? '')
    const length = Number(t[2])
    if (!Number.isInteger(step) || step < 1 || noteToMidi(pitch) === null || !Number.isInteger(length) || length < 1) {
      sbagliate.push(`"${part.trim()}"`)
      continue
    }
    const rest = t.slice(3).map((s) => s.toLowerCase())
    const velocity = rest.includes('piano') ? 1 : rest.includes('medio') ? 2 : 3
    notes.push({ pitch, start: step - 1, length, velocity, glide: rest.includes('glide') })
  }
  return { notes: notes.sort((a, b) => a.start - b.start), sbagliate }
}

function parseSound(value: string, id: ChannelId): { sound?: string; settings: SoundSettings; sbagliate: string[] } {
  const settings: SoundSettings = { ...DEFAULT_SETTINGS }
  const sbagliate: string[] = []
  let sound: string | undefined
  const items = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  items.forEach((item, i) => {
    const low = item.toLowerCase().replace(/\s+/g, ' ')
    if (low === 'normale' || low === 'normali') return
    if (low === 'passa-alto' || low === 'passa alto') {
      settings.filter = 'highpass'
      return
    }
    if (low === 'al contrario' || low === 'al-contrario') {
      settings.reverse = true
      return
    }
    const m = /^([a-zà-ù]+) ([+-]?\d+)$/.exec(low)
    const key = m ? MANOPOLA_DAL_NOME.get(m[1]) : undefined
    if (m && key) {
      const { min, max } = SETTING_LIMITS[key]
      settings[key] = clamp(Number(m[2]), min, max)
    } else if (i === 0 && id !== 'sampler') sound = item
    else sbagliate.push(`"${item}"`)
  })
  return { sound, settings, sbagliate }
}

function familyOf(id: ChannelId, catalog: Catalog): ReadonlySet<string> | null {
  if (id === 'sampler') return null
  return id === 'bass' ? catalog.bass : id === 'chords' ? catalog.chords : id === 'lead' ? catalog.lead : catalog.drums
}

/** Cambia un canale qualsiasi del progetto: batteria, strumento o sampler */
function updateChannel(v: Project, id: ChannelId, change: Partial<Pick<Channel, 'sound' | 'settings' | 'volume'>> | StepRow): Project {
  if (id === 'bass' || id === 'chords' || id === 'lead' || id === 'sampler') return { ...v, [id]: { ...v[id], ...change } }
  return { ...v, drums: { ...v.drums, tracks: v.drums.tracks.map((t) => (t.id === id ? { ...t, ...change } : t)) } }
}

function applyPatternLine(v: Project, { key, value }: Riga, dove: string, catalog: Catalog, avvisa: (s: string) => void): Project {
  if (key === 'kit') return value ? { ...v, kit: value.slice(0, 40) } : v
  if (key === 'giro') {
    const bars = Number.parseInt(value, 10)
    if ((BAR_OPTIONS as readonly number[]).includes(bars)) return setBars(v, bars as Bars)
    avvisa(`${dove}, giro: "${value}" non va (1, 2 o 4 battute)`)
    return v
  }
  if (key === NOTE_TRACCIA.bass || key === NOTE_TRACCIA.lead) {
    const track: NoteTrackId = key === NOTE_TRACCIA.bass ? 'bass' : 'lead'
    const nome = track === 'bass' ? 'basso' : 'melodia'
    const { notes, sbagliate } = parseNotes(value)
    if (sbagliate.length) avvisa(`${dove}, ${nome}: non capisco ${sbagliate.join(', ')}`)
    let w: Project = { ...v, [track]: { ...v[track], notes: [] } }
    for (const n of notes) {
      try {
        w = addNote(w, n, track)
      } catch {
        avvisa(`${dove}, ${nome}: la nota ${n.pitch} al passo ${n.start + 1} non entra (fuori portata o fuori dal giro)`)
      }
    }
    return w
  }
  if (key === 'accordi') {
    const tokens = value.replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean)
    const total = v.bars * 2
    if (tokens.length > total) avvisa(`${dove}, accordi: ${tokens.length} caselle, ne tengo ${total} (2 per battuta)`)
    const slots = Array.from({ length: total }, (_, i) => {
      const t = tokens[i]
      if (!t || /^[-–.]$/.test(t)) return null
      const symbol = fixCase(t)
      if (parseChord(symbol)) return symbol
      avvisa(`${dove}, accordi: "${t}" non è un accordo che conosco: casella vuota`)
      return null
    })
    return { ...v, chords: { ...v.chords, slots } }
  }
  if (key === 'ritmo accordi') {
    if (catalog.rhythms.has(value)) return { ...v, chords: { ...v.chords, rhythm: value } }
    avvisa(`${dove}, ritmo accordi: "${value}" non esiste`)
    return v
  }
  const pad = /^pad (\d+)$/.exec(key)
  if (pad) {
    const i = Number(pad[1]) - 1
    if (!v.sampler.sound || i < 0 || i >= v.sampler.pads.length) {
      avvisa(`${dove}, ${key}: il sampler non ha questo pad`)
      return v
    }
    const row = parseGrid(value)
    if (typeof row === 'string') {
      avvisa(`${dove}, ${key}: ${row}: riga ignorata`)
      return v
    }
    return { ...v, sampler: { ...v.sampler, pads: v.sampler.pads.map((r, k) => (k === i ? row : r)) } }
  }
  if (key.startsWith('suono ')) {
    const id = CANALE_DAL_NOME.get(key.slice(6).trim())
    if (!id || (id === 'sampler' && !v.sampler.sound)) return v
    const { sound, settings, sbagliate } = parseSound(value, id)
    if (sbagliate.length) avvisa(`${dove}, ${key}: non capisco ${sbagliate.join(', ')}`)
    let chosen = getChannel(v, id).sound
    if (sound && familyOf(id, catalog)?.has(sound)) chosen = sound
    else if (sound) avvisa(`${dove}, ${key}: il suono "${sound}" non esiste, resta quello di prima`)
    return updateChannel(v, id, { sound: chosen, settings })
  }
  // una traccia della batteria
  const id = CANALE_DAL_NOME.get(key) as TrackId
  const row = parseGrid(value)
  if (typeof row === 'string') {
    avvisa(`${dove}, ${key}: ${row}: riga ignorata`)
    return v
  }
  return updateChannel(v, id, row)
}

const items = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean)

function parseScale(s: string): ScaleId | null {
  if (s.startsWith('min')) return 'minore'
  if (s.startsWith('mag') || s.startsWith('maj')) return 'maggiore'
  if (s.startsWith('arab') || s.startsWith('hijaz')) return 'araba'
  return null
}

function applyGlobalLine(p: Project, { key, value }: Riga, avvisa: (s: string) => void): Project {
  const numero = Number.parseFloat(value.replace(',', '.'))
  switch (key) {
    case 'bpm':
      if (Number.isFinite(numero)) return setBpm(p, numero)
      break
    case 'swing':
      if (Number.isFinite(numero)) return setSwing(p, numero)
      break
    case 'tonalità':
    case 'tonalita': {
      const [root, scale] = value.trim().split(/\s+/)
      const midi = noteToMidi(`${fixCase(root ?? '')}4`)
      const scaleId = parseScale((scale ?? '').toLowerCase())
      // la nota di casa si scrive come in ROOTS (Bb, non A#); le note non si spostano: Claude le scrive già nella tonalità nuova
      if (midi !== null && scaleId) return { ...p, key: { root: ROOTS[((midi % 12) + 12) % 12], scale: scaleId } }
      break
    }
    case 'canzone': {
      const letters = value.toUpperCase().split(/[\s,]+/).filter(Boolean)
      if (letters.length && letters.every((l) => (PATTERN_IDS as readonly string[]).includes(l))) {
        if (letters.length > SONG_MAX) avvisa(`canzone: ${letters.length} blocchi, ne tengo ${SONG_MAX}`)
        return { ...p, song: letters.slice(0, SONG_MAX) as PatternId[] }
      }
      break
    }
    case 'volumi': {
      let out = p
      for (const item of items(value)) {
        const m = /^(\S+) (\d+)$/.exec(item)
        const id = m ? CANALE_DAL_NOME.get(m[1]) : undefined
        if (!m || !id) {
          avvisa(`volumi: non capisco "${item}"`)
          continue
        }
        const v = clamp(Number(m[2]), 0, 100)
        // al centesimo: un volume a metà strada non cambia solo perché il testo lo arrotonda
        if (percento(getChannel(out, id).volume) !== v) out = updateChannel(out, id, { volume: v / 100 })
      }
      return out
    }
    case 'mix': {
      const mix = { ...p.mix }
      for (const item of items(value)) {
        const [nome, val = ''] = item.split(' ')
        const n = Number(val)
        if (nome === 'riverbero' && (val === 'sala' || val === 'molla')) mix.reverb = val
        else if (nome === 'eco' && (ECHO_TIMES as readonly string[]).includes(val)) mix.echoTime = val as typeof mix.echoTime
        else if (nome === 'ripetizioni' && Number.isFinite(n)) mix.echoRepeats = n
        else if (nome === 'compressore' && Number.isFinite(n)) mix.compress = n
        else if (nome === 'volume' && Number.isFinite(n)) {
          if (percento(mix.volume) !== n) mix.volume = clamp(n, 0, 100) / 100
        } else avvisa(`mix: non capisco "${item}"`)
      }
      return { ...p, mix }
    }
    default:
      // nome e nota per Claude restano quelli dell'utente
      return p
  }
  avvisa(`${key}: "${value}" non va`)
  return p
}

const NON_TROVATO = 'Non trovo un beat di Radici in questo testo. Copia tutta la risposta di Claude (o almeno il blocco con il beat) e riprova.'

/**
 * Legge la risposta di Claude: il testo a griglie, oppure il file JSON del beat.
 * Le chiacchiere intorno e le righe sconosciute si saltano; quelle sbagliate finiscono negli avvisi.
 */
/** Se la risposta ha blocchi di codice, il beat sta lì dentro: le frasi intorno non si leggono */
function beatText(text: string): string {
  // NFC: "tonalità" incollata da iPhone può arrivare con l'accento staccato dalla lettera
  const t = text.normalize('NFC')
  const blocchi = [...t.matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => m[1])
  return (blocchi.length ? blocchi.join('\n') : t).trim()
}

export function parseClaudeText(text: string, base: Project, catalog: Catalog): ClaudeImport {
  const clean = beatText(text)
  if (clean.startsWith('{')) {
    let data: unknown
    try {
      data = JSON.parse(clean)
    } catch {
      throw new ProjectFileError('Il JSON è incompleto o rovinato: copia tutta la risposta di Claude e riprova.')
    }
    // nome e nota restano quelli dell'utente, come per il testo
    return { project: { ...parseProject(data, catalog), name: base.name, note: base.note }, avvisi: [] }
  }

  const globali: Riga[] = []
  const perPattern = new Map<PatternId, Riga[]>()
  let current: PatternId | null = null
  for (const raw of clean.split(/\r?\n/)) {
    // anche con i puntini degli elenchi davanti ("- kick: …")
    const line = raw.trim().replace(/^[-•]\s+/, '')
    // "== Pattern B ==", "**Pattern B** (ritornello)", "Pattern B:"; non "Pattern a quattro battute"
    const header = /^[#=*\s-]*pattern\s+([a-d])\s*(?:[=*#:(\-–—]|$)/i.exec(line)
    if (header) {
      current = header[1].toUpperCase() as PatternId
      perPattern.set(current, perPattern.get(current) ?? [])
      continue
    }
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    const m = /^([^:]{1,40}):(.*)$/.exec(line.replace(/[*`]/g, ''))
    if (!m) continue
    const riga = { key: m[1].trim().toLowerCase().replace(/\s+/g, ' '), value: m[2].trim() }
    if (CHIAVI_GLOBALI.has(riga.key)) globali.push(riga)
    else if (isPatternKey(riga.key)) {
      // le righe prima di un "== Pattern X ==" valgono per il pattern aperto
      const id = current ?? base.pattern
      perPattern.set(id, [...(perPattern.get(id) ?? []), riga])
    }
  }
  const tutte = globali.length + [...perPattern.values()].reduce((n, r) => n + r.length, 0)
  if (!tutte) throw new ProjectFileError(NON_TROVATO)

  const avvisi: string[] = []
  const avvisa = (s: string) => avvisi.push(s)
  const views = new Map<PatternId, Project>()
  for (const [id, righe] of perPattern) {
    // il giro per primo: allungando copia le battute, poi note e accordi scritti da Claude le sostituiscono
    const ordinate = [...righe.filter((r) => r.key === 'giro'), ...righe.filter((r) => r.key !== 'giro')]
    views.set(
      id,
      ordinate.reduce((v, r) => applyPatternLine(v, r, `Pattern ${id}`, catalog, avvisa), patternView(base, id)),
    )
  }

  let open = views.get(base.pattern) ?? base
  for (const r of globali) open = applyGlobalLine(open, r, avvisa)
  const patterns = { ...base.patterns }
  for (const [id, v] of views) if (id !== base.pattern) patterns[id] = extractPattern(v)
  const raw = { ...open, schemaVersion: SCHEMA_VERSION, name: base.name, note: base.note, pattern: base.pattern, patterns }
  return { project: parseProject(JSON.parse(JSON.stringify(raw)), catalog), avvisi }
}
