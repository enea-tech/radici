import { describe, expect, it } from 'vitest'
import { setSample } from './chop'
import { addNote, setBars } from './parts'
import { applyKit, createProject, getTrack, setSoundSetting, setTrackSound, setTrackVolume, toggleMute, toggleStep, type Kit } from './project'
import {
  addBlock,
  blockAt,
  clearPattern,
  copyPattern,
  hasNotes,
  moveBlock,
  openPattern,
  patternContent,
  patternView,
  removeBlock,
  songSteps,
} from './song'

const dancehall: Kit = {
  id: 'dh',
  name: 'Dancehall',
  style: 'x',
  sounds: { kick: 'a', snare: 'b', rimshot: 'c', clap: 'd', closedHat: 'e', openHat: 'f', shaker: 'g', perc: 'h' },
}

describe('pattern', () => {
  it('passando da A a B e ritorno non si perde niente', () => {
    const a = addNote(toggleStep(createProject(), 'kick', 0), { pitch: 'A1', start: 0, length: 4 })
    const b = openPattern(a, 'B')
    expect(b.pattern).toBe('B')
    expect(getTrack(b, 'kick').steps[0]).toBe(0)
    expect(b.bass.notes).toEqual([])
    const b2 = applyKit(toggleStep(b, 'snare', 4), dancehall)
    const back = openPattern(b2, 'A')
    expect(getTrack(back, 'kick').steps[0]).toBe(3)
    expect(getTrack(back, 'snare').steps[4]).toBe(0)
    expect(back.kit).toBe(a.kit)
    expect(back.patterns.A).toBeUndefined() // il pattern aperto non sta tra quelli a riposo
    const again = openPattern(back, 'B')
    expect(getTrack(again, 'snare').steps[4]).toBe(3)
    expect(getTrack(again, 'kick').sound).toBe('a')
  })

  it('volume, mute e solo valgono per tutta la canzone; suoni e manopole per pattern', () => {
    let p = setTrackVolume(toggleMute(createProject(), 'snare'), 'kick', 0.3)
    p = setSoundSetting(setTrackSound(p, 'bass', '808-glide'), 'bass', 'drive', 50)
    const b = openPattern(p, 'B')
    expect(getTrack(b, 'kick').volume).toBe(0.3)
    expect(getTrack(b, 'snare').mute).toBe(true)
    // un pattern nuovo parte con i suoni del pattern A
    expect(b.bass.sound).toBe('808-glide')
    const b2 = setTrackSound(toggleMute(b, 'snare'), 'bass', 'basso-reggae')
    const a = openPattern(b2, 'A')
    expect(getTrack(a, 'snare').mute).toBe(false)
    expect(a.bass.sound).toBe('808-glide')
  })

  it('patternView suona un pattern senza aprirlo, sempre con lo stesso oggetto', () => {
    const p = copyPattern(toggleStep(createProject(), 'kick', 2), 'C')
    const v = patternView(p, 'C')
    expect(getTrack(v, 'kick').steps[2]).toBe(3)
    expect(patternView(p, 'C')).toBe(v)
    expect(patternView(p, 'A')).toBe(p)
    expect(getTrack(patternView(p, 'D'), 'kick').steps[2]).toBe(0)
  })

  it('copia e svuota', () => {
    const p = addNote(setBars(toggleStep(createProject(), 'kick', 0), 2), { pitch: 'A1', start: 20, length: 2 })
    const copied = copyPattern(p, 'B')
    expect(hasNotes(patternContent(copied, 'B'))).toBe(true)
    expect(patternContent(copied, 'B').bars).toBe(2)
    const cleared = clearPattern(p)
    expect(hasNotes(patternContent(cleared, 'A'))).toBe(false)
    expect(cleared.bars).toBe(2)
    expect(cleared.chords.slots).toEqual([null, null, null, null])
  })

  it('svuota anche i pad del sampler, che tengono il suono', () => {
    const p = toggleStep(setSample(createProject(), { id: 's1', name: 'voce', seconds: 4 }), 2, 0)
    expect(hasNotes(patternContent(p, 'A'))).toBe(true)
    const c = clearPattern(p)
    expect(c.sampler.sound).toBe('s1')
    expect(c.sampler.pads).toHaveLength(8)
    expect(hasNotes(patternContent(c, 'A'))).toBe(false)
  })
})

describe('canzone', () => {
  it('aggiunge, sposta e toglie i blocchi; l’ultimo resta', () => {
    let p = addBlock(addBlock(createProject(), 'B'), 'C')
    expect(p.song).toEqual(['A', 'B', 'C'])
    p = moveBlock(p, 2, -1)
    expect(p.song).toEqual(['A', 'C', 'B'])
    expect(moveBlock(p, 0, -1)).toBe(p)
    p = removeBlock(removeBlock(p, 0), 0)
    expect(p.song).toEqual(['B'])
    expect(removeBlock(p, 0)).toBe(p)
  })

  it('al massimo 32 blocchi', () => {
    let p = createProject()
    for (let i = 0; i < 40; i++) p = addBlock(p, 'A')
    expect(p.song).toHaveLength(32)
  })

  it('blockAt trova il blocco e lo step dentro, e alla fine ricomincia', () => {
    // A = 2 battute, B = 1 battuta: A A B = 32 + 32 + 16 step
    let p = setBars(createProject(), 2)
    p = openPattern(setBars(openPattern(p, 'B'), 1), 'A')
    p = addBlock(addBlock(p, 'A'), 'B')
    expect(songSteps(p)).toBe(80)
    expect(blockAt(p, 0)).toMatchObject({ index: 0, id: 'A', local: 0 })
    expect(blockAt(p, 33)).toMatchObject({ index: 1, id: 'A', local: 1 })
    expect(blockAt(p, 70)).toMatchObject({ index: 2, id: 'B', local: 6, start: 64 })
    expect(blockAt(p, 81)).toMatchObject({ index: 0, local: 1 })
  })
})
