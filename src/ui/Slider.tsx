import type { CSSProperties } from 'react'

interface Props {
  label: string
  value: number
  min: number
  max: number
  step?: number
  valueText?: string
  onChange: (value: number) => void
}

/** Cursore con la parte "piena" colorata, comodo col dito (44 px di altezza) */
export function Slider({ label, value, min, max, step = 1, valueText, onChange }: Props) {
  const pieno = ((value - min) / (max - min)) * 100
  return (
    <input
      type="range"
      className="cursore"
      aria-label={label}
      aria-valuetext={valueText}
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ '--pieno': `${pieno}%` } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}
