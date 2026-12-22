// Gli strumenti che Claude usa dalla chat: leggono i beat online e scrivono solo proposte, mai il beat.
import { parseClaudeText, projectToClaudeText } from '../../src/core/claudeText'
import { describeChanges } from '../../src/core/differenze'
import type { Project } from '../../src/core/project'
import { ProjectFileError } from '../../src/core/projectFile'
import { CATALOG, NOMI as nomi } from '../../src/data/sounds'
import { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

export interface VoceBeat {
  id: string
  nome: string
  aggiornato: number
  proposta: boolean
}

export interface BeatOnline {
  id: string
  nome: string
  progetto: Project
  aggiornato: number
}

export interface Proposta {
  beatId: string
  progetto: Project
  spiegazione: string
  /** quando era stato salvato il beat che Claude ha letto: se l'app ne ha uno più nuovo, lo avvisa */
  baseAggiornato: number
  creata: number
}

/** Quello che gli strumenti chiedono al magazzino (D1 online, in memoria nei test) */
export interface MagazzinoBeat {
  elenco(): Promise<VoceBeat[]>
  beat(id: string): Promise<BeatOnline | null>
  proposta(beatId: string): Promise<Proposta | null>
  salvaProposta(p: Proposta): Promise<void>
}

/** Un errore da spiegare a Claude, non un guasto */
export class ErroreStrumento extends Error {}

const SPIEGAZIONE_MAX = 2000
const data = (ms: number) =>
  new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })

/** Il beat per nome (anche solo una parte, maiuscole indifferenti) o per id */
async function trova(m: MagazzinoBeat, chiave: string): Promise<BeatOnline> {
  const tutti = await m.elenco()
  const cerca = chiave.trim().toLowerCase()
  const esatti = tutti.filter((b) => b.id === chiave.trim() || b.nome.toLowerCase() === cerca)
  const simili = esatti.length ? esatti : tutti.filter((b) => b.nome.toLowerCase().includes(cerca))
  if (!cerca || simili.length === 0) {
    throw new ErroreStrumento(`Non trovo il beat "${chiave}". I beat online sono: ${tutti.map((b) => b.nome).join(', ') || 'nessuno'}.`)
  }
  if (simili.length > 1) {
    throw new ErroreStrumento(`Più beat corrispondono a "${chiave}": ${simili.map((b) => `${b.nome} (id ${b.id})`).join(', ')}. Usa l'id.`)
  }
  const beat = await m.beat(simili[0].id)
  if (!beat) throw new ErroreStrumento(`Il beat "${chiave}" non si legge più: forse è stato appena eliminato.`)
  return beat
}

export async function elencaBeat(m: MagazzinoBeat): Promise<string> {
  const tutti = await m.elenco()
  if (!tutti.length) {
    return 'Non ci sono beat online. In Radici: menu File, "Radici online…", Collega; poi ogni beat salvato arriva qui.'
  }
  return [
    `Beat di Radici online (${tutti.length}), dal più recente:`,
    ...tutti.map((b) => `- ${b.nome} (id ${b.id}), salvato il ${data(b.aggiornato)}${b.proposta ? ', con una tua proposta in attesa' : ''}`),
  ].join('\n')
}

export async function leggiBeat(m: MagazzinoBeat, chiave: string): Promise<string> {
  const beat = await trova(m, chiave)
  const attesa = await m.proposta(beat.id)
  const righe = [
    `# Beat "${beat.nome}" (id ${beat.id}), salvato il ${data(beat.aggiornato)}.`,
    '# Per cambiarlo usa lo strumento modifica_beat con le sole righe da cambiare (senza blocco di codice):',
    '# diventa una proposta che l’utente ascolta in Radici e decide se usare. Il beat qui sotto non cambia.',
  ]
  if (attesa) {
    righe.push(
      '# C’è già una tua proposta in attesa: modifica_beat continua da quella. Rispetto al beat cambia:',
      ...describeChanges(beat.progetto, attesa.progetto, nomi).map((r) => `#   ${r}`),
    )
  }
  return [...righe, '', projectToClaudeText(beat.progetto, CATALOG)].join('\n')
}

export async function modificaBeat(m: MagazzinoBeat, chiave: string, testo: string, spiegazione: string, ora = Date.now()): Promise<string> {
  const beat = await trova(m, chiave)
  const attesa = await m.proposta(beat.id)
  let letto
  try {
    letto = parseClaudeText(testo, attesa?.progetto ?? beat.progetto, CATALOG)
  } catch (error) {
    if (error instanceof ProjectFileError) throw new ErroreStrumento(`${error.message} Usa righe come "bpm: 95" o "kick: X . . . | …".`)
    throw error
  }
  // nome e nota restano quelli dell'utente, come in "Importa da Claude"
  const progetto = { ...letto.project, name: beat.progetto.name, note: beat.progetto.note }
  const cambia = describeChanges(beat.progetto, progetto, nomi)
  const saltate = letto.avvisi.length ? ['', 'Righe saltate:', ...letto.avvisi.map((a) => `- ${a}`)] : []
  if (!cambia.length) {
    return ['Nessuna differenza dal beat salvato: non ho salvato nessuna proposta.', ...saltate].join('\n')
  }
  const testoSpiegazione = [attesa?.spiegazione, spiegazione.trim()].filter(Boolean).join('\n').slice(-SPIEGAZIONE_MAX)
  await m.salvaProposta({ beatId: beat.id, progetto, spiegazione: testoSpiegazione, baseAggiornato: beat.aggiornato, creata: ora })
  return [
    `Proposta salvata per "${beat.nome}". L’utente la trova in Radici: la ascolta e decide se usarla.`,
    'Cosa cambia rispetto al beat salvato:',
    ...cambia.map((r) => `- ${r}`),
    ...saltate,
  ].join('\n')
}

const ISTRUZIONI = `Radici è l'app con cui l'utente crea beat (reggae e dancehall anche salentino, reggaeton, rap e trap italiano, sapori mediterranei, latini e arabi).
L'utente è un principiante assoluto: parlagli in italiano semplice e spiega ogni termine musicale in una riga.
Non puoi ascoltare i beat: lavori sulle note scritte. Le tue modifiche diventano proposte che l'utente ascolta in Radici ("Senti prima") e decide se usare.
Prima elenca_beat, poi leggi_beat (il testo ha la legenda nelle righe #), poi modifica_beat con le sole righe da cambiare.`

/** Il server MCP con i tre strumenti (uno nuovo per ogni richiesta) */
export function nuovoServer(m: MagazzinoBeat): McpServer {
  const s = new McpServer({ name: 'radici', version: '1.0.0' }, { instructions: ISTRUZIONI })
  const esegui = async (fn: () => Promise<string>) => {
    try {
      return { content: [{ type: 'text' as const, text: await fn() }] }
    } catch (error) {
      if (error instanceof ErroreStrumento) return { content: [{ type: 'text' as const, text: error.message }], isError: true }
      throw error
    }
  }
  const beat = z.string().min(1).max(100).describe('Nome del beat (anche solo una parte) o il suo id')

  s.registerTool(
    'elenca_beat',
    {
      title: 'Elenca i beat',
      description: 'I beat di Radici salvati online: nome, id, data e se c’è già una tua proposta in attesa.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => esegui(() => elencaBeat(m)),
  )
  s.registerTool(
    'leggi_beat',
    {
      title: 'Leggi un beat',
      description:
        'Un beat nel testo a griglie di Radici (velocità, tonalità, canzone, pattern A-D con batteria, basso, accordi, melodia, sampler e manopole), con la legenda nelle righe #. Leggilo sempre prima di modificarlo.',
      inputSchema: z.object({ beat }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ beat: chiave }) => esegui(() => leggiBeat(m, chiave)),
  )
  s.registerTool(
    'modifica_beat',
    {
      title: 'Proponi una modifica',
      description:
        'Prepara una proposta di modifica del beat. "testo" usa lo stesso formato di leggi_beat, anche solo le righe da cambiare (per un pattern metti prima la riga "== Pattern B =="; una riga assente lascia quella parte com’è). Il beat non cambia: l’utente ascolta la proposta in Radici e decide. Più chiamate sullo stesso beat si sommano alla proposta in attesa. Rispondo con cosa cambia e le righe che non ho capito: controllale.',
      inputSchema: z.object({
        beat,
        testo: z.string().min(1).max(200_000).describe('Righe nel formato di leggi_beat, senza blocco di codice'),
        spiegazione: z.string().max(2000).describe('Due o tre frasi semplici in italiano per l’utente: cosa hai cambiato e perché'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ beat: chiave, testo, spiegazione }) => esegui(() => modificaBeat(m, chiave, testo, spiegazione)),
  )
  return s
}
