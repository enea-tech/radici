import { describe, expect, it } from 'vitest'
import {
  applyGroove,
  applyKit,
  createProject,
  DEFAULT_MIX,
  DEFAULT_SETTINGS,
  DEFAULT_SOUNDS,
  getTrack,
  isKitCustomized,
  resetSound,
  rollsFromText,
  setBpm,
  setFilterType,
  setMix,
  setName,
  setRoll,
  setSoundSetting,
  setSwing,
  setTrackSound,
  setTrackVolume,
  setVelocity,
  stepsFromText,
  toggleMute,
  toggleReverse,
  toggleSolo,
  toggleStep,
  TRACK_IDS,
  type Groove,
  type Kit,
} from './project'

const kitProva: Kit = {
  id: 'prova',
  name: 'Kit prova',
  style: 'test',
  sounds: { ...DEFAULT_SOUNDS, kick: '808-kick-lunga' },
  settings: { kick: { drive: 40, length: 80 } },
}

describe('createProject', () => {
  it('crea un beat vuoto, versione 3, 90 BPM, 8 tracce da 16 step, manopole neutre', () => {
    const p = createProject()
    expect(p.schemaVersion).toBe(7)
    expect(p.kit).toBe('808')
    expect(p.bpm).toBe(90)
    expect(p.swing).toBe(0)
    expect(p.drums.tracks.every((t) => t.settings === DEFAULT_SETTINGS)).toBe(true)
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
    kit: kitProva,
    steps: { kick: '3.......3.......', closedHat: '2222222222222222' },
    rolls: { closedHat: '..............34' },
  }

  it('cambia ritmo, kit, BPM e swing ma tiene il mix', () => {
    let p = toggleMute(setTrackVolume(createProject(), 'snare', 0.3), 'snare')
    p = setTrackSound(toggleStep(p, 'snare', 4), 'perc', 'darbuka')
    const g = applyGroove(p, groove)
    expect(g.bpm).toBe(140)
    expect(g.swing).toBe(20)
    expect(g.kit).toBe('prova')
    expect(getTrack(g, 'kick').sound).toBe('808-kick-lunga')
    expect(getTrack(g, 'kick').settings.drive).toBe(40)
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

describe('suoni e manopole', () => {
  it('setSoundSetting arrotonda e resta nei limiti di ogni manopola', () => {
    let p = setSoundSetting(createProject(), 'kick', 'pitch', 30)
    expect(getTrack(p, 'kick').settings.pitch).toBe(12)
    p = setSoundSetting(p, 'kick', 'pan', -150)
    expect(getTrack(p, 'kick').settings.pan).toBe(-100)
    p = setSoundSetting(p, 'kick', 'drive', 33.6)
    expect(getTrack(p, 'kick').settings.drive).toBe(34)
    expect(setSoundSetting(p, 'kick', 'tone', Number.NaN)).toBe(p)
    // le altre tracce e il progetto di partenza non cambiano
    expect(getTrack(p, 'snare').settings).toBe(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.pitch).toBe(0)
  })

  it('il filtro cambiato riparte aperto; al contrario si accende e si spegne', () => {
    let p = setSoundSetting(createProject(), 'snare', 'tone', 40)
    p = setFilterType(p, 'snare', 'highpass')
    expect(getTrack(p, 'snare').settings).toMatchObject({ filter: 'highpass', tone: 0 })
    p = setFilterType(p, 'snare', 'lowpass')
    expect(getTrack(p, 'snare').settings.tone).toBe(100)
    p = toggleReverse(p, 'snare')
    expect(getTrack(p, 'snare').settings.reverse).toBe(true)
  })

  it('applyKit cambia suoni e manopole ma tiene ritmo e mix', () => {
    const p = setTrackVolume(toggleStep(createProject(), 'kick', 0), 'kick', 0.5)
    const k = applyKit(p, kitProva)
    expect(k.kit).toBe('prova')
    expect(getTrack(k, 'kick')).toMatchObject({ sound: '808-kick-lunga', volume: 0.5 })
    expect(getTrack(k, 'kick').settings).toMatchObject({ drive: 40, length: 80, tone: 100 })
    expect(getTrack(k, 'kick').steps[0]).toBe(3)
  })

  it('resetSound riporta una sola traccia al suono del kit', () => {
    let p = applyKit(createProject(), kitProva)
    p = setSoundSetting(setTrackSound(p, 'kick', '808-kick-corta'), 'kick', 'pitch', 5)
    p = setSoundSetting(p, 'snare', 'pitch', 3)
    p = resetSound(p, 'kick', kitProva)
    expect(getTrack(p, 'kick').sound).toBe('808-kick-lunga')
    expect(getTrack(p, 'kick').settings.pitch).toBe(0)
    expect(getTrack(p, 'snare').settings.pitch).toBe(3)
  })

  it('isKitCustomized vede un suono o una manopola cambiati rispetto al kit', () => {
    const p = applyKit(createProject(), kitProva)
    expect(isKitCustomized(p, kitProva)).toBe(false)
    expect(isKitCustomized(setSoundSetting(p, 'snare', 'echo', 10), kitProva)).toBe(true)
    expect(isKitCustomized(setTrackSound(p, 'snare', '808-clap'), kitProva)).toBe(true)
    // volume, mute e ritmo non fanno parte del kit
    expect(isKitCustomized(toggleMute(setTrackVolume(toggleStep(p, 'kick', 0), 'kick', 0.2), 'kick'), kitProva)).toBe(false)
  })

  it('setName toglie gli spazi, taglia i nomi lunghi e ignora i nomi vuoti', () => {
    const p = setName(createProject(), '  Sole e mare  ')
    expect(p.name).toBe('Sole e mare')
    expect(setName(p, '   ')).toBe(p)
    expect(setName(p, 'x'.repeat(100)).name).toHaveLength(60)
  })
})

describe('mix (Fase 4)', () => {
  it('setMix tiene i valori nei limiti e non tocca il resto', () => {
    const p = createProject()
    expect(setMix(p, 'echoRepeats', 140).mix.echoRepeats).toBe(100)
    expect(setMix(p, 'compress', 33.6).mix.compress).toBe(34)
    expect(setMix(p, 'volume', -1).mix.volume).toBe(0)
    expect(setMix(p, 'reverb', 'molla').mix).toEqual({ ...DEFAULT_MIX, reverb: 'molla' })
    expect(setMix(p, 'echoTime', '8t').drums).toBe(p.drums)
  })

  it('EQ da -12 a +12 dB; groove e kit non toccano il mix', () => {
    const p = setMix(createProject(), 'reverb', 'molla')
    expect(getTrack(setSoundSetting(p, 'kick', 'low', 30), 'kick').settings.low).toBe(12)
    expect(getTrack(setSoundSetting(p, 'kick', 'high', -30), 'kick').settings.high).toBe(-12)
    const kit: Kit = { id: 'k', name: 'K', style: 'x', sounds: DEFAULT_SOUNDS }
    expect(applyKit(p, kit).mix.reverb).toBe('molla')
  })
})
