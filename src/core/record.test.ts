import { describe, expect, it } from 'vitest'
import { parseMidi, quantizeNote, unswing } from './record'

describe('registrare a tempo', () => {
  it('aggancia l’inizio al sedicesimo più vicino e la durata a quanto è stato tenuto', () => {
    expect(quantizeNote(3.4, 5.5, 16)).toEqual({ start: 3, length: 2 })
    expect(quantizeNote(3.6, 3.7, 16)).toEqual({ start: 4, length: 1 }) // un tocco brevissimo vale 1 step
  })

  it('conta dentro il giro, anche quando ricomincia', () => {
    expect(quantizeNote(17.2, 19, 16)).toEqual({ start: 1, length: 2 }) // secondo giro
    expect(quantizeNote(15.7, 16.9, 16)).toEqual({ start: 0, length: 1 }) // un filo prima del giro nuovo: va all'inizio
    expect(quantizeNote(30, 40, 32)).toEqual({ start: 30, length: 2 }) // non va oltre la fine del giro
  })

  it('un tasto premuto un attimo prima di Play parte dall’inizio', () => {
    expect(quantizeNote(-0.3, 1, 16)).toEqual({ start: 0, length: 1 })
  })
})

describe('messaggi MIDI', () => {
  it('legge tasto giù, tasto su e la forza su qualsiasi canale', () => {
    expect(parseMidi([0x90, 60, 100])).toEqual({ on: true, midi: 60, velocity: 3 })
    expect(parseMidi([0x93, 62, 64])).toEqual({ on: true, midi: 62, velocity: 2 })
    expect(parseMidi([0x90, 64, 20])).toEqual({ on: true, midi: 64, velocity: 1 })
    expect(parseMidi([0x80, 60, 40])).toMatchObject({ on: false, midi: 60 })
    expect(parseMidi([0x90, 60, 0])).toMatchObject({ on: false, midi: 60 })
  })

  it('ignora pedali, rotelle e messaggi del clock', () => {
    expect(parseMidi([0xb0, 64, 127])).toBeNull()
    expect(parseMidi([0xf8])).toBeNull()
  })
})

describe('unswing', () => {
  it('senza swing il tempo non cambia', () => {
    for (const s of [0, 0.4, 1, 1.5, 7.9]) expect(unswing(s, 0)).toBeCloseTo(s)
  })

  it('il sedicesimo dispari in ritardo torna al suo posto, i pari restano', () => {
    // swing 50%: il sedicesimo 1 si sente a 1 + 1/3
    expect(unswing(1 + 1 / 3, 50)).toBeCloseTo(1)
    expect(Math.round(unswing(1 + 1 / 3, 50))).toBe(1)
    expect(unswing(2, 50)).toBeCloseTo(2)
    expect(unswing(6, 100)).toBeCloseTo(6)
    expect(Math.round(unswing(5 + 2 / 3, 100))).toBe(5)
  })

  it('il tempo va sempre avanti', () => {
    let prima = -1
    for (let s = 0; s < 4; s += 0.05) {
      expect(unswing(s, 80)).toBeGreaterThan(prima)
      prima = unswing(s, 80)
    }
  })
})
