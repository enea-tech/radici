// Cosa cambia tra due versioni dello stesso beat, in italiano: lo mostra "Importa da Claude" prima di usare la versione nuova.
import { CHANNEL_IDS, NOMI_MANOPOLE } from './claudeText'
import { chordItalian, keyName, type Key } from './music'
import { getChannel, PATTERN_IDS, type ChannelId, type Note, type NumericSetting, type PatternId, type Project, type StepRow } from './project'
import { extractPattern, patternView } from './song'

/** I nomi da mostrare: arrivano dai dati dell'app (src/data), che la logica pura non conosce */
export interface Nomi {
  canale: (id: ChannelId) => string
  suono: (id: string) => string
}

const pct = (v: number) => Math.round(v * 100)
// un pattern mai usato non esiste davvero: prende i suoni di A, e non va contato come cambiato
const esiste = (p: Project, id: PatternId) => id === p.pattern || p.patterns[id] !== undefined || p.song.includes(id)
const colpi = (r: StepRow) => r.steps.filter(Boolean).length
const uguali = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const accordi = (slots: (string | null)[], key: Key) => slots.map((s) => (s ? chordItalian(s, key) : '–')).join(' ')

function righe(prima: Note[], dopo: Note[]): string {
  return prima.length === dopo.length ? 'note cambiate' : `${prima.length} → ${dopo.length} note`
}

function ritmo(prima: StepRow, dopo: StepRow): string {
  return colpi(prima) === colpi(dopo) ? 'ritmo cambiato' : `${colpi(prima)} → ${colpi(dopo)} colpi`
}

/** Le differenze di suono e manopole di un canale, in una riga sola */
function suono(id: ChannelId, a: Project, b: Project, nomi: Nomi): string[] {
  const x = getChannel(a, id)
  const y = getChannel(b, id)
  const out: string[] = []
  if (x.sound !== y.sound) out.push(id === 'sampler' ? 'suono cambiato' : `suono ${nomi.suono(x.sound)} → ${nomi.suono(y.sound)}`)
  for (const k of Object.keys(NOMI_MANOPOLE) as NumericSetting[]) {
    if (x.settings[k] !== y.settings[k]) out.push(`${maiuscola(NOMI_MANOPOLE[k])} ${x.settings[k]} → ${y.settings[k]}`)
  }
  if (x.settings.filter !== y.settings.filter) out.push(y.settings.filter === 'highpass' ? 'filtro passa-alto' : 'filtro passa-basso')
  if (x.settings.reverse !== y.settings.reverse) out.push(y.settings.reverse ? 'al contrario' : 'non più al contrario')
  return out
}

/** Le righe "prima → dopo"; nessuna riga se i due beat suonano uguali. Nome e nota per Claude non contano */
export function describeChanges(a: Project, b: Project, nomi: Nomi): string[] {
  const out: string[] = []
  const cambia = (label: string, x: string | number, y: string | number, unita = '') => {
    if (x !== y) out.push(`${label}: ${x} → ${y}${unita}`)
  }
  cambia('Velocità', a.bpm, b.bpm, ' BPM')
  cambia('Swing', a.swing, b.swing, '%')
  cambia('Tonalità', keyName(a.key), keyName(b.key))
  cambia('Canzone', a.song.join(' '), b.song.join(' '))
  for (const id of CHANNEL_IDS) cambia(`Volume di ${nomi.canale(id)}`, pct(getChannel(a, id).volume), pct(getChannel(b, id).volume))
  cambia('Riverbero comune', a.mix.reverb, b.mix.reverb)
  cambia('Tempo dell’eco', a.mix.echoTime, b.mix.echoTime)
  cambia('Ripetizioni dell’eco', a.mix.echoRepeats, b.mix.echoRepeats)
  cambia('Compressore', a.mix.compress, b.mix.compress)
  cambia('Volume generale', pct(a.mix.volume), pct(b.mix.volume))

  for (const id of PATTERN_IDS) {
    if (!esiste(a, id) && !esiste(b, id)) continue
    const va = patternView(a, id)
    const vb = patternView(b, id)
    if (uguali(extractPattern(va), extractPattern(vb))) continue
    const p = (s: string) => out.push(`Pattern ${id}, ${s}`)
    if (va.kit !== vb.kit) p(`kit: ${va.kit} → ${vb.kit}`)
    if (va.bars !== vb.bars) p(`giro: ${va.bars} → ${vb.bars} battute`)
    va.drums.tracks.forEach((t, i) => {
      const u = vb.drums.tracks[i]
      if (!uguali([t.steps, t.rolls], [u.steps, u.rolls])) p(`${nomi.canale(t.id)}: ${ritmo(t, u)}`)
    })
    if (!uguali(va.bass.notes, vb.bass.notes)) p(`${nomi.canale('bass')}: ${righe(va.bass.notes, vb.bass.notes)}`)
    if (!uguali(va.chords.slots, vb.chords.slots)) p(`${nomi.canale('chords')}: ${accordi(va.chords.slots, a.key)} → ${accordi(vb.chords.slots, b.key)}`)
    if (va.chords.rhythm !== vb.chords.rhythm) p(`ritmo degli accordi: ${va.chords.rhythm} → ${vb.chords.rhythm}`)
    if (!uguali(va.lead.notes, vb.lead.notes)) p(`${nomi.canale('lead')}: ${righe(va.lead.notes, vb.lead.notes)}`)
    const pads = Math.max(va.sampler.pads.length, vb.sampler.pads.length)
    for (let i = 0; i < pads; i++) {
      const x = va.sampler.pads[i]
      const y = vb.sampler.pads[i]
      if (x && y && !uguali(x, y)) p(`Pad ${i + 1}: ${ritmo(x, y)}`)
    }
    for (const c of CHANNEL_IDS) {
      const diff = suono(c, va, vb, nomi)
      if (diff.length) p(`${nomi.canale(c)}: ${diff.join(', ')}`)
    }
  }
  return out
}
