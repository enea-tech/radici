import { describe, expect, it } from 'vitest'
import {
  addNote,
  applyProgression,
  bassFromChords,
  barsWouldLose,
  noteAt,
  removeNote,
  setBars,
  setChord,
  setKeyRoot,
  setNoteOptions,
  setScale,
} from './parts'
import { createProject, resetSound, setSoundSetting, setTrackSound, toggleMute, type BassLine, type Kit, type Project } from './project'

const nota = (pitch: string, start: number, length: number) => ({ pitch, start, length })
const altezze = (p: Project) => p.bass.notes.map((n) => `${n.pitch}@${n.start}+${n.length}`)
const giro = (degrees: string, rhythm = 'skank') => ({ id: 'x', style: 'x', scales: ['minore' as const], degrees, rhythm })

describe('note del basso', () => {
  it('una nota alla volta: la prima si accorcia, la nuova si ferma dove parte la successiva', () => {
    let p = addNote(createProject(), nota('A1', 0, 8))
    p = addNote(p, nota('E2', 12, 4))
    p = addNote(p, nota('C2', 4, 16))
    expect(altezze(p)).toEqual(['A1@0+4', 'C2@4+8', 'E2@12+4'])
    expect(noteAt(p, 6)?.pitch).toBe('C2')
    expect(noteAt(p, 11)?.pitch).toBe('C2')
  })

  it('nello stesso step la nota nuova sostituisce la vecchia; non esce dal giro', () => {
    let p = addNote(createProject(), nota('A1', 14, 8))
    expect(altezze(p)).toEqual(['A1@14+2'])
    p = addNote(p, { ...nota('Bb1', 14, 1), velocity: 1, glide: true })
    expect(p.bass.notes).toEqual([{ pitch: 'A#1', start: 14, length: 1, velocity: 1, glide: true }])
  })

  it('rifiuta note fuori portata o fuori dal giro', () => {
    expect(() => addNote(createProject(), nota('C7', 0, 1))).toThrow('fuori portata')
    expect(() => addNote(createProject(), nota('A1', 16, 1))).toThrow('fuori dal giro')
    expect(() => addNote(createProject(), nota('boh', 0, 1))).toThrow()
  })

  it('toglie una nota e ne cambia forza e glide', () => {
    let p = addNote(addNote(createProject(), nota('A1', 0, 2)), nota('C2', 2, 2))
    p = setNoteOptions(p, 2, { glide: true, velocity: 2 })
    expect(p.bass.notes[1]).toMatchObject({ glide: true, velocity: 2 })
    expect(altezze(removeNote(p, 0))).toEqual(['C2@2+2'])
  })
})

describe('battute del giro', () => {
  const base = () => setChord(addNote(createProject(), nota('A1', 12, 4)), 0, 'Am')

  it('allungando, il giro si copia: suona uguale', () => {
    const p = setBars(base(), 4)
    expect(p.bars).toBe(4)
    expect(altezze(p)).toEqual(['A1@12+4', 'A1@28+4', 'A1@44+4', 'A1@60+4'])
    expect(p.chords.slots).toEqual(['Am', null, 'Am', null, 'Am', null, 'Am', null])
  })

  it('accorciando si taglia; chiede conferma solo se si perde qualcosa', () => {
    const lungo = setBars(base(), 2)
    expect(barsWouldLose(lungo, 1)).toBe(false) // la seconda battuta era una copia
    const cambiato = addNote(lungo, nota('E2', 20, 2))
    expect(barsWouldLose(cambiato, 1)).toBe(true)
    expect(barsWouldLose(cambiato, 4)).toBe(false)
    const corto = setBars(cambiato, 1)
    expect(altezze(corto)).toEqual(['A1@12+4'])
    expect(corto.chords.slots).toEqual(['Am', null])
  })
})

describe('tonalità', () => {
  const pezzo = () => applyProgression(addNote(addNote(createProject(), nota('A1', 0, 4)), nota('E2', 4, 4)), giro('1 1 4 5'))

  it('cambiare la nota di casa sposta tutto della stessa distanza, e si torna indietro uguali', () => {
    const p = pezzo()
    const mib = setKeyRoot(p, 'Eb')
    expect(mib.key).toEqual({ root: 'Eb', scale: 'minore' })
    expect(altezze(mib)).toEqual(['D#2@0+4', 'A#2@4+4', 'D#2@16+4', 'A#2@20+4']) // la griglia di Mib parte da Re#2
    expect(mib.chords.slots).toEqual(['Ebm', 'Ebm', 'Abm', 'Bbm'])
    expect(setKeyRoot(mib, 'A')).toEqual(p)
  })

  it('cambiare la scala porta le note e gli accordi dentro la scala nuova', () => {
    const maggiore = setScale(pezzo(), 'maggiore')
    expect(maggiore.chords.slots).toEqual(['A', 'A', 'D', 'E'])
    const p = setScale(addNote(createProject(), nota('C2', 0, 1)), 'maggiore') // Do non sta in La maggiore
    expect(p.bass.notes[0].pitch).toBe('B1')
    expect(setScale(pezzo(), 'araba').chords.slots).toEqual(['A', 'A', 'Dm', 'Edim'])
  })
})

describe('accordi', () => {
  it('setChord controlla casella e nome', () => {
    expect(setChord(createProject(), 1, 'F').chords.slots).toEqual([null, 'F'])
    expect(() => setChord(createProject(), 2, 'F')).toThrow('Casella')
    expect(() => setChord(createProject(), 0, 'Fa')).toThrow('sconosciuto')
  })

  it('un giro pronto riempie le caselle nella tonalità, mette il ritmo e non toglie battute', () => {
    const p = applyProgression(createProject(), giro('1 1 6 7', 'bubble'))
    expect(p.bars).toBe(2)
    expect(p.chords).toMatchObject({ slots: ['Am', 'Am', 'F', 'G'], rhythm: 'bubble' })
    const lungo = applyProgression(setBars(createProject(), 4), giro('1 4'))
    expect(lungo.bars).toBe(4)
    expect(lungo.chords.slots).toEqual(['Am', 'Dm', 'Am', 'Dm', 'Am', 'Dm', 'Am', 'Dm'])
    expect(() => applyProgression(createProject(), giro('1 9'))).toThrow()
    expect(() => applyProgression(createProject(), giro('1 1 1'))).toThrow()
  })
})

describe('basso dagli accordi', () => {
  const linea = (pattern: string, glide = false): BassLine => ({ id: 'x', name: 'x', pattern, glide })

  it('segue gli accordi casella per casella: nota, terza, quinta e ottava', () => {
    const p = bassFromChords(applyProgression(createProject(), giro('1 4')), linea('R--.3.5.R-..8...'))
    expect(altezze(p)).toEqual(['A1@0+3', 'C2@4+1', 'E2@6+1', 'D2@8+2', 'D3@12+1'])
    expect(p.bass.notes.every((n) => n.velocity === 3 && !n.glide)).toBe(true)
  })

  it('senza accordi usa quello di casa; il trap scivola quando cambia nota', () => {
    const p = bassFromChords(setBars(createProject(), 2), linea('R-------..R---8-', true))
    expect(altezze(p)).toEqual(['A1@0+8', 'A1@10+4', 'A2@14+2', 'A1@16+8', 'A1@26+4', 'A2@30+2'])
    expect(p.bass.notes.map((n) => n.glide)).toEqual([false, false, true, true, false, true])
  })
})

describe('mix degli strumenti', () => {
  it('mute, suono, manopole e Ripristina valgono anche per basso e accordi', () => {
    const kit = {} as Kit
    let p = toggleMute(createProject(), 'bass')
    p = setSoundSetting(setTrackSound(p, 'chords', 'organo'), 'chords', 'tone', 30)
    expect(p.bass.mute).toBe(true)
    expect(p.chords).toMatchObject({ sound: 'organo', settings: { tone: 30 } })
    expect(resetSound(p, 'chords', kit).chords).toEqual(createProject().chords)
  })
})
