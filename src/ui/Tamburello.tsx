import type { CSSProperties } from 'react'
import { play, stop } from '../audio/beatPlayer'
import { STEP_COUNT } from '../core/project'
import { useBeat } from '../state/useBeat'
import './tamburello.css'

const SONAGLI = Array.from({ length: STEP_COUNT }, (_, i) => i)

function Sonaglio({ step }: { step: number }) {
  const acceso = useBeat((s) => s.playhead % STEP_COUNT === step)
  return <span className="sonaglio" data-acceso={acceso} style={{ '--i': step } as CSSProperties} />
}

export function Tamburello() {
  const audio = useBeat((s) => s.audio)
  const suona = audio === 'suona'
  return (
    <button
      type="button"
      className="tamburello"
      aria-busy={audio === 'carica'}
      data-tour="play"
      data-aiuto="Play e Stop: fa partire e ferma il beat."
      onClick={() => (suona ? stop() : void play())}
    >
      <span className="tamburello__corpo">
        {SONAGLI.map((i) => (
          <Sonaglio key={i} step={i} />
        ))}
        <span className="tamburello__pelle">{suona ? 'Stop' : 'Play'}</span>
      </span>
    </button>
  )
}
