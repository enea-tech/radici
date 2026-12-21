import { useEffect, useMemo } from 'react'
import { PATTERN_IDS, type PatternId } from '../core/project'
import { hasNotes, patternContent } from '../core/song'
import { useBeat } from '../state/useBeat'

interface Props {
  /** Segui: con la canzone che suona, il pattern aperto va dietro a quello che suona */
  segui: boolean
  /** una lettera toccata mentre suona la canzone spegne Segui, come una pagina scelta a mano */
  onScelta: () => void
  onCanzone: () => void
}

const inUnCampo = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text'))

/** La riga sotto il tamburello: i 4 pattern e la finestra Canzone */
export function PatternBar({ segui, onScelta, onCanzone }: Props) {
  const project = useBeat((s) => s.project)
  const aperto = project.pattern
  // quale pattern suona adesso: nella canzone quello del blocco, se no quello aperto
  const suona = useBeat((s) => (s.audio !== 'suona' ? null : s.songBlock >= 0 ? (s.project.song[s.songBlock] ?? null) : s.project.pattern))
  const pieno = useMemo(() => PATTERN_IDS.map((id) => hasNotes(patternContent(project, id))), [project])
  const canzone = useBeat((s) => s.playMode === 'canzone')
  const { showPattern } = useBeat.getState()

  // con Segui la pagina della canzone che suona si apre da sola
  useEffect(() => {
    if (segui && canzone && suona && suona !== useBeat.getState().project.pattern) showPattern(suona)
  }, [segui, canzone, suona, showPattern])

  function apri(id: PatternId) {
    if (canzone && suona) onScelta()
    showPattern(id)
  }

  return (
    <div className="pattern-barra">
      <div
        className="segmenti segmenti--pattern"
        role="group"
        aria-label="Pattern da modificare"
        data-tour="pattern"
        data-aiuto="Pattern A-D: sezioni del beat con note e suoni propri. Quella accesa è quella che modifichi, il puntino quella che suona."
      >
        {PATTERN_IDS.map((id, i) => (
          <button
            key={id}
            type="button"
            aria-pressed={aperto === id}
            data-suona={suona === id || undefined}
            data-vuoto={!pieno[i] || undefined}
            aria-label={`Pattern ${id}${suona === id ? ', suona adesso' : ''}${!pieno[i] ? ', vuoto' : ''}`}
            onClick={() => apri(id)}
          >
            {id}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="tasto-testo pattern-barra__canzone"
        data-acceso={canzone || undefined}
        aria-haspopup="dialog"
        aria-label={canzone ? 'Canzone, accesa' : undefined}
        data-tour="canzone"
        data-aiuto="Canzone: metti i pattern in fila (strofa, ritornello…) e suona tutto il pezzo."
        onClick={onCanzone}
      >
        Canzone
      </button>
    </div>
  )
}

/** ↶ e ↷; sul computer anche Ctrl+Z, Ctrl+Maiuscolo+Z e Ctrl+Y (Cmd sul Mac) */
export function AnnullaRipeti() {
  const indietro = useBeat((s) => s.history.past.length > 0)
  const avanti = useBeat((s) => s.history.future.length > 0)
  const { undo, redo } = useBeat.getState()

  // dentro un campo di testo Ctrl+Z resta quello del campo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || inUnCampo(e.target)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) undo()
      else if ((k === 'z' && e.shiftKey) || k === 'y') redo()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  return (
    <div className="segmenti segmenti--annulla" role="group" aria-label="Annulla e Ripeti" data-tour="annulla">
      {/* aria-disabled e non disabled: il tasto spento tiene il fuoco, VoiceOver non torna in cima */}
      <button type="button" aria-label="Annulla" data-aiuto="Annulla l’ultima modifica (Ctrl+Z)" aria-disabled={!indietro} onClick={undo}>
        ↶
      </button>
      <button type="button" aria-label="Ripeti" data-aiuto="Ripeti la modifica annullata (Ctrl+Maiuscolo+Z)" aria-disabled={!avanti} onClick={redo}>
        ↷
      </button>
    </div>
  )
}
