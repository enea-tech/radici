import { describe, expect, it } from 'vitest'
import { applyGroove, BPM_MAX, BPM_MIN, createProject, DEFAULT_SOUNDS, TRACK_IDS, type TrackId } from '../core/project'
import { GROOVES, START_GROOVE_ID } from './grooves'
import { SOUNDS, soundsFor, TRACK_NAMES } from './sounds'

// Solo i nomi dei file presenti in public/samples/tr808 (non li carica)
const samples = Object.keys(import.meta.glob('../../public/samples/tr808/*.m4a')).map((p) => p.split('/').pop())

describe('suoni', () => {
  it('ogni campione esiste davvero e ogni suono ha un campione o un synth', () => {
    for (const s of SOUNDS) {
      expect(Boolean(s.file) !== Boolean(s.synth), s.id).toBe(true)
      if (s.file) expect(samples, s.id).toContain(s.file)
    }
  })

  it('id unici, ogni traccia ha almeno un suono e un nome', () => {
    expect(new Set(SOUNDS.map((s) => s.id)).size).toBe(SOUNDS.length)
    for (const id of TRACK_IDS) {
      expect(soundsFor(id).length, id).toBeGreaterThan(0)
      expect(TRACK_NAMES[id]).toBeTruthy()
    }
  })

  it('il suono di base di ogni traccia appartiene a quella traccia', () => {
    for (const id of TRACK_IDS) expect(soundsFor(id).map((s) => s.id)).toContain(DEFAULT_SOUNDS[id])
  })
})

describe('groove pronti', () => {
  it('ci sono almeno one drop, dancehall, dembow e trap', () => {
    const ids = GROOVES.map((g) => g.id)
    for (const id of ['one-drop', 'dancehall', 'dembow', 'trap']) expect(ids).toContain(id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(START_GROOVE_ID)
  })

  it.each(GROOVES)('$name: griglie valide, BPM e swing nel range, suoni giusti', (g) => {
    expect(g.bpm).toBeGreaterThanOrEqual(BPM_MIN)
    expect(g.bpm).toBeLessThanOrEqual(BPM_MAX)
    expect(g.swing).toBeGreaterThanOrEqual(0)
    expect(g.swing).toBeLessThanOrEqual(100)
    expect(g.description.length).toBeGreaterThan(20)
    for (const [track, sound] of Object.entries(g.sounds ?? {})) {
      expect(soundsFor(track as TrackId).map((s) => s.id)).toContain(sound)
    }
    const p = applyGroove(createProject(), g)
    expect(p.bpm).toBe(g.bpm)
    expect(p.drums.tracks.some((t) => t.steps.some((v) => v > 0))).toBe(true)
  })

  it('il groove di partenza è a 90 BPM', () => {
    expect(GROOVES.find((g) => g.id === START_GROOVE_ID)?.bpm).toBe(90)
  })
})
