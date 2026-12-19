import { describe, expect, it } from 'vitest'
import {
  attackSeconds,
  cutoffHz,
  driveShape,
  echoSeconds,
  filterQ,
  lengthSeconds,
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
