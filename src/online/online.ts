// Radici online: l'app si collega al centralino su Cloudflare, ci manda i beat salvati e riceve le proposte di Claude.
// Niente blocca il salvataggio nell'app: se la rete manca, quello che resta da mandare parte alla prossima apertura.
import { create } from 'zustand'
import type { Project } from '../core/project'
import { parseProject } from '../core/projectFile'
import { CATALOG } from '../data/sounds'
import { getBeat, listBeats, type SavedBeat } from '../storage/db'

/** L'indirizzo del centralino (il Worker su Cloudflare) */
export const CENTRALINO = 'https://radici.eneapalumbo2.workers.dev'
export const INDIRIZZO_MCP = `${CENTRALINO}/mcp`

const CHIAVE = 'radici-online'
const DA_TOGLIERE = 'radici-online-togli'

export interface PropostaOnline {
  beatId: string
  nome: string
  progetto: Project
  spiegazione: string
  /** quando era salvato il beat che Claude ha letto */
  baseAggiornato: number
  creata: number
}

interface Collegamento {
  token: string
  utente: string
}

function collegamento(): Collegamento | null {
  try {
    const c: unknown = JSON.parse(localStorage.getItem(CHIAVE) ?? 'null')
    if (c && typeof c === 'object' && 'token' in c && 'utente' in c && typeof c.token === 'string' && typeof c.utente === 'string') {
      return { token: c.token, utente: c.utente }
    }
  } catch {
    // dato rovinato: come non collegata
  }
  return null
}

export const useOnline = create<{ utente: string | null; proposte: PropostaOnline[] }>(() => ({
  utente: typeof localStorage === 'undefined' ? null : (collegamento()?.utente ?? null),
  proposte: [],
}))

export class ErroreOnline extends Error {}

function dimentica() {
  localStorage.removeItem(CHIAVE)
  useOnline.setState({ utente: null, proposte: [] })
}

async function chiama<T>(metodo: string, strada: string, corpo?: unknown): Promise<T> {
  const token = collegamento()?.token
  let r: Response
  try {
    r = await fetch(CENTRALINO + strada, {
      method: metodo,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new ErroreOnline('Il centralino non risponde: controlla la connessione.')
  }
  const dati: unknown = await r.json().catch(() => null)
  if (r.status === 401 && token) dimentica()
  if (!r.ok) {
    const errore = dati && typeof dati === 'object' && 'errore' in dati && typeof dati.errore === 'string' ? dati.errore : 'Il centralino non risponde.'
    throw new ErroreOnline(errore)
  }
  return dati as T
}

// ——— collegare ———

export const chiediCodice = () => chiama<{ codice: string; segreto: string }>('POST', '/api/collega')
/** La pagina di accesso: l'indirizzo lo fa l'app, non lo prende dal centralino */
export const paginaCollega = (codice: string) => `${CENTRALINO}/collega?codice=${encodeURIComponent(codice)}`

/** true quando il codice è stato approvato su GitHub: da lì l'app è collegata */
export async function controllaCodice(codice: string, segreto: string): Promise<boolean> {
  const r = await chiama<{ pronto: boolean; token?: string; utente?: string }>('POST', '/api/collega/attesa', { codice, segreto })
  if (!r.pronto || !r.token || !r.utente) return false
  localStorage.setItem(CHIAVE, JSON.stringify({ token: r.token, utente: r.utente }))
  useOnline.setState({ utente: r.utente })
  void sincronizza()
  return true
}

export async function scollega() {
  // anche se il centralino non risponde, questo telefono dimentica il collegamento
  await chiama('DELETE', '/api/sessione').catch((error) => console.warn('Scollega:', error))
  dimentica()
}

// ——— beat ———

const daTogliere = (): string[] => {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(DA_TOGLIERE) ?? '[]')
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
const segnaDaTogliere = (id: string, si: boolean) =>
  localStorage.setItem(DA_TOGLIERE, JSON.stringify([...daTogliere().filter((x) => x !== id), ...(si ? [id] : [])]))

const percorsoBeat = (id: string) => `/api/beat/${encodeURIComponent(id)}`
const manda = (beat: SavedBeat) => chiama('PUT', percorsoBeat(beat.id), { progetto: beat.project, aggiornato: beat.updatedAt })

/** Dopo Salva, Rinomina, Duplica: parte e non si aspetta */
export function mandaBeat(beat: SavedBeat) {
  if (collegamento()) manda(beat).catch((error) => console.warn('Beat non mandato online (riprovo alla prossima apertura):', error))
}

/** Dopo Elimina: se la rete manca, si riprova alla prossima apertura */
export function togliBeat(id: string) {
  if (!collegamento()) return
  segnaDaTogliere(id, true)
  chiama('DELETE', percorsoBeat(id)).then(
    () => segnaDaTogliere(id, false),
    (error) => console.warn('Beat non tolto online (riprovo):', error),
  )
}

/** Manda i beat più nuovi di quelli online, toglie quelli eliminati e legge le proposte */
export async function sincronizza() {
  if (!collegamento()) return
  try {
    for (const id of daTogliere()) {
      await chiama('DELETE', percorsoBeat(id))
      segnaDaTogliere(id, false)
    }
    const online = new Map((await chiama<{ id: string; aggiornato: number }[]>('GET', '/api/beat')).map((b) => [b.id, b.aggiornato]))
    for (const beat of await listBeats()) {
      // eliminato mentre sincronizzavo: non deve tornare online
      if ((online.get(beat.id) ?? 0) < beat.updatedAt && (await getBeat(beat.id))) await manda(beat)
    }
    await aggiornaProposte()
  } catch (error) {
    console.warn('Radici online:', error)
  }
}

// ——— proposte di Claude ———

function leggiProposta(p: unknown): PropostaOnline[] {
  if (!p || typeof p !== 'object') return []
  const { beatId, nome, progetto, spiegazione, baseAggiornato, creata } = p as Record<string, unknown>
  if (typeof beatId !== 'string' || typeof nome !== 'string' || typeof spiegazione !== 'string') return []
  if (typeof baseAggiornato !== 'number' || typeof creata !== 'number') return []
  try {
    // quello che arriva da fuori passa dagli stessi controlli di un file aperto
    return [{ beatId, nome, progetto: parseProject(progetto, CATALOG), spiegazione, baseAggiornato, creata }]
  } catch {
    return []
  }
}

export async function aggiornaProposte() {
  const arrivate = await chiama<unknown>('GET', '/api/proposte')
  useOnline.setState({ proposte: Array.isArray(arrivate) ? arrivate.flatMap(leggiProposta) : [] })
}

export async function scartaProposta(beatId: string) {
  await chiama('DELETE', `/api/proposte/${encodeURIComponent(beatId)}`)
  useOnline.setState((s) => ({ proposte: s.proposte.filter((p) => p.beatId !== beatId) }))
}

/** All'avvio e ogni volta che l'app torna in primo piano */
export function avviaOnline() {
  void sincronizza()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sincronizza()
  })
}
