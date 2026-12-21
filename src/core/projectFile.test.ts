import { describe, expect, it } from 'vitest'
import { addNote, applyProgression, setBars } from './parts'
import { createProject, DEFAULT_MIX, DEFAULT_SOUNDS, getTrack, setMix, setRoll, setSoundSetting, setTrackSound, toggleStep } from './project'
import { parseProject, ProjectFileError, projectToText, type Catalog } from './projectFile'
import { setSample } from './chop'
import { addBlock, openPattern } from './song'

const catalogo: Catalog = {
  drums: new Set([...Object.values(DEFAULT_SOUNDS), '808-kick-lunga', 'darbuka']),
  bass: new Set(['basso-reggae', '808-glide']),
  chords: new Set(['piano-elettrico', 'organo']),
  lead: new Set(['synth-lead', 'tromba']),
  rhythms: new Set(['skank', 'bubble']),
}
const leggi = (data: unknown) => parseProject(data, catalogo)
const copia = (data: unknown) => JSON.parse(JSON.stringify(data))

describe('parseProject', () => {
  it('rilegge un beat salvato identico', () => {
    let p = setSoundSetting(toggleStep(createProject(), 'kick', 0), 'kick', 'drive', 40)
    p = setTrackSound(setRoll(p, 'snare', 3, 3), 'perc', 'darbuka')
    p = setTrackSound(setBars(p, 2), 'bass', '808-glide')
    p = addNote(addNote(p, { pitch: 'A1', start: 0, length: 4 }), { pitch: 'C2', start: 20, length: 2, velocity: 2, glide: true })
    p = applyProgression(p, { id: 'x', style: 'x', scales: ['minore'], degrees: '1 1 4 4', rhythm: 'bubble' })
    p = addNote(setTrackSound(p, 'lead', 'tromba'), { pitch: 'E4', start: 6, length: 3, velocity: 1 }, 'lead')
    p = setSoundSetting(setMix(setMix(p, 'reverb', 'molla'), 'echoTime', '4n'), 'bass', 'low', 6)
    expect(leggi(JSON.parse(projectToText(p)))).toEqual(p)
  })

  it('aggiorna un beat della versione 4: mix di partenza ed EQ piatto, il resto uguale', () => {
    const v4 = copia(setSoundSetting(createProject(), 'kick', 'tone', 40))
    v4.schemaVersion = 4
    delete v4.mix
    for (const t of v4.drums.tracks) for (const k of ['low', 'mid', 'high']) delete t.settings[k]
    const p = leggi(v4)
    expect(p.schemaVersion).toBe(7)
    expect(p.mix).toEqual(DEFAULT_MIX)
    expect(getTrack(p, 'kick').settings).toMatchObject({ tone: 40, low: 0, mid: 0, high: 0 })
  })

  it('aggiorna un beat della versione 6: nota per Claude vuota; una nota troppo lunga si taglia', () => {
    const v6 = copia(createProject())
    v6.schemaVersion = 6
    delete v6.note
    expect(leggi(v6)).toMatchObject({ schemaVersion: 7, note: '' })
    expect(leggi({ ...copia(createProject()), note: 'x'.repeat(5000) }).note).toHaveLength(1000)
  })

  it('il mix rovinato torna nei limiti', () => {
    const f = copia(createProject())
    f.mix = { reverb: 'cantina', echoTime: '2n', echoRepeats: 500, compress: -3, volume: 7 }
    expect(leggi(f).mix).toEqual({ ...DEFAULT_MIX, echoRepeats: 100, compress: 0, volume: 1 })
  })

  it('aggiorna un beat della versione 3: tutto uguale, con la melodia vuota', () => {
    const v3 = copia(addNote(createProject(), { pitch: 'A1', start: 0, length: 4 }))
    v3.schemaVersion = 3
    delete v3.lead
    const p = leggi(v3)
    expect(p.schemaVersion).toBe(7)
    expect(p.lead).toEqual(createProject().lead)
    expect(p.bass.notes).toHaveLength(1)
  })

  it('aggiorna un beat della versione 2: basso e accordi vuoti, La minore, 1 battuta', () => {
    const v2 = copia(createProject())
    v2.schemaVersion = 2
    for (const k of ['key', 'bars', 'bass', 'chords']) delete v2[k]
    v2.drums.tracks[0].steps[4] = 2
    const p = leggi(v2)
    expect(p).toMatchObject({ schemaVersion: 7, key: { root: 'A', scale: 'minore' }, bars: 1 })
    expect(p.bass).toEqual(createProject().bass)
    expect(p.chords).toEqual(createProject().chords)
    expect(getTrack(p, 'kick').steps[4]).toBe(2)
  })

  it('ripulisce basso e accordi rovinati senza buttare il resto', () => {
    const f = copia(createProject())
    f.key = { root: 'H', scale: 'blues' }
    f.bars = 3
    f.bass.sound = 'violino'
    f.bass.notes = [
      { pitch: 'A1', start: 0, length: 8, velocity: 9 },
      { pitch: 'C2', start: 4, length: 2 }, // si sovrappone: la prima si accorcia
      { pitch: 'Z9', start: 8, length: 1 }, // non è una nota
      { pitch: 'C8', start: 9, length: 1 }, // troppo acuta per il basso
      { pitch: 'E2', start: 15, length: 50 }, // va oltre il giro: si taglia
      { pitch: 'E2', start: 99, length: 1 }, // fuori dal giro
      'nota',
    ]
    f.chords.slots = ['Am', 'boh', 'F']
    f.chords.rhythm = 'valzer'
    const p = leggi(f)
    expect(p.key).toEqual({ root: 'A', scale: 'minore' })
    expect(p.bars).toBe(1)
    expect(p.bass.sound).toBe('basso-reggae')
    expect(p.bass.notes).toEqual([
      { pitch: 'A1', start: 0, length: 4, velocity: 3, glide: false },
      { pitch: 'C2', start: 4, length: 2, velocity: 3, glide: false },
      { pitch: 'E2', start: 15, length: 1, velocity: 3, glide: false },
    ])
    expect(p.chords.slots).toEqual(['Am', null])
    expect(p.chords.rhythm).toBe('skank')
  })

  it('aggiorna un beat della versione 1: manopole neutre e kit di base', () => {
    const v1 = copia(createProject())
    v1.schemaVersion = 1
    delete v1.kit
    for (const t of v1.drums.tracks) delete t.settings
    v1.drums.tracks[0].steps[0] = 3
    const p = leggi(v1)
    expect(p.schemaVersion).toBe(7)
    expect(p.kit).toBe('808')
    expect(getTrack(p, 'kick').settings.tone).toBe(100)
    expect(getTrack(p, 'kick').steps[0]).toBe(3)
  })

  it('riporta nei limiti i numeri sbagliati e cambia i suoni sconosciuti', () => {
    const f = copia(createProject())
    f.bpm = 999
    f.swing = -5
    f.name = '   '
    f.drums.tracks[0].volume = 7
    f.drums.tracks[0].sound = 'suono-inventato'
    f.drums.tracks[0].steps[2] = 9
    f.drums.tracks[0].rolls[5] = 4 // step spento: la raffica non resta
    f.drums.tracks[0].settings = { pitch: 99, pan: 'tanto', filter: 'strano', reverse: 'sì' }
    const p = leggi(f)
    expect(p).toMatchObject({ bpm: 160, swing: 0, name: 'Beat senza nome' })
    const kick = getTrack(p, 'kick')
    expect(kick).toMatchObject({ volume: 1, sound: '808-kick-media' })
    expect(kick.steps[2]).toBe(3)
    expect(kick.rolls[5]).toBe(1)
    expect(kick.settings).toMatchObject({ pitch: 12, pan: 0, filter: 'lowpass', reverse: false })
  })

  it('una traccia mancante torna vuota, le tracce in più si ignorano', () => {
    const f = copia(createProject())
    f.drums.tracks = f.drums.tracks.filter((t: { id: string }) => t.id !== 'perc')
    f.drums.tracks.push({ id: 'campanello', steps: [] })
    const p = leggi(f)
    expect(p.drums.tracks).toHaveLength(8)
    expect(getTrack(p, 'perc').steps.every((v) => v === 0)).toBe(true)
  })

  it.each([
    ['testo qualsiasi', 'non è un beat di Radici'],
    [null, 'non è un beat di Radici'],
    [{ ciao: 1 }, 'non è un beat di Radici'],
    [{ schemaVersion: 1, drums: { tracks: [{ id: 'chitarra' }] } }, 'non è un beat di Radici'],
    [{ ...copia(createProject()), schemaVersion: 8 }, 'versione più nuova'],
  ])('rifiuta con un messaggio chiaro: %j', (data, messaggio) => {
    expect(() => leggi(data)).toThrow(ProjectFileError)
    expect(() => leggi(data)).toThrow(messaggio)
  })

  it('rifiuta una griglia della lunghezza sbagliata dicendo quale traccia', () => {
    const f = copia(createProject())
    f.drums.tracks[1].steps = [3, 0, 0]
    expect(() => leggi(f)).toThrow('la traccia snare non ha 16 step')
  })

  it('rilegge pattern, canzone e sampler identici', () => {
    let p = setTrackSound(toggleStep(createProject(), 'kick', 0), 'perc', 'darbuka')
    p = toggleStep(setSample(p, { id: 'voce-1', name: 'La mia voce', seconds: 3.2 }), 4, 8)
    p = openPattern(p, 'B')
    p = addNote(setTrackSound(toggleStep(p, 'snare', 4), 'bass', '808-glide'), { pitch: 'A1', start: 0, length: 4 })
    p = openPattern(openPattern(p, 'C'), 'B')
    p = addBlock(addBlock(addBlock(p, 'B'), 'C'), 'A')
    const back = leggi(JSON.parse(projectToText(p)))
    expect(back).toEqual(p)
    expect(back.pattern).toBe('B')
    expect(back.patterns.A?.sampler.pads[4].steps[8]).toBe(3)
  })

  it('aggiorna un beat della versione 5: diventa il pattern A di una canzone col solo A', () => {
    const v5 = copia(toggleStep(createProject(), 'kick', 0))
    v5.schemaVersion = 5
    delete v5.sampler
    delete v5.pattern
    delete v5.patterns
    delete v5.song
    const p = leggi(v5)
    expect(p).toMatchObject({ schemaVersion: 7, pattern: 'A', patterns: {}, song: ['A'] })
    expect(p.sampler).toEqual(createProject().sampler)
    expect(getTrack(p, 'kick').steps[0]).toBe(3)
  })

  it('ripulisce pattern, canzone e sampler rovinati', () => {
    const f = copia(setSample(createProject(), { id: 's', name: 'x', seconds: 2 }))
    f.song = ['A', 'Z', 3, 'B']
    f.pattern = 'Q'
    f.sampler.chops = [0, 1, 2] // né 8 né 16
    const p = leggi(f)
    expect(p.song).toEqual(['A', 'B'])
    expect(p.pattern).toBe('A')
    expect(p.sampler.sound).toBe('')
    expect(p.sampler.pads).toEqual([])
    const g = copia(setSample(createProject(), { id: 's', name: 'x', seconds: 2 }))
    g.sampler.chops[3] = 99
    g.sampler.pads[1] = { steps: [1] }
    g.song = []
    const q = leggi(g)
    expect(q.sampler.chops[7]).toBe(2)
    expect(q.sampler.pads[1].steps.every((s) => s === 0)).toBe(true)
    expect(q.song).toEqual(['A'])
  })

  it('un pattern rovinato torna vuoto, il beat si apre lo stesso', () => {
    const f = copia(openPattern(toggleStep(openPattern(createProject(), 'B'), 'snare', 4), 'A'))
    f.patterns.B.drums = 'rotto'
    const p = leggi(f)
    expect(p.patterns.B).toBeUndefined()
    expect(getTrack(p, 'kick')).toBeDefined()
  })
})
