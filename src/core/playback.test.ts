import { describe, expect, it } from 'vitest'
import { addNote, setBars, setChord } from './parts'
import { chordHitAt, noteStartAt, isAudible, loopStep, rollOffsets, spanSeconds, stepLength, stepStart, whoPlays } from './playback'
import { createProject, getTrack, setRoll, setVelocity, toggleMute, toggleSolo, toggleStep } from './project'

const conKickESnare = () => toggleStep(toggleStep(createProject(), 'kick', 0), 'snare', 0)

describe('whoPlays', () => {
  it('uno step vuoto non fa suonare niente', () => {
    expect(whoPlays(createProject(), 0)).toEqual([])
  })

  it('restituisce traccia, suono, forza e raffica', () => {
    let p = setVelocity(createProject(), 'closedHat', 2, 1)
    p = setRoll(p, 'closedHat', 2, 3)
    expect(whoPlays(p, 2)).toEqual([{ trackId: 'closedHat', sound: '808-hat-chiuso', velocity: 1, roll: 3 }])
  })

  it('le tracce in mute non suonano', () => {
    const p = toggleMute(conKickESnare(), 'kick')
    expect(whoPlays(p, 0).map((h) => h.trackId)).toEqual(['snare'])
  })

  it('con un solo acceso suonano solo le tracce in solo', () => {
    const p = toggleSolo(conKickESnare(), 'snare')
    expect(whoPlays(p, 0).map((h) => h.trackId)).toEqual(['snare'])
  })

  it('più tracce in solo suonano insieme', () => {
    const p = toggleSolo(toggleSolo(conKickESnare(), 'snare'), 'kick')
    expect(whoPlays(p, 0).map((h) => h.trackId)).toEqual(['kick', 'snare'])
  })

  it('il mute vince sul solo', () => {
    const p = toggleMute(toggleSolo(conKickESnare(), 'kick'), 'kick')
    expect(whoPlays(p, 0)).toEqual([])
  })
})

describe('isAudible', () => {
  it('senza mute e solo tutte le tracce si sentono', () => {
    const p = createProject()
    expect(p.drums.tracks.every((t) => isAudible(p, t))).toBe(true)
  })

  it('un solo zittisce le altre tracce', () => {
    const p = toggleSolo(createProject(), 'perc')
    expect(isAudible(p, getTrack(p, 'perc'))).toBe(true)
    expect(isAudible(p, getTrack(p, 'kick'))).toBe(false)
  })
})

describe('rollOffsets', () => {
  it('divide lo step in parti uguali', () => {
    expect(rollOffsets(1, 0.2)).toEqual([0])
    expect(rollOffsets(2, 0.2)).toEqual([0, 0.1])
    const quattro = rollOffsets(4, 0.2)
    ;[0, 0.05, 0.1, 0.15].forEach((atteso, i) => expect(quattro[i]).toBeCloseTo(atteso))
  })
})

describe('stepLength', () => {
  it('senza swing tutti gli step durano uguale', () => {
    expect(stepLength(0, 0.3, 0)).toBe(0.3)
    expect(stepLength(1, 0.3, 0)).toBe(0.3)
  })

  it('con lo swing il pari si allunga, il dispari si accorcia, la coppia dura sempre due step', () => {
    expect(stepLength(0, 0.3, 50)).toBeCloseTo(0.4)
    expect(stepLength(1, 0.3, 50)).toBeCloseTo(0.2)
    expect(stepLength(15, 0.3, 100)).toBeCloseTo(0.1)
    expect(stepLength(14, 0.3, 100) + stepLength(15, 0.3, 100)).toBeCloseTo(0.6)
  })

  it("con lo swing l'ultimo colpo di una raffica resta prima dello step dopo", () => {
    // boom bap: swing 50, raffica 3 su uno step dispari
    const ultimo = rollOffsets(3, stepLength(1, 0.3, 50)).at(-1)!
    expect(ultimo).toBeLessThan(stepLength(1, 0.3, 50) - 0.01)
  })
})

describe('stepStart', () => {
  it("ogni step parte dove finisce il precedente, con e senza swing (l'export torna col beat dal vivo)", () => {
    for (const swing of [0, 30, 50, 100]) {
      for (let n = 0; n < 32; n++) {
        expect(stepStart(n + 1, 0.2, swing) - stepStart(n, 0.2, swing)).toBeCloseTo(stepLength(n, 0.2, swing))
      }
    }
    expect(stepStart(16, 0.2, 50)).toBeCloseTo(3.2)
  })
})

describe('basso e accordi nel tempo', () => {
  const skank = { id: 'skank', name: 'Skank', description: '', pattern: '....x-......x-..' }
  const lungo = { id: 'lungo', name: 'Lungo', description: '', pattern: 'x---------------' }

  it('il solo del basso zittisce la batteria, il mute del basso no', () => {
    const p = conKickESnare()
    expect(whoPlays(toggleSolo(p, 'bass'), 0)).toEqual([])
    expect(whoPlays(toggleMute(p, 'bass'), 0)).toHaveLength(2)
    expect(isAudible(toggleSolo(p, 'bass'), toggleSolo(p, 'bass').bass)).toBe(true)
  })

  it('la nota parte nel suo step e il giro si ripete', () => {
    const p = addNote(createProject(), { pitch: 'A1', start: 4, length: 2 })
    expect(noteStartAt(p, 4, 'bass')?.pitch).toBe('A1')
    expect(noteStartAt(p, 5, 'bass')).toBeUndefined()
    expect(noteStartAt(p, 20, 'bass')?.pitch).toBe('A1') // seconda volta del giro da 1 battuta
    expect(noteStartAt(p, 4, 'lead')).toBeUndefined()
    expect(loopStep(setBars(p, 2), 20)).toBe(20)
  })

  it("l'accordo suona dove il ritmo dice 'x', per i '-' che seguono, e mai oltre metà battuta", () => {
    const p = setChord(setChord(createProject(), 0, 'Am'), 1, 'F')
    expect(chordHitAt(p, 4, skank)).toEqual({ midis: [57, 60, 64], length: 2 })
    expect(chordHitAt(p, 12, skank)).toEqual({ midis: [53, 57, 60], length: 2 })
    expect(chordHitAt(p, 5, skank)).toBeNull()
    expect(chordHitAt(p, 0, lungo)).toEqual({ midis: [57, 60, 64], length: 8 })
    expect(chordHitAt(setChord(p, 0, null), 4, skank)).toBeNull()
  })

  it('la durata in secondi segue lo swing', () => {
    expect(spanSeconds(0, 4, 0.1, 0)).toBeCloseTo(0.4)
    expect(spanSeconds(1, 1, 0.1, 60)).toBeCloseTo(0.06) // step dispari ritardato e accorciato
    expect(spanSeconds(0, 2, 0.1, 60)).toBeCloseTo(0.2) // su due step lo swing si annulla
  })
})
