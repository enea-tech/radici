import { describe, expect, it } from 'vitest'
import { INSTRUMENT_IDS, TRACK_IDS, type Project } from '../../core/project'
import { INSTRUMENTS } from '../sounds'
import { STILI } from '../stili'
import { GENERI } from './generi'
import { CAPITOLI, TAPPE } from './guida'
import { LEZIONI } from './lezioni'
import { findScheda, SCHEDA_DELLA_VISTA, schedaDelCanale, STRUMENTI } from './strumenti'

/** qualcosa nell'esempio suona davvero: uno step, una nota o un accordo */
const suona = (p: Project) =>
  p.drums.tracks.some((t) => t.steps.some((v) => v > 0)) || p.bass.notes.length > 0 || p.lead.notes.length > 0 || p.chords.slots.some(Boolean)

const pieno = (s: string) => s.trim().length > 10

describe('modalità Impara: contenuti', () => {
  it('schede degli strumenti complete, esempi che suonano', () => {
    expect(new Set(STRUMENTI.map((s) => s.id)).size).toBe(STRUMENTI.length)
    for (const s of STRUMENTI) {
      for (const t of [s.cosE, s.ruolo, s.generi]) expect(pieno(t), s.id).toBe(true)
      if (s.esempio) expect(suona(s.esempio.crea()), s.id).toBe(true)
      expect(s.esempio || s.vista, s.id).toBeTruthy()
    }
  })

  it('ogni "?" apre una scheda che esiste', () => {
    for (const id of Object.values(SCHEDA_DELLA_VISTA)) expect(findScheda(id), id).toBeDefined()
    for (const t of TRACK_IDS) expect(findScheda(schedaDelCanale(t, ''))).toBeDefined()
    for (const i of INSTRUMENT_IDS) for (const sound of INSTRUMENTS.map((x) => x.id)) expect(findScheda(schedaDelCanale(i, sound))).toBeDefined()
    expect(findScheda(schedaDelCanale('sampler', ''))).toBeDefined()
    expect(schedaDelCanale('lead', 'tromba')).toBe('fiati')
  })

  it('schede dei generi complete, con uno stile del generatore', () => {
    expect(new Set(GENERI.map((g) => g.id)).size).toBe(GENERI.length)
    for (const g of GENERI) {
      for (const t of [g.daDove, g.comeSiRiconosce, g.batteria, g.ascolta]) expect(pieno(t), g.id).toBe(true)
      expect(STILI.map((s) => s.id)).toContain(g.stile)
      const p = g.esempio.crea()
      expect(suona(p)).toBe(true)
      expect(p.bass.notes.length, g.id).toBeGreaterThan(0)
    }
  })

  it('ogni lezione ha schermate, una domanda con risposte diverse e una prova', () => {
    for (const l of LEZIONI) {
      expect(l.schermate.length, l.id).toBeGreaterThanOrEqual(4)
      expect(l.schermate.every((s) => s.testo.every(pieno))).toBe(true)
      expect(l.domanda.scelte.length).toBeGreaterThanOrEqual(2)
      const nomi = l.domanda.scelte.map((e) => e.nome)
      expect(new Set(nomi).size).toBe(nomi.length)
      // le scelte suonano diverse, se no la domanda non ha senso
      const suoni = l.domanda.scelte.map((e) => JSON.stringify(e.crea()))
      expect(new Set(suoni).size, l.id).toBe(suoni.length)
      for (const e of [...l.domanda.scelte, ...l.schermate.flatMap((s) => s.esempi ?? [])]) expect(suona(e.crea()), e.id).toBe(true)
      expect(l.prove.length).toBeGreaterThan(0)
      expect(l.prove.every((p) => p.fai || p.vista)).toBe(true)
    }
  })

  it('guida e giro guidato senza buchi', () => {
    for (const c of CAPITOLI) expect(c.testo.every(pieno), c.id).toBe(true)
    expect(new Set(TAPPE.map((t) => t.id)).size).toBe(TAPPE.length)
    for (const t of TAPPE) expect(pieno(t.testo), t.id).toBe(true)
  })
})
