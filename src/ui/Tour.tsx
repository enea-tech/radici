import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TAPPE } from '../data/impara/guida'

/**
 * Il giro guidato: un tasto alla volta si illumina (data-tour = id della tappa), la pagina scorre fin lì
 * e un riquadro spiega a cosa serve. Il riquadro va sopra o sotto, per non coprire il tasto.
 */
export function Tour({ onFine }: { onFine: () => void }) {
  // sul computer e sull'iPhone in orizzontale si vedono tutti i 16 step: niente pagine, niente Segui
  const [tappe] = useState(() => (matchMedia('(min-width: 700px)').matches ? TAPPE.filter((t) => !t.soloStretto) : TAPPE))
  const [i, setI] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const avanti = useRef<HTMLButtonElement>(null)
  const tappa = tappe[i]

  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${tappa.id}"]`)
    if (!el) return
    el.setAttribute('data-tour-acceso', '')
    el.scrollIntoView({ block: 'center' })
    const r = el.getBoundingClientRect()
    // il riquadro va dalla parte opposta al tasto, per non coprirlo
    box.current?.setAttribute('data-posto', r.top + r.height / 2 > window.innerHeight / 2 ? 'alto' : 'basso')
    return () => el.removeAttribute('data-tour-acceso')
  }, [tappa.id])

  useEffect(() => {
    avanti.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFine()
    }
    // il giro tiene il fuoco: col Tab non si scappa sulla pagina dietro (il tasto illuminato e le finestre aperte sì)
    const onFocus = (e: FocusEvent) => {
      if (e.target instanceof Element && !e.target.closest('.tour, [data-tour-acceso], dialog[open]')) avanti.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [onFine])

  const ultima = i === tappe.length - 1
  return (
    <div ref={box} className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-titolo" aria-describedby="tour-testo">
      {/* a ogni tappa VoiceOver legge numero, titolo e testo */}
      <div className="tour__testo" aria-live="polite">
        <p className="tour__conta">
          Giro guidato, tappa {i + 1} di {tappe.length}
        </p>
        <h2 id="tour-titolo" className="tour__titolo">
          {tappa.titolo}
        </h2>
        <p id="tour-testo">{tappa.testo}</p>
      </div>
      <div className="tour__azioni">
        <button type="button" className="tasto-testo" onClick={onFine}>
          Esci
        </button>
        <button type="button" className="tasto-testo" aria-disabled={i === 0} onClick={() => i > 0 && setI(i - 1)}>
          ← Indietro
        </button>
        <button ref={avanti} type="button" className="tasto-testo tasto-testo--pieno" onClick={() => (ultima ? onFine() : setI(i + 1))}>
          {ultima ? 'Fine' : 'Avanti →'}
        </button>
      </div>
    </div>
  )
}
