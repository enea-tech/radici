import { describe, expect, it } from 'vitest'
import { createProject } from '../core/project'
import { projectToText } from '../core/projectFile'
import { readProjectFile, safeFileName } from './files'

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
    await expect(readProjectFile(new File(['x'.repeat(1_000_001)], 'x.json'))).rejects.toThrow('troppo grande')
  })
})
