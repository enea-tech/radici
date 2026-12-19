import { describe, expect, it } from 'vitest'
import { createProject, DEFAULT_SOUNDS, getTrack, setRoll, setSoundSetting, setTrackSound, toggleStep } from './project'
import { parseProject, ProjectFileError, projectToText } from './projectFile'

const suoni = new Set([...Object.values(DEFAULT_SOUNDS), '808-kick-lunga', 'darbuka'])
const leggi = (data: unknown) => parseProject(data, suoni)
const copia = (data: unknown) => JSON.parse(JSON.stringify(data))

describe('parseProject', () => {
  it('rilegge un beat salvato identico', () => {
    let p = setSoundSetting(toggleStep(createProject(), 'kick', 0), 'kick', 'drive', 40)
    p = setTrackSound(setRoll(p, 'snare', 3, 3), 'perc', 'darbuka')
    expect(leggi(JSON.parse(projectToText(p)))).toEqual(p)
  })

  it('aggiorna un beat della versione 1: manopole neutre e kit di base', () => {
    const v1 = copia(createProject())
    v1.schemaVersion = 1
    delete v1.kit
    for (const t of v1.drums.tracks) delete t.settings
    v1.drums.tracks[0].steps[0] = 3
    const p = leggi(v1)
    expect(p.schemaVersion).toBe(2)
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
    [{ ...copia(createProject()), schemaVersion: 3 }, 'versione più nuova'],
  ])('rifiuta con un messaggio chiaro: %j', (data, messaggio) => {
    expect(() => leggi(data)).toThrow(ProjectFileError)
    expect(() => leggi(data)).toThrow(messaggio)
  })

  it('rifiuta una griglia della lunghezza sbagliata dicendo quale traccia', () => {
    const f = copia(createProject())
    f.drums.tracks[1].steps = [3, 0, 0]
    expect(() => leggi(f)).toThrow('la traccia snare non ha 16 step')
  })
})
