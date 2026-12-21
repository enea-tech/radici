import { describe, expect, it } from 'vitest'
import { createProject } from '../core/project'
import { projectToText } from '../core/projectFile'
import { fromBase64, readProjectFile, safeFileName, toBase64 } from './files'

describe('safeFileName', () => {
  it('toglie i caratteri vietati e gli spazi in più', () => {
    expect(safeFileName('  Sole: mare / vento?  ')).toBe('Sole mare vento')
    expect(safeFileName('a<b>c|d"e*f\\g')).toBe('abcdefg')
  })

  it('un nome vuoto, di soli punti o troppo lungo diventa un nome valido', () => {
    expect(safeFileName('???')).toBe('beat')
    expect(safeFileName('...nascosto')).toBe('nascosto')
    expect(safeFileName('x'.repeat(100))).toHaveLength(60)
  })
})

describe('readProjectFile', () => {
  it('riapre un file scaricato', async () => {
    const p = createProject()
    expect(await readProjectFile(new File([projectToText(p)], 'beat.json'))).toEqual(p)
  })

  it('rifiuta un file che non è JSON o è troppo grande', async () => {
    await expect(readProjectFile(new File(['ciao'], 'x.json'))).rejects.toThrow('non è un beat di Radici')
    const enorme = Object.defineProperty(new File(['x'], 'x.json'), 'size', { value: 120_000_001 })
    await expect(readProjectFile(enorme)).rejects.toThrow('troppo grande')
  })
})

describe('base64', () => {
  it('i byte dei suoni tornano identici, anche oltre un pezzo da 32 KB', () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) % 256)
    const text = toBase64(bytes.buffer)
    expect(text).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(new Uint8Array(fromBase64(text))).toEqual(bytes)
  })
})
