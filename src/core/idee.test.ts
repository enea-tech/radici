import { describe, expect, it } from 'vitest'
import { CATALOG } from '../data/sounds'
import { STILI } from '../data/stili'
import { chordChain, chordTonesAt, dice, idea, IDEA_PARTS } from './idee'
import { mod12, noteToMidi, parseChord, scaleChords, scalePcs, SCALE_IDS, type Key } from './music'
import { NOTE_RANGE } from './parts'
import { createProject, getTrack, stepsFromText, type Project, type TrackId } from './project'
import { parseProject } from './projectFile'

const conChiave = (key: Key): Project => ({ ...createProject(), key })
const semi = [1, 2, 3, 42, 1234, 99999]

describe('generatore di idee', () => {
  it('lo stesso seme dà la stessa idea, un seme diverso di solito no', () => {
    const p = createProject()
    const a = idea(p, STILI[0], IDEA_PARTS, 7)
    expect(idea(p, STILI[0], IDEA_PARTS, 7)).toEqual(a)
    const diverse = semi.map((s) => JSON.stringify(idea(p, STILI[0], IDEA_PARTS, s)))
    expect(new Set(diverse).size).toBeGreaterThan(1)
  })

  it('il dado sta tra 0 e 1', () => {
    const d = dice(5)
    for (let i = 0; i < 200; i++) {
      const n = d()
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(1)
    }
  })

  it.each(STILI)('$name: lo scheletro del genere c’è sempre e prende il kit', (stile) => {
    for (const seed of semi) {
      const p = idea(createProject(), stile, ['drums'], seed)
      expect(p.kit).toBe(stile.kit.id)
      // almeno uno degli scheletri è dentro la batteria
      const dentro = stile.skeletons.some((sk) =>
        Object.entries(sk).every(([id, text]) => {
          const steps = getTrack(p, id as TrackId).steps
          return stepsFromText(text!).every((v, i) => v === 0 || steps[i] === v)
        }),
      )
      expect(dentro, `seme ${seed}`).toBe(true)
    }
  })

  it('la trap ha sempre almeno una raffica', () => {
    const trap = STILI.find((s) => s.id === 'trap')!
    for (const seed of semi) {
      const p = idea(createProject(), trap, ['drums'], seed)
      expect(getTrack(p, 'closedHat').rolls.some((r) => r > 1), `seme ${seed}`).toBe(true)
    }
  })

  it.each(SCALE_IDS)('scala %s: gli accordi sono della scala e il giro parte da casa', (scale) => {
    for (const stile of STILI) {
      for (const seed of semi) {
        const key: Key = { root: 'D', scale }
        const p = idea(conChiave(key), stile, ['chords'], seed)
        const chords = scaleChords(key)
        expect(p.chords.slots.every((c) => c !== null && chords.includes(c))).toBe(true)
        expect(p.chords.slots[0]).toBe(chords[0])
        expect(p.bars).toBeGreaterThanOrEqual(stile.bars)
      }
    }
  })

  it('la catena degli accordi finisce dove si può tornare a casa', () => {
    for (const seed of semi) {
      expect(chordChain('minore', 4, dice(seed))[0]).toBe(1)
      expect([4, 5, 7]).toContain(chordChain('minore', 2, dice(seed))[1])
      expect([2, 4, 7]).toContain(chordChain('araba', 2, dice(seed))[1])
    }
  })

  it('il giro di accordi non si accorcia: un beat da 4 battute resta da 4', () => {
    const base = createProject()
    const lungo: Project = { ...base, bars: 4, chords: { ...base.chords, slots: Array<string | null>(8).fill(null) } }
    const p = idea(lungo, STILI.find((s) => s.bars === 2)!, ['chords'], 3)
    expect(p.bars).toBe(4)
    expect(p.chords.slots).toHaveLength(8)
  })

  it('il basso parte da ogni battuta sulla nota dell’accordo e resta nella sua portata', () => {
    for (const stile of STILI) {
      for (const seed of semi) {
        const p = idea(createProject(), stile, ['chords', 'bass'], seed)
        expect(p.bass.sound).toBe(stile.bassSound)
        for (const n of p.bass.notes) {
          const midi = noteToMidi(n.pitch)!
          expect(midi).toBeGreaterThanOrEqual(NOTE_RANGE.bass.min)
          expect(midi).toBeLessThanOrEqual(NOTE_RANGE.bass.max)
          if (n.start % 16 === 0) expect(mod12(midi)).toBe(parseChord(p.chords.slots[n.start / 8]!)!.root)
        }
      }
    }
  })

  it('la melodia: note della scala, nella portata, e sui battiti le note dell’accordo', () => {
    for (const scale of SCALE_IDS) {
      const key: Key = { root: 'F#', scale }
      for (const stile of STILI) {
        for (const seed of semi) {
          const p = idea(conChiave(key), stile, ['chords', 'lead'], seed)
          expect(p.lead.notes.length).toBeGreaterThanOrEqual(3)
          let fine = 0
          for (const n of p.lead.notes) {
            const midi = noteToMidi(n.pitch)!
            expect(scalePcs(key)).toContain(mod12(midi))
            expect(midi).toBeGreaterThanOrEqual(NOTE_RANGE.lead.min)
            expect(midi).toBeLessThanOrEqual(NOTE_RANGE.lead.max)
            if (n.start % 4 === 0) expect(chordTonesAt(p, n.start)).toContain(mod12(midi))
            // una nota alla volta, dentro il giro
            expect(n.start).toBeGreaterThanOrEqual(fine)
            fine = n.start + n.length
          }
          expect(fine).toBeLessThanOrEqual(p.bars * 16)
        }
      }
    }
  })

  it('solo le parti scelte cambiano', () => {
    const p = createProject()
    const soloBasso = idea(p, STILI[0], ['bass'], 9)
    expect(soloBasso.drums).toEqual(p.drums)
    expect(soloBasso.chords).toEqual(p.chords)
    expect(soloBasso.lead).toEqual(p.lead)
    expect(soloBasso.bass.notes.length).toBeGreaterThan(0)
  })

  it.each(STILI)('$name: il beat con tutte le parti è un file valido', (stile) => {
    const p = idea(createProject(), stile, IDEA_PARTS, 11)
    expect(parseProject(JSON.parse(JSON.stringify(p)), CATALOG)).toEqual(p)
  })
})
