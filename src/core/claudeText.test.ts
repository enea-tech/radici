import { describe, expect, it } from 'vitest'
import { GROOVES } from '../data/grooves'
import { CATALOG } from '../data/sounds'
import { findStile } from '../data/stili'
import { parseClaudeText, parseGrid, projectToClaudeText } from './claudeText'
import { idea, IDEA_PARTS } from './idee'
import { addNote, setBars, setKeyRoot, setScale } from './parts'
import {
  applyGroove,
  createProject,
  getTrack,
  setFilterType,
  setMix,
  setNote,
  setRoll,
  setSoundSetting,
  setTrackVolume,
  toggleReverse,
  type Project,
} from './project'
import { ProjectFileError } from './projectFile'
import { addBlock, openPattern } from './song'

const groove = (id: string) => GROOVES.find((g) => g.id === id)!
const leggi = (text: string, base: Project = createProject()) => parseClaudeText(text, base, CATALOG)
const testo = (p: Project) => projectToClaudeText(p, CATALOG)

/** Un beat con tutto quello che il testo sa scrivere: 2 pattern, raffiche, glide, manopole, mix, volumi */
function beatPieno(): Project {
  let p = setScale(setKeyRoot(createProject(), 'D'), 'minore')
  p = idea(applyGroove(p, groove('trap')), findStile('trap')!, IDEA_PARTS, 5)
  p = setRoll(p, 'closedHat', 14, 3)
  p = setSoundSetting(setSoundSetting(p, 'snare', 'tone', 70), 'bass', 'low', 6)
  p = toggleReverse(setFilterType(p, 'openHat', 'highpass'), 'perc')
  p = setTrackVolume(setMix(setMix(p, 'reverb', 'molla'), 'compress', 40), 'kick', 0.5)
  p = openPattern(setBars(p, 2), 'B')
  p = idea(applyGroove(p, groove('dancehall')), findStile('dancehall')!, IDEA_PARTS, 11)
  p = addNote(p, { pitch: 'A3', start: 30, length: 2, velocity: 1, glide: true }, 'lead')
  p = openPattern(p, 'A')
  return addBlock(addBlock(p, 'B'), 'A')
}

describe('testo per Claude', () => {
  it('andata e ritorno: dal testo torna lo stesso beat (tranne nome e nota, che restano quelli dell’utente)', () => {
    const p = setNote(beatPieno(), 'più carico')
    const base = createProject()
    const { project, avvisi } = leggi(testo(p), base)
    expect(avvisi).toEqual([])
    expect(project).toEqual({ ...p, name: base.name, note: base.note })
  })

  it('scrive le griglie, le note, gli accordi e solo le manopole diverse dal normale', () => {
    let p = setSoundSetting(createProject(), 'snare', 'tone', 70)
    p = setRoll(setRoll(p, 'kick', 0, 1), 'kick', 4, 3)
    p = addNote(p, { pitch: 'A2', start: 0, length: 4, velocity: 2, glide: false })
    const t = testo(setNote(p, 'ritornello\npiù carico'))
    expect(t).toContain('kick: X . . . | X3 . . . | . . . . | . . . .')
    expect(t).toContain('note basso: 1 A2 4 medio')
    expect(t).toContain('note per claude: ritornello più carico')
    expect(t).toMatch(/suono snare: [\w-]+, tono 70\n/)
    expect(t).toContain('accordi: - -')
    expect(t).not.toContain('== Pattern B ==')
  })

  it('una riga assente lascia tutto com’è; una presente cambia solo quello', () => {
    const p = beatPieno()
    const { project } = leggi('bpm: 120\n== Pattern B ==\nkick: X . . . X . . . X . . . X . . .', p)
    expect(project.bpm).toBe(120)
    expect(project.drums).toEqual(p.drums)
    expect(project.patterns.B?.drums.find((d) => d.id === 'kick')?.steps).toEqual([3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0])
    expect(project.patterns.B?.bass).toEqual(p.patterns.B?.bass)
  })

  it('legge la risposta intera di Claude, con chiacchiere, elenchi e blocco di codice', () => {
    const risposta = [
      'Ecco il beat con il ritornello più carico: ho aggiunto un kick.',
      '```',
      '== Pattern A ==',
      '- **kick:** X . . . | . . X . | X . . . | . . . .',
      'note basso: 1 a2 4, 9 C3 4',
      'accordi: Am | dm',
      '```',
      'Fammi sapere: se vuoi lo rendo più lento.',
    ].join('\n')
    const { project, avvisi } = leggi(risposta)
    expect(avvisi).toEqual([])
    expect(getTrack(project, 'kick').steps.filter(Boolean)).toHaveLength(3)
    expect(project.bass.notes.map((n) => n.pitch)).toEqual(['A2', 'C3'])
    expect(project.chords.slots).toEqual(['Am', 'Dm'])
  })

  it('col blocco di codice le frasi fuori non contano; "Pattern a quattro battute" non è un pattern; accento staccato', () => {
    const base = createProject()
    const risposta = [
      'Accordi: Am, F, G sarebbero belli. Pattern a quattro battute? Meglio di no.',
      '```',
      'tonalita\u0300: D minore', // come arriva a volte da iPhone: la "a" e l'accento separati
      'accordi: Am | Dm',
      '```',
    ].join('\n')
    const { project, avvisi } = leggi(risposta, base)
    expect(avvisi).toEqual([])
    expect(project.key).toEqual({ root: 'D', scale: 'minore' })
    expect(project.chords.slots).toEqual(['Am', 'Dm'])
    expect(project.pattern).toBe('A')
    expect(project.patterns).toEqual(base.patterns)
  })

  it('le righe sbagliate si saltano e finiscono negli avvisi', () => {
    const base = createProject()
    const { project, avvisi } = leggi(
      ['kick: X . . . X . . . X . . . X . .', 'note basso: 1 A9 4, ciao', 'suono snare: chitarra-elettrica, tono 50', 'giro: 3'].join('\n'),
      base,
    )
    expect(getTrack(project, 'kick').steps).toEqual(getTrack(base, 'kick').steps)
    expect(getTrack(project, 'snare').sound).toBe(getTrack(base, 'snare').sound)
    expect(getTrack(project, 'snare').settings.tone).toBe(50)
    expect(avvisi.join('\n')).toMatch(/kick: 15 step invece di 16/)
    expect(avvisi.join('\n')).toMatch(/non capisco "ciao"/)
    expect(avvisi.join('\n')).toMatch(/A9 al passo 1 non entra/)
    expect(avvisi.join('\n')).toMatch(/chitarra-elettrica" non esiste/)
    expect(avvisi.join('\n')).toMatch(/giro: "3" non va/)
  })

  it('un testo senza beat dà un errore chiaro', () => {
    expect(() => leggi('Ciao! Che bel beat, mi piace molto.')).toThrow(ProjectFileError)
    expect(() => leggi('')).toThrow(/Non trovo un beat/)
  })

  it('accetta anche il JSON del file, nome e nota restano dell’utente', () => {
    const p = beatPieno()
    const base = setNote(createProject(), 'mia nota')
    const { project } = leggi('```json\n' + JSON.stringify({ ...p, name: 'Altro' }) + '\n```', base)
    expect(project).toEqual({ ...p, name: base.name, note: 'mia nota' })
    expect(() => leggi('{ "bpm": 90, ', base)).toThrow(/JSON è incompleto/)
  })

  it('allungando il giro copia le battute come l’app; note e accordi scritti li sostituiscono', () => {
    const p = addNote(createProject(), { pitch: 'A2', start: 0, length: 4 })
    const copiato = leggi('giro: 2', p).project
    expect(copiato.bass.notes.map((n) => n.start)).toEqual([0, 16])
    const scritto = leggi('note basso: 1 A2 4, 20 E2 4\ngiro: 2', p).project
    expect(scritto.bass.notes.map((n) => [n.start, n.pitch])).toEqual([
      [0, 'A2'],
      [19, 'E2'],
    ])
  })

  it('la tonalità cambia senza spostare le note; A# diventa Bb', () => {
    const p = addNote(createProject(), { pitch: 'A2', start: 0, length: 4 })
    const { project } = leggi('tonalità: a# maggiore', p)
    expect(project.key).toEqual({ root: 'Bb', scale: 'maggiore' })
    expect(project.bass.notes[0].pitch).toBe('A2')
  })

  it('volumi e mix: cambia solo quello che è davvero diverso', () => {
    const p = setTrackVolume(createProject(), 'snare', 0.734)
    const { project, avvisi } = leggi('volumi: snare 73, kick 40, chitarra 10\nmix: riverbero molla, eco 4n, volume 90', p)
    expect(getTrack(project, 'snare').volume).toBe(0.734)
    expect(getTrack(project, 'kick').volume).toBe(0.4)
    expect(project.mix).toMatchObject({ reverb: 'molla', echoTime: '4n', volume: 0.9 })
    expect(avvisi).toEqual(['volumi: non capisco "chitarra 10"'])
  })

  it('griglia: raffiche, forze, scritta attaccata', () => {
    expect(parseGrid('X3 . o x | . . . . | . . . . | . . . .')).toEqual({
      steps: [3, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      rolls: [3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    })
    expect(parseGrid('X...x...X...x...')).toMatchObject({ steps: [3, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0] })
    expect(parseGrid('X . Y')).toBe('3 step invece di 16')
  })
})
