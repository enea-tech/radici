// I file fuori dall'app: scaricare il progetto o il WAV e riaprire un progetto dal computer o dal telefono.
import type { Project } from '../core/project'
import { parseProject, ProjectFileError, projectToText } from '../core/projectFile'
import { SOUND_IDS } from '../data/sounds'

/** Nome di file sicuro su Windows, Mac e iPhone: niente / \ : * ? " < > | */
export function safeFileName(name: string): string {
  // oxlint-disable-next-line no-control-regex
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)
  return clean.replace(/^\.+/, '') || 'beat'
}

export type SaveResult = 'salvato' | 'annullato'

interface SavePickerWindow {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<{ createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }> }>
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

/**
 * Salva un file nel modo migliore che il browser permette:
 * Chrome ed Edge sul computer fanno scegliere cartella e nome, iPhone e Android aprono Condividi,
 * gli altri lo mettono in Download. Va chiamata subito dopo un tocco (i browser lo pretendono).
 */
export async function saveFile(blob: Blob, fileName: string, description: string): Promise<SaveResult> {
  const picker = (window as SavePickerWindow).showSaveFilePicker
  if (picker) {
    try {
      const extension = fileName.slice(fileName.lastIndexOf('.'))
      const handle = await picker({ suggestedName: fileName, types: [{ description, accept: { [blob.type]: [extension] } }] })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return 'salvato'
    } catch (error) {
      if (isAbort(error)) return 'annullato'
      // il selettore può fallire (cartella protetta): si passa al download normale
    }
  }

  const file = new File([blob], fileName, { type: blob.type })
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName })
      return 'salvato'
    } catch (error) {
      if (isAbort(error)) return 'annullato'
      throw error
    }
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // il browser ha già preso il file: il collegamento temporaneo si può liberare dopo un attimo
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'salvato'
}

export const projectBlob = (project: Project) => new Blob([projectToText(project)], { type: 'application/json' })

const MAX_FILE_BYTES = 1_000_000 // un beat pesa pochi KB: un file enorme non è un beat

/** Legge un file scelto dall'utente e lo controlla campo per campo */
export async function readProjectFile(file: File): Promise<Project> {
  if (file.size > MAX_FILE_BYTES) throw new ProjectFileError('Il file è troppo grande per essere un beat di Radici.')
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new ProjectFileError('Questo file non è un beat di Radici.')
  }
  return parseProject(data, SOUND_IDS)
}
