import { describe, expect, it } from 'vitest'
import {
  attackSeconds,
  compressorSettings,
  cutoffHz,
  driveShape,
  echoFeedback,
  echoSeconds,
  filterQ,
  handFilter,
  lengthSeconds,
  meterHeight,
  softClip,
  releaseSeconds,
  sendGain,
  sixteenthSeconds,
} from './soundMath'

describe('manopole → valori del suono', () => {
  it('lunghezza: 100 suona tutto, sotto cresce da 20 ms a quasi 2 s', () => {
    expect(lengthSeconds(100)).toBeNull()
    expect(lengthSeconds(0)).toBeCloseTo(0.02)
    expect(lengthSeconds(50)!).toBeGreaterThan(lengthSeconds(20)!)
    expect(lengthSeconds(99)!).toBeLessThan(2)
  })

  it('attacco 0 è immediato; rilascio di partenza ≈ 40 ms', () => {
    expect(attackSeconds(0)).toBe(0)
    expect(attackSeconds(100)).toBeCloseTo(0.5)
    expect(releaseSeconds(25)).toBeCloseTo(0.038, 2)
    expect(releaseSeconds(100)).toBeCloseTo(2)
  })

  it('tono: da 40 Hz a 18 kHz; risonanza da piatta a forte', () => {
    expect(cutoffHz(0)).toBeCloseTo(40)
    expect(cutoffHz(100)).toBeCloseTo(18000)
    expect(cutoffHz(50)).toBeGreaterThan(500)
    expect(filterQ(0)).toBeCloseTo(0.7)
    expect(filterQ(100)).toBeCloseTo(12)
  })

  it('mandate: 0 è silenzio, 100 è pieno', () => {
    expect(sendGain(0)).toBe(0)
    expect(sendGain(100)).toBe(1)
    expect(sendGain(50)).toBeCloseTo(0.25)
  })

  it('spinta: a 0 il segnale passa uguale, il picco resta 1, i piani salgono', () => {
    expect(driveShape(0)(0.3)).toBe(0.3)
    expect(driveShape(100)(1)).toBeCloseTo(1)
    expect(driveShape(100)(-1)).toBeCloseTo(-1)
    expect(driveShape(60)(0.2)).toBeGreaterThan(0.2)
  })

  it('tempi a 120 BPM: sedicesimo 125 ms, eco su un ottavo puntato 375 ms', () => {
    expect(sixteenthSeconds(120)).toBeCloseTo(0.125)
    expect(echoSeconds(120)).toBeCloseTo(0.375)
  })
})

describe('mix ed effetti dub', () => {
  it('eco a 120 BPM per ogni tempo: quarto 0,5 s, ottavo puntato 0,375, ottavo 0,25, terzina 0,167', () => {
    expect(echoSeconds(120, '4n')).toBeCloseTo(0.5)
    expect(echoSeconds(120, '8n.')).toBeCloseTo(0.375)
    expect(echoSeconds(120, '8n')).toBeCloseTo(0.25)
    expect(echoSeconds(120, '8t')).toBeCloseTo(1 / 6)
  })

  it('le ripetizioni non arrivano mai a 1: l’eco non esplode', () => {
    expect(echoFeedback(0)).toBe(0)
    expect(echoFeedback(37)).toBeCloseTo(0.35, 2) // come prima della Fase 4
    expect(echoFeedback(100)).toBeCloseTo(0.95)
    expect(echoFeedback(500)).toBeCloseTo(0.95)
  })

  it('compressore a 0 spento, poi sempre più forte', () => {
    expect(compressorSettings(0)).toEqual({ threshold: -0, ratio: 1, makeupDb: 0 })
    const meta = compressorSettings(50)
    const tutto = compressorSettings(100)
    expect(tutto.threshold).toBeLessThan(meta.threshold)
    expect(tutto.ratio).toBeGreaterThan(meta.ratio)
    expect(tutto.makeupDb).toBeGreaterThan(meta.makeupDb)
    expect(tutto.makeupDb).toBeLessThan(12)
  })

  it('filtro a mano: al centro piatto, a sinistra chiude gli alti, a destra apre i bassi, sempre nella stessa direzione', () => {
    expect(handFilter(0)).toEqual({ lowpass: 20000, highpass: 20, q: 0.7 })
    expect(handFilter(2)).toEqual(handFilter(0)) // un dito che trema vicino al centro non cambia niente
    let basso = 20001
    let alto = 19
    for (let x = 5; x <= 100; x += 5) {
      expect(handFilter(-x).lowpass).toBeLessThan(basso)
      expect(handFilter(-x).highpass).toBe(20)
      expect(handFilter(x).highpass).toBeGreaterThan(alto)
      expect(handFilter(x).lowpass).toBe(20000)
      basso = handFilter(-x).lowpass
      alto = handFilter(x).highpass
    }
    expect(handFilter(-100).lowpass).toBeCloseTo(150)
    expect(handFilter(100).highpass).toBeCloseTo(4000)
  })

  it('VU: silenzio vuoto, 0 dB pieno', () => {
    expect(softClip(0.5)).toBe(0.5) // sotto la soglia non tocca niente
    expect(softClip(-0.9)).toBe(-0.9)
    expect(softClip(1)).toBeLessThan(0.98) // il picco più alto resta sotto il massimo del WAV
    expect(softClip(1)).toBeGreaterThan(softClip(0.95))
    expect(softClip(-1)).toBe(-softClip(1))
    expect(meterHeight(-Infinity)).toBe(0)
    expect(meterHeight(-60)).toBe(0)
    expect(meterHeight(-24)).toBeCloseTo(0.5)
    expect(meterHeight(3)).toBe(1)
  })
})
