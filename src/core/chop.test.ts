import { describe, expect, it } from 'vitest'
import { chopEnd, equalChops, moveChop, onsetChops, setChops, setSample } from './chop'
import { createProject, setVelocity } from './project'

/** un segnale finto: silenzio con colpi che si spengono, nei punti dati (secondi) */
function colpi(at: number[], seconds: number, rate = 8000) {
  const s = new Float32Array(Math.round(seconds * rate))
  for (const t of at) {
    const start = Math.round(t * rate)
    for (let i = 0; i < rate * 0.15 && start + i < s.length; i++) s[start + i] += Math.sin(i * 0.3) * Math.exp(-i / (rate * 0.03))
  }
  return s
}

describe('tagli del sampler', () => {
  it('parti uguali', () => {
    expect(equalChops(4, 8)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])
  })

  it('sui colpi trova gli attacchi', () => {
    const at = [0.1, 0.62, 1.05, 1.8]
    const found = onsetChops(colpi(at, 2.2), 8000, 4)
    expect(found).toHaveLength(4)
    found.forEach((f, i) => expect(Math.abs(f - at[i])).toBeLessThan(0.02))
  })

  it('con meno colpi dei pad divide i pezzi più lunghi', () => {
    const found = onsetChops(colpi([0.2, 1.2], 2), 8000, 4)
    expect(found).toHaveLength(4)
    expect(found).toEqual([...found].sort((a, b) => a - b))
    expect(Math.abs(found[0] - 0.2)).toBeLessThan(0.02)
  })

  it('un suono muto si taglia lo stesso', () => {
    expect(onsetChops(new Float32Array(8000), 8000, 8)).toHaveLength(8)
  })

  it('mettere un suono taglia in 8 e tiene il ritmo dei pad', () => {
    let p = setSample(createProject(), { id: 'a', name: 'voce', seconds: 2 })
    expect(p.sampler.chops).toHaveLength(8)
    expect(p.sampler.pads).toHaveLength(8)
    p = setVelocity(p, 3, 5, 2)
    p = setSample(p, { id: 'b', name: 'chitarra', seconds: 4 })
    expect(p.sampler.sound).toBe('b')
    expect(p.sampler.pads[3].steps[5]).toBe(2)
    expect(chopEnd(p.sampler, 7)).toBe(4)
  })

  it('16 pezzi aggiungono pad vuoti, 8 li riportano', () => {
    let p = setSample(createProject(), { id: 'a', name: 'x', seconds: 2 })
    p = setChops(setVelocity(p, 0, 0, 3), equalChops(2, 16))
    expect(p.sampler.pads).toHaveLength(16)
    expect(p.sampler.pads[0].steps[0]).toBe(3)
    expect(setChops(p, [0, 1, 2])).toBe(p) // solo 8 o 16
  })

  it('spostare un taglio non scavalca i vicini', () => {
    const p = setSample(createProject(), { id: 'a', name: 'x', seconds: 4 })
    expect(moveChop(p, 2, 1.2).sampler.chops[2]).toBe(1.2)
    expect(moveChop(p, 2, 0.1).sampler.chops[2]).toBe(0.51)
    expect(moveChop(p, 2, 9).sampler.chops[2]).toBe(1.49)
    expect(moveChop(p, 0, -1).sampler.chops[0]).toBe(0)
  })
})
