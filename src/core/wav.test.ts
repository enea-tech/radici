import { describe, expect, it } from 'vitest'
import { encodeWav } from './wav'

const testo = (view: DataView, offset: number, length: number) =>
  String.fromCharCode(...Array.from({ length }, (_, i) => view.getUint8(offset + i)))

describe('encodeWav', () => {
  it('scrive un WAV stereo a 16 bit con intestazione e misure giuste', () => {
    const sinistro = new Float32Array([0, 1, -1, 0.5])
    const destro = new Float32Array([0, -1, 1, 2]) // 2 va tagliato a 1
    const view = new DataView(encodeWav([sinistro, destro], 44100))
    expect(view.byteLength).toBe(44 + 4 * 2 * 2)
    expect(testo(view, 0, 4)).toBe('RIFF')
    expect(testo(view, 8, 4)).toBe('WAVE')
    expect(testo(view, 36, 4)).toBe('data')
    expect(view.getUint32(4, true)).toBe(view.byteLength - 8)
    expect(view.getUint16(22, true)).toBe(2)
    expect(view.getUint32(24, true)).toBe(44100)
    expect(view.getUint32(28, true)).toBe(44100 * 4)
    expect(view.getUint16(34, true)).toBe(16)
    // i canali si alternano: sinistro, destro, sinistro, destro...
    const campioni = Array.from({ length: 8 }, (_, i) => view.getInt16(44 + i * 2, true))
    expect(campioni).toEqual([0, 0, 32767, -32768, -32768, 32767, 16383, 32767])
  })

  it('un audio vuoto resta un WAV valido', () => {
    const view = new DataView(encodeWav([new Float32Array(0)], 48000))
    expect(view.byteLength).toBe(44)
    expect(view.getUint32(40, true)).toBe(0)
  })
})
