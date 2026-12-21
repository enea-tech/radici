import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** se c'è, accanto al titolo compare "?": apre la modalità Impara su questo argomento */
  onAiuto?: () => void
  /** cosa spiega il "?", per VoiceOver e per il fumetto del mouse */
  aiuto?: string
}

/** Finestra che sale dal basso (su computer al centro). Esc o un tocco fuori la chiudono. */
export function Sheet({ open, title, onClose, children, onAiuto, aiuto }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  // si chiude solo se il dito è sia sceso sia salito fuori dalla finestra:
  // così il dito che ha aperto il menu con la pressione lunga non lo richiude subito
  const downOutside = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="foglio"
      aria-labelledby={titleId}
      // l'evento "close" arriva un attimo dopo: se la finestra l'ha già chiusa l'app (per aprirne un'altra), non va ripetuto
      onClose={() => {
        if (open) onClose()
      }}
      onPointerDown={(e) => {
        downOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (downOutside.current && e.target === e.currentTarget) onClose()
      }}
    >
      {open && (
        <div className="foglio__dentro">
          <div className="foglio__testa">
            <h2 id={titleId} className="foglio__titolo">
              {title}
            </h2>
            {onAiuto && (
              <button type="button" className="tasto tasto-impara" aria-label={aiuto} data-aiuto={aiuto} onClick={onAiuto}>
                ?
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
