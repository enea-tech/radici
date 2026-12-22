// L'API che usa l'app Radici: collegamento con il codice, beat salvati e proposte di Claude.
import { parseProject, ProjectFileError } from '../../src/core/projectFile'
import { CATALOG } from '../../src/data/sounds'
import { attendiAbbinamento, creaAbbinamento, ErroreHttp, impronta, utenteDelToken } from './collega'
import type { Magazzino } from './magazzino'

export const CORPO_MAX = 1024 * 1024
const ORIGINI = /^(https:\/\/enea-tech\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/
const ID = /^[\w-]{1,100}$/

function cors(origine: string | null): Record<string, string> {
  if (!origine || !ORIGINI.test(origine)) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origine,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

async function corpo(req: Request): Promise<Record<string, unknown>> {
  const grande = new ErroreHttp('Beat troppo grande (massimo 1 MB).', 413)
  if (Number(req.headers.get('content-length')) > CORPO_MAX) throw grande
  const testo = await req.text()
  if (new TextEncoder().encode(testo).length > CORPO_MAX) throw grande
  try {
    const dati: unknown = JSON.parse(testo)
    if (dati && typeof dati === 'object' && !Array.isArray(dati)) return dati as Record<string, unknown>
  } catch {
    // sotto
  }
  throw new ErroreHttp('Dati non validi.', 400)
}

const testoCampo = (v: unknown) => (typeof v === 'string' ? v : '')

async function rispondi(req: Request, m: Magazzino, url: URL, ora: number): Promise<unknown> {
  const strada = url.pathname.replace(/\/+$/, '')
  const metodo = req.method

  if (strada === '/api/collega' && metodo === 'POST') {
    const { codice, segreto } = await creaAbbinamento(m, ora)
    return { codice, segreto, indirizzo: `${url.origin}/collega?codice=${codice}` }
  }
  if (strada === '/api/collega/attesa' && metodo === 'POST') {
    const dati = await corpo(req)
    return attendiAbbinamento(m, testoCampo(dati.codice), testoCampo(dati.segreto), ora)
  }

  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1] ?? null
  if (!(await utenteDelToken(m, token))) throw new ErroreHttp('Collegamento scaduto: collega di nuovo Radici.', 401)

  if (strada === '/api/sessione' && metodo === 'DELETE') {
    await m.togliSessione(await impronta(token!))
    return { ok: true }
  }
  if (strada === '/api/beat' && metodo === 'GET') {
    return (await m.elenco()).map((b) => ({ id: b.id, aggiornato: b.aggiornato }))
  }
  if (strada === '/api/proposte' && metodo === 'GET') return m.proposte()

  const [, gruppo, id] = strada.match(/^\/api\/(beat|proposte)\/([^/]+)$/) ?? []
  if (!gruppo || !ID.test(id)) throw new ErroreHttp('Indirizzo sconosciuto.', 404)

  if (gruppo === 'beat' && metodo === 'PUT') {
    const dati = await corpo(req)
    const aggiornato = dati.aggiornato
    if (typeof aggiornato !== 'number' || !Number.isFinite(aggiornato) || aggiornato <= 0) throw new ErroreHttp('Data del beat non valida.', 400)
    let progetto
    try {
      progetto = parseProject(dati.progetto, CATALOG)
    } catch (error) {
      if (error instanceof ProjectFileError) throw new ErroreHttp(error.message, 400)
      throw error
    }
    await m.salvaBeat({ id, nome: progetto.name, progetto, aggiornato })
    return { ok: true }
  }
  if (gruppo === 'beat' && metodo === 'DELETE') {
    await m.togliBeat(id)
    return { ok: true }
  }
  if (gruppo === 'proposte' && metodo === 'DELETE') {
    await m.togliProposta(id)
    return { ok: true }
  }
  throw new ErroreHttp('Indirizzo sconosciuto.', 404)
}

export async function gestisciApi(req: Request, m: Magazzino, ora = Date.now()): Promise<Response> {
  const intestazioni = cors(req.headers.get('Origin'))
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: intestazioni })
  const url = new URL(req.url)
  try {
    const dati = await rispondi(req, m, url, ora)
    return Response.json(dati, { headers: { ...intestazioni, 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof ErroreHttp) {
      return Response.json({ errore: error.message }, { status: error.status, headers: intestazioni })
    }
    throw error
  }
}
