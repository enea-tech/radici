import { describe, expect, it } from 'vitest'
import { channelName, soundLabel } from '../data/sounds'
import { describeChanges } from './differenze'
import { addNote, applyProgression, setScale } from './parts'
import { createProject, setBpm, setNote, setSoundSetting, setTrackSound, toggleStep, type Project } from './project'
import { addBlock, openPattern } from './song'

const nomi = { canale: channelName, suono: soundLabel }
const diff = (a: Project, b: Project) => describeChanges(a, b, nomi)

describe('cosa cambia tra due versioni', () => {
  it('due beat uguali: nessuna riga; nome e nota non contano', () => {
    const p = toggleStep(createProject(), 'kick', 0)
    expect(diff(p, { ...setNote(p, 'altro'), name: 'Altro nome' })).toEqual([])
  })

  it('velocità, colpi, note, accordi in Do Re Mi, suoni e manopole', () => {
    const a = toggleStep(createProject(), 'kick', 0)
    let b = toggleStep(toggleStep(setBpm(a, 95), 'kick', 4), 'kick', 8)
    b = addNote(b, { pitch: 'A2', start: 0, length: 4 })
    b = applyProgression(b, { id: 'x', style: 'x', scales: ['minore'], degrees: '1 4', rhythm: 'skank' })
    b = setSoundSetting(setTrackSound(b, 'snare', '808-clap'), 'snare', 'tone', 70)
    expect(diff(a, b)).toEqual([
      'Velocità: 90 → 95 BPM',
      'Pattern A, Kick: 1 → 3 colpi',
      'Pattern A, Basso: 0 → 1 note',
      'Pattern A, Accordi: – – → Lam Rem',
      expect.stringMatching(/^Pattern A, Snare: suono .+ → Clap, Tono 100 → 70$/),
    ])
  })

  it('un pattern nuovo e la canzone', () => {
    const a = createProject()
    const b = openPattern(toggleStep(openPattern(addBlock(a, 'B'), 'B'), 'snare', 4), 'A')
    expect(diff(a, b)).toEqual(['Canzone: A → A B', 'Pattern B, Snare: 0 → 1 colpi'])
  })

  it('la tonalità si scrive in italiano', () => {
    const a = createProject()
    expect(diff(a, setScale(a, 'maggiore'))).toEqual(['Tonalità: La minore → La maggiore'])
  })
})
