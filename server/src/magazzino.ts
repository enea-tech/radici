// Il magazzino online su D1 (il database SQL di Cloudflare): beat, proposte di Claude, app collegate.
import type { Project } from '../../src/core/project'
import type { Abbinamento, MagazzinoAccesso } from './collega'
import type { BeatOnline, MagazzinoBeat, Proposta, VoceBeat } from './strumenti'

/** Quello che serve all'API dell'app, oltre agli strumenti di Claude */
export interface MagazzinoApp {
  salvaBeat(b: BeatOnline): Promise<void>
  togliBeat(id: string): Promise<void>
  proposte(): Promise<(Proposta & { nome: string })[]>
  togliProposta(beatId: string): Promise<void>
}

export type Magazzino = MagazzinoBeat & MagazzinoAccesso & MagazzinoApp

interface RigaProposta {
  beat_id: string
  progetto: string
  spiegazione: string
  base_aggiornato: number
  creata: number
}

const proposta = (r: RigaProposta): Proposta => ({
  beatId: r.beat_id,
  progetto: JSON.parse(r.progetto) as Project,
  spiegazione: r.spiegazione,
  baseAggiornato: r.base_aggiornato,
  creata: r.creata,
})

interface RigaAbbinamento {
  codice: string
  segreto_hash: string
  scade: number
  stato: string | null
  verifier: string | null
  utente: string | null
}

const abbinamento = (r: RigaAbbinamento | null): Abbinamento | null =>
  r && { codice: r.codice, segretoHash: r.segreto_hash, scade: r.scade, stato: r.stato, verifier: r.verifier, utente: r.utente }

export function magazzinoD1(db: D1Database): Magazzino {
  return {
    async elenco() {
      const { results } = await db
        .prepare(
          `SELECT b.id, b.nome, b.aggiornato, p.beat_id IS NOT NULL AS proposta
           FROM beat b LEFT JOIN proposte p ON p.beat_id = b.id ORDER BY b.aggiornato DESC`,
        )
        .all<{ id: string; nome: string; aggiornato: number; proposta: number }>()
      return results.map((r): VoceBeat => ({ id: r.id, nome: r.nome, aggiornato: r.aggiornato, proposta: !!r.proposta }))
    },
    async beat(id) {
      const r = await db.prepare('SELECT id, nome, progetto, aggiornato FROM beat WHERE id = ?').bind(id).first<{ id: string; nome: string; progetto: string; aggiornato: number }>()
      return r && { id: r.id, nome: r.nome, progetto: JSON.parse(r.progetto) as Project, aggiornato: r.aggiornato }
    },
    async proposta(beatId) {
      const r = await db.prepare('SELECT * FROM proposte WHERE beat_id = ?').bind(beatId).first<RigaProposta>()
      return r && proposta(r)
    },
    async salvaProposta(p) {
      await db
        .prepare('INSERT OR REPLACE INTO proposte (beat_id, progetto, spiegazione, base_aggiornato, creata) VALUES (?, ?, ?, ?, ?)')
        .bind(p.beatId, JSON.stringify(p.progetto), p.spiegazione, p.baseAggiornato, p.creata)
        .run()
    },
    async salvaBeat(b) {
      // un salvataggio più vecchio (arrivato in ritardo) non copre quello più nuovo
      await db
        .prepare(
          `INSERT INTO beat (id, nome, progetto, aggiornato) VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, progetto = excluded.progetto, aggiornato = excluded.aggiornato
           WHERE excluded.aggiornato >= beat.aggiornato`,
        )
        .bind(b.id, b.nome, JSON.stringify(b.progetto), b.aggiornato)
        .run()
    },
    async togliBeat(id) {
      await db.batch([db.prepare('DELETE FROM beat WHERE id = ?').bind(id), db.prepare('DELETE FROM proposte WHERE beat_id = ?').bind(id)])
    },
    async proposte() {
      const { results } = await db
        .prepare('SELECT p.*, b.nome FROM proposte p JOIN beat b ON b.id = p.beat_id ORDER BY p.creata DESC')
        .all<RigaProposta & { nome: string }>()
      return results.map((r) => ({ ...proposta(r), nome: r.nome }))
    },
    async togliProposta(beatId) {
      await db.prepare('DELETE FROM proposte WHERE beat_id = ?').bind(beatId).run()
    },

    async creaAbbinamento(a) {
      await db
        .prepare('INSERT INTO abbinamenti (codice, segreto_hash, scade, stato, verifier, utente) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(a.codice, a.segretoHash, a.scade, a.stato, a.verifier, a.utente)
        .run()
    },
    async abbinamento(codice) {
      return abbinamento(await db.prepare('SELECT * FROM abbinamenti WHERE codice = ?').bind(codice).first<RigaAbbinamento>())
    },
    async abbinamentoPerStato(stato) {
      return abbinamento(await db.prepare('SELECT * FROM abbinamenti WHERE stato = ?').bind(stato).first<RigaAbbinamento>())
    },
    async aggiornaAbbinamento(codice, campi) {
      const nomi = Object.keys(campi) as (keyof typeof campi)[]
      if (!nomi.length) return
      // i nomi delle colonne vengono dal codice (tipo chiuso), i valori passano da bind
      await db
        .prepare(`UPDATE abbinamenti SET ${nomi.map((n) => `${n} = ?`).join(', ')} WHERE codice = ?`)
        .bind(...nomi.map((n) => campi[n] ?? null), codice)
        .run()
    },
    async togliAbbinamento(codice) {
      await db.prepare('DELETE FROM abbinamenti WHERE codice = ?').bind(codice).run()
    },
    async pulisciAbbinamenti(ora) {
      const [, conta] = await db.batch<{ n: number }>([
        db.prepare('DELETE FROM abbinamenti WHERE scade < ?').bind(ora),
        db.prepare('SELECT COUNT(*) AS n FROM abbinamenti'),
      ])
      return conta.results[0]?.n ?? 0
    },
    async creaSessione(hash, utente, ora) {
      await db.prepare('INSERT INTO sessioni (hash, utente, creata) VALUES (?, ?, ?)').bind(hash, utente, ora).run()
    },
    async sessione(hash) {
      const r = await db.prepare('SELECT utente FROM sessioni WHERE hash = ?').bind(hash).first<{ utente: string }>()
      return r?.utente ?? null
    },
    async togliSessione(hash) {
      await db.prepare('DELETE FROM sessioni WHERE hash = ?').bind(hash).run()
    },
  }
}
