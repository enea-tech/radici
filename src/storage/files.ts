// I file fuori dall'app: scaricare il progetto o il WAV e riaprire un progetto dal computer o dal telefono.
import type { Project } from '../core/project'
import { parseProject, ProjectFileError, projectToText } from '../core/projectFile'
import { usedSamples } from '../core/song'
import { CATALOG } from '../data/sounds'
import { getSample, putSample } from './db'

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
      // iOS rifiuta Condividi se dal tocco è passato troppo tempo (un file grosso da preparare): si scarica e basta
      if (!(error instanceof DOMException && error.name === 'NotAllowedError')) throw error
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

/** I byte di un file in testo base64 (lettere e numeri), a pezzi: un pezzo solo troppo grande blocca il browser */
export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export function fromBase64(text: string): ArrayBuffer {
  const bin = atob(text)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

/** Il file del beat: il progetto e, nella sezione samples, i suoni del sampler che usa. Così si riapre completo su un altro telefono */
export async function projectBlob(project: Project): Promise<Blob> {
  const samples: Record<string, { name: string; type: string; data: string }> = {}
  for (const id of usedSamples(project)) {
    const s = await getSample(id)
    if (s) samples[id] = { name: s.name, type: s.type, data: toBase64(s.data) }
  }
  const text = Object.keys(samples).length ? JSON.stringify({ ...project, samples }, null, 2) : projectToText(project)
  return new Blob([text], { type: 'application/json' })
}

// un beat pesa pochi KB, ma con i suoni del sampler dentro (al massimo 20 MB l'uno) cresce
const MAX_FILE_BYTES = 120_000_000

/** I suoni dentro il file tornano nel magazzino dell'app; uno rovinato si salta, il beat si apre lo stesso */
async function storeSamples(raw: unknown, project: Project) {
  if (typeof raw !== 'object' || raw === null) return
  // solo i suoni che il beat usa davvero: il magazzino non si riempie di roba estranea
  const used = new Set(usedSamples(project))
  for (const [id, s] of Object.entries(raw as Record<string, unknown>)) {
    if (!used.has(id)) continue
    const v = s as { name?: unknown; type?: unknown; data?: unknown }
    if (typeof v?.data !== 'string' || id.length > 100) continue
    try {
      const name = typeof v.name === 'string' ? v.name.slice(0, 60) : 'Suono'
      await putSample({ id, name, type: typeof v.type === 'string' ? v.type : '', data: fromBase64(v.data) })
    } catch (error) {
      console.warn('Suono del file non salvato:', id, error)
    }
  }
}

/** Legge un file scelto dall'utente e lo controlla campo per campo */
export async function readProjectFile(file: File): Promise<Project> {
  if (file.size > MAX_FILE_BYTES) throw new ProjectFileError('Il file è troppo grande per essere un beat di Radici.')
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new ProjectFileError('Questo file non è un beat di Radici.')
  }
  const project = parseProject(data, CATALOG)
  await storeSamples((data as { samples?: unknown }).samples, project)
  return project
}
