import { describe, expect, it } from 'vitest'
import {
  bassBase,
  chordItalian,
  chordMidis,
  chordSpoken,
  spokenPc,
  italianPc,
  keyName,
  midiToNote,
  noteToMidi,
  ROOTS,
  scaleChords,
  scalePcs,
  snapToScale,
  transposeChord,
  type Key,
} from './music'

const laMinore: Key = { root: 'A', scale: 'minore' }

describe('note', () => {
  it('nomi e numeri MIDI vanno e tornano', () => {
    expect(noteToMidi('C4')).toBe(60)
    expect(noteToMidi('A2')).toBe(45)
    expect(noteToMidi('Bb1')).toBe(34)
    expect(noteToMidi('C#3')).toBe(49)
    expect(noteToMidi('H2')).toBeNull()
    expect(noteToMidi('A')).toBeNull()
    for (let m = 21; m <= 108; m++) expect(noteToMidi(midiToNote(m))).toBe(m)
  })

  it('in Do Re Mi, con diesis o bemolle secondo la tonalità', () => {
    const faMaggiore: Key = { root: 'F', scale: 'maggiore' }
    expect(scalePcs(faMaggiore).map((pc) => italianPc(pc, faMaggiore))).toEqual(['Fa', 'Sol', 'La', 'Sib', 'Do', 'Re', 'Mi'])
    const reAraba: Key = { root: 'D', scale: 'araba' }
    expect(scalePcs(reAraba).map((pc) => italianPc(pc, reAraba))).toEqual(['Re', 'Mib', 'Fa#', 'Sol', 'La', 'Sib', 'Do'])
    // niente nomi strani tipo Mi# o Sibb: chi impara legge il nome semplice
    const doDiesisAraba: Key = { root: 'C#', scale: 'araba' }
    expect(scalePcs(doDiesisAraba).map((pc) => italianPc(pc, doDiesisAraba))).toEqual(['Do#', 'Re', 'Fa', 'Fa#', 'Sol#', 'La', 'Si'])
    expect(keyName({ root: 'Bb', scale: 'maggiore' })).toBe('Sib maggiore')
    expect(keyName({ root: 'E', scale: 'araba' })).toBe('Mi araba (hijaz)')
  })

  it('la nota fuori scala va sulla più vicina, e a pari distanza scende', () => {
    expect(snapToScale(57, laMinore)).toBe(57) // La
    expect(snapToScale(58, laMinore)).toBe(57) // Sib → La
    expect(snapToScale(61, laMinore)).toBe(60) // Do# → Do
    expect(snapToScale(56, laMinore)).toBe(55) // Sol# → Sol
  })

  it('la nota di casa del basso sta sempre tra Mi1 e Re#2', () => {
    for (const root of ROOTS) {
      const base = bassBase(root)
      expect(base).toBeGreaterThanOrEqual(28)
      expect(base).toBeLessThanOrEqual(39)
    }
    expect(bassBase('A')).toBe(33) // La1
  })
})

describe('accordi', () => {
  it('i 7 accordi della scala', () => {
    expect(scaleChords(laMinore)).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
    expect(scaleChords({ root: 'C', scale: 'maggiore' })).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
    expect(scaleChords({ root: 'E', scale: 'araba' })).toEqual(['E', 'F', 'G#dim', 'Am', 'Bdim', 'Caug', 'Dm'])
    expect(scaleChords({ root: 'F', scale: 'maggiore' })).toContain('Bb')
  })

  it('nomi italiani', () => {
    expect(scaleChords(laMinore).map((c) => chordItalian(c, laMinore))).toEqual(['Lam', 'Si°', 'Do', 'Rem', 'Mim', 'Fa', 'Sol'])
    expect(chordItalian('Caug', { root: 'E', scale: 'araba' })).toBe('Do+')
    // per VoiceOver, scritti per intero
    expect(scaleChords(laMinore).map((c) => chordSpoken(c, laMinore)).slice(0, 3)).toEqual(['La minore', 'Si diminuito', 'Do maggiore'])
    expect(spokenPc(10, { root: 'F', scale: 'maggiore' })).toBe('Si bemolle')
    expect(chordSpoken('F#', { root: 'D', scale: 'maggiore' })).toBe('Fa diesis maggiore')
    expect(chordItalian('boh', laMinore)).toBe('boh')
  })

  it('le note stanno tra Fa3 e Sol#4 più la quinta', () => {
    expect(chordMidis('Am')).toEqual([57, 60, 64])
    expect(chordMidis('F')).toEqual([53, 57, 60])
    expect(chordMidis('Eb')).toEqual([63, 67, 70])
    expect(chordMidis('Bdim')).toEqual([59, 62, 65])
    expect(chordMidis('X')).toEqual([])
  })

  it('si trasportano col nome giusto nella tonalità nuova', () => {
    const reMinore: Key = { root: 'D', scale: 'minore' }
    expect(transposeChord('Am', 5, reMinore)).toBe('Dm')
    expect(transposeChord('F', 5, reMinore)).toBe('Bb')
    expect(transposeChord('G', 5, reMinore)).toBe('C')
  })
})
