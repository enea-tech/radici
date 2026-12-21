import { describe, expect, it } from 'vitest'
import { emptyHistory, HISTORY_MAX, redo, remember, undo } from './history'

describe('Annulla e Ripeti', () => {
  it('annulla e rifà nell’ordine giusto', () => {
    let h = remember(emptyHistory<number>(), 0, undefined, 0)
    h = remember(h, 1, undefined, 10)
    const u = undo(h, 2)!
    expect(u.value).toBe(1)
    const u2 = undo(u.history, 1)!
    expect(u2.value).toBe(0)
    expect(undo(u2.history, 0)).toBeNull()
    const r = redo(u2.history, 0)!
    expect(r.value).toBe(1)
    expect(redo(r.history, 1)!.value).toBe(2)
  })

  it('una modifica nuova cancella Ripeti', () => {
    const h = remember(emptyHistory<number>(), 0, undefined, 0)
    const u = undo(h, 1)!
    expect(remember(u.history, 0, undefined, 5).future).toEqual([])
  })

  it('lo stesso gesto entro un secondo è un passo solo', () => {
    let h = remember(emptyHistory<number>(), 0, 'manopola', 0)
    h = remember(h, 1, 'manopola', 300)
    h = remember(h, 2, 'manopola', 900)
    expect(h.past).toEqual([0])
    h = remember(h, 3, 'manopola', 2500) // ripresa dopo una pausa: passo nuovo
    expect(h.past).toEqual([0, 3])
    h = remember(h, 4, 'altra', 2600)
    expect(h.past).toEqual([0, 3, 4])
  })

  it('ricorda al massimo 100 passi', () => {
    let h = emptyHistory<number>()
    for (let i = 0; i < 150; i++) h = remember(h, i, undefined, i)
    expect(h.past).toHaveLength(HISTORY_MAX)
    expect(h.past[0]).toBe(50)
  })
})
