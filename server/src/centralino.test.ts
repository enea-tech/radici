import { describe, expect, it } from 'vitest'
import { projectToClaudeText } from '../../src/core/claudeText'
import { createProject, setBpm, setName, toggleStep, type Project } from '../../src/core/project'
import { CATALOG } from '../../src/data/sounds'
import { gestisciApi } from './api'
import { attendiAbbinamento, concludiAccessoApp, creaAbbinamento, DURATA_CODICE, ErroreHttp, iniziaAccessoApp, soloClaude, type Abbinamento } from './collega'
import type { Magazzino } from './magazzino'
import { elencaBeat, ErroreStrumento, leggiBeat, modificaBeat, nuovoServer, type BeatOnline, type Proposta } from './strumenti'

/** Il magazzino in memoria, con le stesse regole di quello su D1 */
function memoria(): Magazzino & { beats: Map<string, BeatOnline>; prop: Map<string, Proposta>; abb: Map<string, Abbinamento> } {
  const beats = new Map<string, BeatOnline>()
  const prop = new Map<string, Proposta>()
  const abb = new Map<string, Abbinamento>()
  const sessioni = new Map<string, string>()
  return {
    beats,
    prop,
    abb,
    async elenco() {
      return [...beats.values()].sort((a, b) => b.aggiornato - a.aggiornato).map((b) => ({ id: b.id, nome: b.nome, aggiornato: b.aggiornato, proposta: prop.has(b.id) }))
    },
    async beat(id) {
      return structuredClone(beats.get(id) ?? null)
    },
    async proposta(id) {
      return structuredClone(prop.get(id) ?? null)
    },
    async salvaProposta(p) {
      prop.set(p.beatId, structuredClone(p))
    },
    async salvaBeat(b) {
      if ((beats.get(b.id)?.aggiornato ?? 0) <= b.aggiornato) beats.set(b.id, structuredClone(b))
    },
    async togliBeat(id) {
      beats.delete(id)
      prop.delete(id)
    },
    async proposte() {
      return [...prop.values()].filter((p) => beats.has(p.beatId)).map((p) => ({ ...p, nome: beats.get(p.beatId)!.nome }))
    },
    async togliProposta(id) {
      prop.delete(id)
    },
    async creaAbbinamento(a) {
      abb.set(a.codice, { ...a })
    },
    async abbinamento(codice) {
      return abb.get(codice) ?? null
    },
    async abbinamentoPerStato(stato) {
      return [...abb.values()].find((a) => a.stato === stato) ?? null
    },
    async aggiornaAbbinamento(codice, campi) {
      Object.assign(abb.get(codice)!, campi)
    },
    async togliAbbinamento(codice) {
      abb.delete(codice)
    },
    async pulisciAbbinamenti(ora) {
      for (const [c, a] of abb) if (a.scade < ora) abb.delete(c)
      return abb.size
    },
    async creaSessione(hash, utente) {
      sessioni.set(hash, utente)
    },
    async sessione(hash) {
      return sessioni.get(hash) ?? null
    },
    async togliSessione(hash) {
      sessioni.delete(hash)
    },
  }
}

const ENEA = { id: 129226350, login: 'enea-tech' }
const ID_AMMESSO = '129226350'

function conBeat(nome = 'Sole di Lecce', progetto: Project = toggleStep(setName(createProject(), nome), 'kick', 0)) {
  const m = memoria()
  m.beats.set('b1', { id: 'b1', nome, progetto, aggiornato: 1000 })
  return m
}

describe('strumenti di Claude', () => {
  it('elenca: vuoto spiega come collegare; poi nome, id e proposta in attesa', async () => {
    expect(await elencaBeat(memoria())).toMatch(/Radici online/)
    const m = conBeat()
    expect(await elencaBeat(m)).toMatch(/- Sole di Lecce \(id b1\), salvato il /)
    await modificaBeat(m, 'sole', 'bpm: 95', 'Più veloce.')
    expect(await elencaBeat(m)).toMatch(/con una tua proposta in attesa/)
  })

  it('leggi: il testo a griglie della Fase 7, cercando anche per pezzo di nome', async () => {
    const m = conBeat()
    const testo = await leggiBeat(m, 'LECCE')
    expect(testo).toContain(projectToClaudeText(m.beats.get('b1')!.progetto, CATALOG))
    expect(testo).toMatch(/modifica_beat/)
  })

  it('modifica: crea la proposta senza toccare il beat; due chiamate si sommano; nome e nota restano', async () => {
    const m = conBeat()
    const prima = structuredClone(m.beats.get('b1')!)
    const r1 = await modificaBeat(m, 'b1', 'bpm: 95\nnome: Altro', 'Più veloce.', 2000)
    expect(r1).toMatch(/Velocità: 90 → 95 BPM/)
    expect(m.beats.get('b1')).toEqual(prima)
    const r2 = await modificaBeat(m, 'b1', '== Pattern A ==\nkick: X . . . X . . . X . . . X . . .', 'Cassa dritta.', 3000)
    expect(r2).toMatch(/Velocità: 90 → 95 BPM/)
    expect(r2).toMatch(/Kick: 1 → 4 colpi/)
    const p = m.prop.get('b1')!
    expect(p.progetto.bpm).toBe(95)
    expect(p.progetto.name).toBe('Sole di Lecce')
    expect(p.spiegazione).toBe('Più veloce.\nCassa dritta.')
    expect(p.baseAggiornato).toBe(1000)
    expect(await leggiBeat(m, 'b1')).toMatch(/proposta in attesa/)
  })

  it('righe che non capisce: avviso; nessuna differenza: nessuna proposta', async () => {
    const m = conBeat()
    const r = await modificaBeat(m, 'b1', 'bpm: 90\ngiro: 3', '')
    expect(r).toMatch(/Nessuna differenza/)
    expect(r).toMatch(/Righe saltate/)
    expect(m.prop.size).toBe(0)
  })

  it('beat sconosciuto o ambiguo: errore chiaro per Claude', async () => {
    const m = conBeat()
    m.beats.set('b2', { id: 'b2', nome: 'Sole di Gallipoli', progetto: createProject(), aggiornato: 900 })
    await expect(leggiBeat(m, 'luna')).rejects.toThrow(ErroreStrumento)
    await expect(leggiBeat(m, 'luna')).rejects.toThrow(/Sole di Lecce, Sole di Gallipoli/)
    await expect(leggiBeat(m, 'sole')).rejects.toThrow(/Usa l'id/)
    expect(await leggiBeat(m, 'sole di lecce')).toMatch(/id b1/)
  })
})

describe('collegare l’app con il codice', () => {
  it('codice approvato da enea-tech: il token arriva una volta sola', async () => {
    const m = memoria()
    const { codice, segreto } = await creaAbbinamento(m, 0)
    expect(codice).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(await attendiAbbinamento(m, codice, segreto, 1)).toEqual({ pronto: false })
    const { stato } = await iniziaAccessoApp(m, codice.toLowerCase(), 2)
    await concludiAccessoApp(m, stato, ENEA, ID_AMMESSO, 3)
    const r = await attendiAbbinamento(m, codice, segreto, 4)
    expect(r).toMatchObject({ pronto: true, utente: 'enea-tech' })
    await expect(attendiAbbinamento(m, codice, segreto, 5)).rejects.toThrow(/scaduto/)
  })

  it('segreto sbagliato, codice scaduto, account diverso, codice già usato: no', async () => {
    const m = memoria()
    const { codice, segreto } = await creaAbbinamento(m, 0)
    await expect(attendiAbbinamento(m, codice, 'altro', 1)).rejects.toMatchObject({ status: 403 })
    await expect(attendiAbbinamento(m, codice, segreto, DURATA_CODICE + 1)).rejects.toMatchObject({ status: 410 })

    const { stato } = await iniziaAccessoApp(m, codice, 1)
    // stesso nome, account diverso: conta il numero
    await expect(concludiAccessoApp(m, stato, { id: 1, login: 'enea-tech' }, ID_AMMESSO, 2)).rejects.toThrow(/privato/)
    expect(m.abb.size).toBe(0)

    const b = await creaAbbinamento(m, 10)
    const s = await iniziaAccessoApp(m, b.codice, 11)
    await concludiAccessoApp(m, s.stato, ENEA, ID_AMMESSO, 12)
    await expect(iniziaAccessoApp(m, b.codice, 13)).rejects.toThrow(/già stato usato/)
    await expect(concludiAccessoApp(m, s.stato, ENEA, ID_AMMESSO, 13)).rejects.toThrow(ErroreHttp)
  })
})

describe('API dell’app', () => {
  const chiedi = (m: Magazzino, metodo: string, strada: string, corpo?: unknown, token?: string, origine = 'https://enea-tech.github.io') =>
    gestisciApi(
      new Request(`https://radici.test${strada}`, {
        method: metodo,
        headers: { Origin: origine, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
      }),
      m,
      100,
    )

  async function collegata() {
    const m = memoria()
    const { codice, segreto } = await creaAbbinamento(m, 0)
    const { stato } = await iniziaAccessoApp(m, codice, 1)
    await concludiAccessoApp(m, stato, ENEA, ID_AMMESSO, 2)
    const r = (await attendiAbbinamento(m, codice, segreto, 3)) as { token: string }
    return { m, token: r.token }
  }

  it('CORS solo per Radici online e localhost', async () => {
    const m = memoria()
    const ok = await chiedi(m, 'OPTIONS', '/api/beat')
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://enea-tech.github.io')
    expect((await chiedi(m, 'OPTIONS', '/api/beat', undefined, undefined, 'http://localhost:5173')).headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173')
    expect((await chiedi(m, 'OPTIONS', '/api/beat', undefined, undefined, 'https://cattivo.example')).headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('senza token 401; il collegamento dà l’indirizzo della pagina', async () => {
    const m = memoria()
    expect((await chiedi(m, 'GET', '/api/beat')).status).toBe(401)
    expect((await chiedi(m, 'GET', '/api/beat', undefined, 'falso')).status).toBe(401)
    const r = (await (await chiedi(m, 'POST', '/api/collega')).json()) as { codice: string; indirizzo: string }
    expect(r.indirizzo).toBe(`https://radici.test/collega?codice=${r.codice}`)
  })

  it('PUT passa da parseProject; un salvataggio vecchio non copre il nuovo; DELETE toglie anche la proposta', async () => {
    const { m, token } = await collegata()
    const progetto = setBpm(setName(createProject(), 'Notte'), 100)
    expect((await chiedi(m, 'PUT', '/api/beat/abc-1', { progetto, aggiornato: 50 }, token)).status).toBe(200)
    expect(m.beats.get('abc-1')).toMatchObject({ nome: 'Notte', aggiornato: 50 })
    await chiedi(m, 'PUT', '/api/beat/abc-1', { progetto: setBpm(progetto, 120), aggiornato: 40 }, token)
    expect(m.beats.get('abc-1')!.progetto.bpm).toBe(100)

    expect((await chiedi(m, 'PUT', '/api/beat/abc-2', { progetto: { a: 1 }, aggiornato: 1 }, token)).status).toBe(400)
    expect((await chiedi(m, 'PUT', '/api/beat/abc-2', { progetto, aggiornato: 'ieri' }, token)).status).toBe(400)
    expect((await chiedi(m, 'PUT', '/api/beat/abc-2', 'non json', token)).status).toBe(400)
    expect((await chiedi(m, 'PUT', '/api/beat/abc-2', 'x'.repeat(1024 * 1024 + 1), token)).status).toBe(413)
    expect((await chiedi(m, 'PUT', '/api/beat/a%20b', { progetto, aggiornato: 1 }, token)).status).toBe(404)

    expect(await (await chiedi(m, 'GET', '/api/beat', undefined, token)).json()).toEqual([{ id: 'abc-1', aggiornato: 50 }])
    await modificaBeat(m, 'Notte', 'bpm: 110', 'Un po’ più veloce.')
    const proposte = (await (await chiedi(m, 'GET', '/api/proposte', undefined, token)).json()) as { nome: string; progetto: Project }[]
    expect(proposte).toHaveLength(1)
    expect(proposte[0]).toMatchObject({ beatId: 'abc-1', nome: 'Notte', spiegazione: 'Un po’ più veloce.' })
    expect(proposte[0].progetto.bpm).toBe(110)

    await chiedi(m, 'DELETE', '/api/proposte/abc-1', undefined, token)
    expect(m.prop.size).toBe(0)
    await modificaBeat(m, 'Notte', 'bpm: 110', '')
    await chiedi(m, 'DELETE', '/api/beat/abc-1', undefined, token)
    expect(m.beats.size + m.prop.size).toBe(0)
  })

  it('Scollega: il token non vale più', async () => {
    const { m, token } = await collegata()
    expect((await chiedi(m, 'DELETE', '/api/sessione', undefined, token)).status).toBe(200)
    expect((await chiedi(m, 'GET', '/api/beat', undefined, token)).status).toBe(401)
  })
})

describe('server MCP', () => {
  it('Claude vede i tre strumenti e li usa tramite il protocollo', async () => {
    const { createMcpHandler } = await import('agents/mcp/server')
    const m = conBeat()
    const handler = createMcpHandler(() => nuovoServer(m), { route: '/mcp' })
    let id = 0
    const rpc = async (method: string, params: unknown = {}) => {
      const res = await handler(
        new Request('http://localhost/mcp', {
          method: 'POST',
          headers: { Host: 'localhost', 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
          body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
        }),
        {},
        { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext,
      )
      const testo = await res.text()
      const json = testo.startsWith('{') ? testo : testo.split('\n').find((r) => r.startsWith('data:'))!.slice(5)
      return JSON.parse(json) as { result?: { tools?: { name: string }[]; content?: { text: string }[]; isError?: boolean }; error?: unknown }
    }
    const lista = await rpc('tools/list')
    expect(lista.error).toBeUndefined()
    expect(lista.result!.tools!.map((t) => t.name).sort()).toEqual(['elenca_beat', 'leggi_beat', 'modifica_beat'])
    const r = await rpc('tools/call', { name: 'modifica_beat', arguments: { beat: 'Sole', testo: 'bpm: 96', spiegazione: 'Un filo più veloce.' } })
    expect(r.result!.content![0].text).toMatch(/Velocità: 90 → 96 BPM/)
    const no = await rpc('tools/call', { name: 'leggi_beat', arguments: { beat: 'luna' } })
    expect(no.result!.isError).toBe(true)
  })
})

describe('login di Claude', () => {
  it('l’accesso torna solo a claude.ai o claude.com', () => {
    expect(() => soloClaude('https://claude.ai/api/mcp/auth_callback')).not.toThrow()
    expect(() => soloClaude('https://claude.com/api/mcp/auth_callback')).not.toThrow()
    for (const no of ['https://evil.example/cb', 'https://claude.ai.evil.example/cb', 'http://claude.ai/cb', 'http://localhost:6274/cb']) {
      expect(() => soloClaude(no), no).toThrow(ErroreHttp)
    }
  })
})
