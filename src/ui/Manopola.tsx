import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

interface Props {
  label: string
  value: number
  min: number
  max: number
  /** il valore a cui torna col doppio tocco */
  reset: number
  /** quanto si sposta con le frecce (e con VoiceOver, che scorre su e giù) */
  step: number
  valueText: string
  selected: boolean
  onChange: (value: number) => void
  /** un tocco senza trascinare: la manopola diventa quella regolata dal cursore grande */
  onSelect: () => void
  /** il fumetto del mouse: a cosa serve */
  aiuto?: string
}

const CORSA_PX = 180 // trascinando di tanto in su si va dal minimo al massimo
const ANGOLO = 135 // la manopola gira da -135° a +135°, come quelle vere
const R = 25

const punto = (gradi: number) => {
  const rad = (gradi * Math.PI) / 180
  return `${(32 + R * Math.sin(rad)).toFixed(2)} ${(32 - R * Math.cos(rad)).toFixed(2)}`
}
const arco = (da: number, a: number) =>
  `M${punto(Math.min(da, a))} A${R} ${R} 0 ${Math.abs(a - da) > 180 ? 1 : 0} 1 ${punto(Math.max(da, a))}`

const TASTI: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }

/** Manopola da girare col dito (su e giù), col mouse o con le frecce; doppio tocco o Canc = valore di partenza */
export function Manopola({ label, value, min, max, reset, step, valueText, selected, onChange, onSelect, aiuto }: Props) {
  const drag = useRef<{ y: number; start: number; moved: boolean } | null>(null)
  const lastTap = useRef(-1000)
  const limita = (v: number) => Math.min(max, Math.max(min, Math.round(v)))
  const angolo = -ANGOLO + ((value - min) / (max - min)) * 2 * ANGOLO
  // le manopole con lo zero in mezzo (pan, intonazione) si riempiono dal centro
  const origine = min < 0 ? 0 : -ANGOLO

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, start: value, moved: false }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    const dy = d.y - e.clientY
    if (!d.moved) {
      if (Math.abs(dy) < 4) return // un dito che trema non è un trascinamento
      d.moved = true
      onSelect() // sotto compaiono la spiegazione e il cursore di questa manopola
    }
    const next = limita(d.start + (dy / CORSA_PX) * (max - min))
    if (next !== value) onChange(next)
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    drag.current = null
    if (!d || d.moved) return
    if (e.timeStamp - lastTap.current < 350) {
      onChange(reset)
      lastTap.current = -1000
    } else {
      lastTap.current = e.timeStamp
    }
    onSelect()
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    let next: number | null = null
    if (e.key in TASTI) next = value + TASTI[e.key] * step
    else if (e.key === 'PageUp' || e.key === 'PageDown') next = value + (e.key === 'PageUp' ? 1 : -1) * (max - min) / 10
    else if (e.key === 'Backspace' || e.key === 'Delete') next = reset
    else if (e.key === 'Home') next = min
    else if (e.key === 'End') next = max
    if (next === null) return
    e.preventDefault()
    onSelect()
    onChange(limita(next))
  }

  return (
    <div
      className="manopola"
      data-scelta={selected || undefined}
      role="slider"
      tabIndex={0}
      aria-label={label}
      data-aiuto={aiuto && `${aiuto} Trascina su e giù; doppio clic = valore di partenza.`}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={onKeyDown}
    >
      <svg className="manopola__disegno" viewBox="0 0 64 64" aria-hidden="true">
        <path className="manopola__pista" d={arco(-ANGOLO, ANGOLO)} />
        {angolo !== origine && <path className="manopola__pieno" d={arco(origine, angolo)} />}
        <circle className="manopola__pomello" cx="32" cy="32" r="17" />
        <line className="manopola__tacca" x1="32" y1="32" x2="32" y2="18" transform={`rotate(${angolo} 32 32)`} />
      </svg>
      <span className="manopola__nome">{label}</span>
      <span className="manopola__valore">{valueText}</span>
    </div>
  )
}
