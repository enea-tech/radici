import { describe, expect, it } from 'vitest'
import { applyGroove, BPM_MAX, BPM_MIN, createProject, DEFAULT_KIT_ID, DEFAULT_SOUNDS, SETTING_LIMITS, TRACK_IDS, type NumericSetting } from '../core/project'
import { GROOVES, START_GROOVE_ID } from './grooves'
import { findKit, KITS } from './kits'
import { SOUND_FAMILIES, SOUND_IDS, SOUNDS, soundsIn, TRACK_NAMES } from './sounds'

// Solo i nomi dei file presenti in public/samples/tr808 (non li carica)
const samples = Object.keys(import.meta.glob('../../public/samples/tr808/*.m4a')).map((p) => p.split('/').pop())

describe('suoni', () => {
  it('ogni campione esiste davvero e ogni suono ha un campione o un synth', () => {
    for (const s of SOUNDS) {
      expect(Boolean(s.file) !== Boolean(s.synth), s.id).toBe(true)
      if (s.file) expect(samples, s.id).toContain(s.file)
    }
    // e nessun file nella cartella resta inutilizzato
    for (const f of samples) expect(SOUNDS.map((s) => s.file)).toContain(f)
  })

  it('id unici, ogni famiglia ha suoni, ogni traccia ha un nome e un suono di base che esiste', () => {
    expect(SOUND_IDS.size).toBe(SOUNDS.length)
    for (const f of SOUND_FAMILIES) expect(soundsIn(f.id).length, f.id).toBeGreaterThan(0)
    for (const id of TRACK_IDS) {
      expect(TRACK_NAMES[id]).toBeTruthy()
      expect(SOUND_IDS.has(DEFAULT_SOUNDS[id]), id).toBe(true)
    }
  })
})

describe('kit', () => {
  it('ci sono i kit di base e dei generi, con id unici', () => {
    const ids = KITS.map((k) => k.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of [DEFAULT_KIT_ID, 'roots', 'dancehall', 'dembow', 'boom-bap', 'trap', 'mediterraneo']) expect(ids).toContain(id)
    expect(findKit('inesistente').id).toBe(DEFAULT_KIT_ID)
  })

  it.each(KITS)('$name: suoni esistenti e manopole nei limiti', (k) => {
    for (const id of TRACK_IDS) expect(SOUND_IDS.has(k.sounds[id]), `${k.id} ${id}`).toBe(true)
    for (const settings of Object.values(k.settings ?? {})) {
      for (const [key, v] of Object.entries(settings)) {
        const limit = SETTING_LIMITS[key as NumericSetting]
        if (!limit) continue
        expect(v as number).toBeGreaterThanOrEqual(limit.min)
        expect(v as number).toBeLessThanOrEqual(limit.max)
      }
    }
  })
})

describe('groove pronti', () => {
  it('ci sono almeno one drop, dancehall, dembow e trap', () => {
    const ids = GROOVES.map((g) => g.id)
    for (const id of ['one-drop', 'dancehall', 'dembow', 'trap']) expect(ids).toContain(id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(START_GROOVE_ID)
  })

  it.each(GROOVES)('$name: griglie valide, BPM e swing nel range, kit esistente', (g) => {
    expect(g.bpm).toBeGreaterThanOrEqual(BPM_MIN)
    expect(g.bpm).toBeLessThanOrEqual(BPM_MAX)
    expect(g.swing).toBeGreaterThanOrEqual(0)
    expect(g.swing).toBeLessThanOrEqual(100)
    expect(g.description.length).toBeGreaterThan(20)
    expect(KITS).toContain(g.kit)
    const p = applyGroove(createProject(), g)
    expect(p.bpm).toBe(g.bpm)
    expect(p.kit).toBe(g.kit.id)
    expect(p.drums.tracks.some((t) => t.steps.some((v) => v > 0))).toBe(true)
  })

  it('il groove di partenza è a 90 BPM', () => {
    expect(GROOVES.find((g) => g.id === START_GROOVE_ID)?.bpm).toBe(90)
  })
})
