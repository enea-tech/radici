import { describe, expect, it } from 'vitest'
import {
  applyGroove,
  createProject,
  getTrack,
  rollsFromText,
  setBpm,
  setRoll,
  setSwing,
  setTrackSound,
  setTrackVolume,
  setVelocity,
  stepsFromText,
  toggleMute,
  toggleSolo,
  toggleStep,
  TRACK_IDS,
  type Groove,
} from './project'

describe('createProject', () => {
  it('crea un beat vuoto, versione 1, 90 BPM, 8 tracce da 16 step', () => {
    const p = createProject()
    expect(p.schemaVersion).toBe(1)
    expect(p.bpm).toBe(90)
    expect(p.swing).toBe(0)
    expect(p.drums.tracks.map((t) => t.id)).toEqual([...TRACK_IDS])
    for (const t of p.drums.tracks) {
      expect(t.steps).toHaveLength(16)
      expect(t.steps.every((v) => v === 0)).toBe(true)
      expect(t.rolls.every((r) => r === 1)).toBe(true)
    }
  })

  it('è un oggetto JSON puro (si può salvare e rileggere)', () => {
    const p = createProject()
    expect(JSON.parse(JSON.stringify(p))).toEqual(p)
  })
})

describe('step', () => {
  it('toggleStep accende a forte e poi spegne', () => {
    const on = toggleStep(createProject(), 'kick', 0)
    expect(getTrack(on, 'kick').steps[0]).toBe(3)
    const off = toggleStep(on, 'kick', 0)
    expect(getTrack(off, 'kick').steps[0]).toBe(0)
  })

  it('non modifica mai il progetto di partenza', () => {
    const p = createProject()
    const copia = structuredClone(p)
    toggleStep(p, 'snare', 4)
    setBpm(p, 120)
    toggleMute(p, 'kick')
    expect(p).toEqual(copia)
  })

  it('setVelocity cambia la forza; spegnere azzera la raffica', () => {
    let p = setRoll(createProject(), 'closedHat', 3, 4)
    p = setVelocity(p, 'closedHat', 3, 1)
    expect(getTrack(p, 'closedHat').steps[3]).toBe(1)
    expect(getTrack(p, 'closedHat').rolls[3]).toBe(4)
    p = setVelocity(p, 'closedHat', 3, 0)
    expect(getTrack(p, 'closedHat').rolls[3]).toBe(1)
  })

  it('setRoll su uno step spento lo accende a forte', () => {
    const p = setRoll(createProject(), 'closedHat', 15, 3)
    expect(getTrack(p, 'closedHat').steps[15]).toBe(3)
    expect(getTrack(p, 'closedHat').rolls[15]).toBe(3)
  })

  it('rifiuta step fuori griglia e tracce sconosciute', () => {
    expect(() => setVelocity(createProject(), 'kick', 16, 3)).toThrow()
    expect(() => setVelocity(createProject(), 'kick', -1, 3)).toThrow()
    // @ts-expect-error traccia inesistente
    expect(() => toggleStep(createProject(), 'cowbell', 0)).toThrow()
  })
})

describe('tempo', () => {
  it('setBpm resta tra 60 e 160 e arrotonda', () => {
    expect(setBpm(createProject(), 200).bpm).toBe(160)
    expect(setBpm(createProject(), 10).bpm).toBe(60)
    expect(setBpm(createProject(), 95.6).bpm).toBe(96)
    expect(setBpm(createProject(), Number.NaN).bpm).toBe(90)
  })

  it('setSwing resta tra 0 e 100', () => {
    expect(setSwing(createProject(), 150).swing).toBe(100)
    expect(setSwing(createProject(), -5).swing).toBe(0)
    expect(setSwing(createProject(), 33.3).swing).toBe(33)
  })
})

describe('mix', () => {
  it('volume tra 0 e 1, mute e solo si accendono e si spengono', () => {
    let p = setTrackVolume(createProject(), 'kick', 1.5)
    expect(getTrack(p, 'kick').volume).toBe(1)
    p = setTrackVolume(p, 'kick', -1)
    expect(getTrack(p, 'kick').volume).toBe(0)
    p = toggleMute(p, 'kick')
    expect(getTrack(p, 'kick').mute).toBe(true)
    p = toggleSolo(toggleSolo(p, 'snare'), 'snare')
    expect(getTrack(p, 'snare').solo).toBe(false)
  })

  it('setTrackSound cambia il suono di una sola traccia', () => {
    const p = setTrackSound(createProject(), 'perc', 'darbuka')
    expect(getTrack(p, 'perc').sound).toBe('darbuka')
    expect(getTrack(p, 'kick').sound).toBe('808-kick-media')
  })
})

describe('griglie come testo', () => {
  it('stepsFromText legge forza e vuoti', () => {
    expect(stepsFromText('3.2.1...........')).toEqual([3, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  })

  it('rollsFromText legge le raffiche', () => {
    expect(rollsFromText('..............34').slice(14)).toEqual([3, 4])
    expect(rollsFromText('................')[0]).toBe(1)
  })

  it('rifiuta lunghezze e caratteri sbagliati', () => {
    expect(() => stepsFromText('3...')).toThrow()
    expect(() => stepsFromText('4...............')).toThrow()
    expect(() => stepsFromText('x...............')).toThrow()
    expect(() => rollsFromText('5...............')).toThrow()
  })
})

describe('applyGroove', () => {
  const groove: Groove = {
    id: 'prova',
    name: 'Prova',
    style: 'test',
    bpm: 140,
    swing: 20,
    description: '',
    sounds: { kick: '808-kick-lunga' },
    steps: { kick: '3.......3.......', closedHat: '2222222222222222' },
    rolls: { closedHat: '..............34' },
  }

  it('cambia ritmo, suoni, BPM e swing ma tiene il mix', () => {
    let p = toggleMute(setTrackVolume(createProject(), 'snare', 0.3), 'snare')
    p = setTrackSound(toggleStep(p, 'snare', 4), 'perc', 'darbuka')
    const g = applyGroove(p, groove)
    expect(g.bpm).toBe(140)
    expect(g.swing).toBe(20)
    expect(getTrack(g, 'kick').sound).toBe('808-kick-lunga')
    expect(getTrack(g, 'kick').steps[8]).toBe(3)
    expect(getTrack(g, 'closedHat').rolls[15]).toBe(4)
    // le tracce che il groove non nomina tornano vuote e col suono di base
    expect(getTrack(g, 'snare').steps.every((v) => v === 0)).toBe(true)
    expect(getTrack(g, 'perc').sound).toBe('808-conga')
    // il mix resta
    expect(getTrack(g, 'snare').volume).toBe(0.3)
    expect(getTrack(g, 'snare').mute).toBe(true)
  })
})
