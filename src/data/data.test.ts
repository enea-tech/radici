import { describe, expect, it } from 'vitest'
import { noteToMidi, SCALE_IDS } from '../core/music'
import { applyProgression, bassFromChords, progressionChords } from '../core/parts'
import {
  applyGroove,
  BPM_MAX,
  BPM_MIN,
  createProject,
  DEFAULT_KIT_ID,
  DEFAULT_RHYTHM,
  DEFAULT_SOUNDS,
  INSTRUMENT_IDS,
  INSTRUMENT_SOUNDS,
  SETTING_LIMITS,
  TRACK_IDS,
  type NumericSetting,
} from '../core/project'
import { GROOVES, START_GROOVE_ID } from './grooves'
import { findKit, KITS } from './kits'
import { BASS_LINES, CHORD_RHYTHMS, findRhythm, PROGRESSIONS } from './parts'
import { CATALOG, findInstrument, INSTRUMENT_NAMES, INSTRUMENTS, SOUND_FAMILIES, SOUND_IDS, SOUNDS, soundsIn, TRACK_NAMES } from './sounds'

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

// Solo i nomi dei campioni degli strumenti (non li carica)
const strumenti = Object.keys(import.meta.glob('../../public/samples/strumenti/*/*.mp3')).map((p) => p.split('/').slice(-2).join('/'))

describe('strumenti', () => {
  it('ogni strumento ha un synth o dei campioni che esistono, e ogni campione è usato', () => {
    for (const i of INSTRUMENTS) {
      expect(Boolean(i.synth) !== Boolean(i.samples), i.id).toBe(true)
      for (const f of i.samples?.files ?? []) {
        expect(strumenti, i.id).toContain(`${i.samples!.folder}/${f}.mp3`)
        expect(noteToMidi(f.replace('s', '#')), f).not.toBeNull()
      }
    }
    const usati = INSTRUMENTS.flatMap((i) => (i.samples ? i.samples.files.map((f) => `${i.samples!.folder}/${f}.mp3`) : []))
    for (const f of strumenti) expect(usati).toContain(f)
  })

  it('il suono di partenza di ogni strumento esiste, gli id non si ripetono neanche coi suoni della batteria', () => {
    for (const id of INSTRUMENT_IDS) {
      expect(INSTRUMENT_NAMES[id]).toBeTruthy()
      expect(findInstrument(INSTRUMENT_SOUNDS[id])?.track, id).toBe(id)
    }
    const ids = [...INSTRUMENTS.map((i) => i.id), ...SOUNDS.map((s) => s.id)]
    expect(new Set(ids).size).toBe(ids.length)
    expect(CATALOG.bass.size + CATALOG.chords.size + CATALOG.lead.size).toBe(INSTRUMENTS.length)
  })
})

describe('ritmi, giri e linee di basso', () => {
  it('ritmi degli accordi: 16 step di x - . e il ritmo di partenza esiste', () => {
    for (const r of CHORD_RHYTHMS) {
      expect(r.pattern, r.id).toMatch(/^[x.-]{16}$/)
      expect(r.pattern[0] === '-' || r.pattern[8] === '-', r.id).toBe(false)
    }
    expect(CATALOG.rhythms.has(DEFAULT_RHYTHM)).toBe(true)
    expect(findRhythm('inesistente').id).toBe(CHORD_RHYTHMS[0].id)
  })

  it.each(PROGRESSIONS)('giro $id: gradi validi, ritmo esistente, accordi in ogni scala dichiarata', (g) => {
    expect(CATALOG.rhythms.has(g.rhythm)).toBe(true)
    for (const scale of g.scales) {
      const p = applyProgression(createProject(), g)
      expect(progressionChords(g, { root: 'A', scale }).every((c) => c.length > 0)).toBe(true)
      expect(p.chords.slots.every((c) => c !== null)).toBe(true)
    }
  })

  it('ogni scala ha almeno due giri', () => {
    for (const scale of SCALE_IDS) expect(PROGRESSIONS.filter((g) => g.scales.includes(scale)).length, scale).toBeGreaterThanOrEqual(2)
  })

  it.each(BASS_LINES)('linea $id: 16 step, nessuna nota a cavallo di metà battuta', (l) => {
    expect(l.pattern).toMatch(/^[R358.-]{16}$/)
    expect(l.pattern[0]).not.toBe('-')
    expect(l.pattern[8]).not.toBe('-')
    expect(bassFromChords(createProject(), l).bass.notes.length).toBeGreaterThan(0)
  })
})
