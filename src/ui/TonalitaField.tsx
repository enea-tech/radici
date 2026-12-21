// Tonalità, scala e lunghezza del giro: valgono per basso, accordi e melodia insieme.
import { useId } from 'react'
import { italianRoot, ROOTS, SCALE_IDS, SCALE_NAMES, type Root, type ScaleId } from '../core/music'
import { barsWouldLose, setBars, setKeyRoot, setScale } from '../core/parts'
import { BAR_OPTIONS, type Bars } from '../core/project'
import { useBeat } from '../state/useBeat'

export function TonalitaField() {
  const key = useBeat((s) => s.project.key)
  const bars = useBeat((s) => s.project.bars)
  const edit = useBeat((s) => s.edit)
  // il campo compare sia in Basso sia in Accordi: gli id devono essere diversi
  const giroId = useId()

  function onBars(b: Bars) {
    const conferma = 'Accorciando il giro si perdono le note e gli accordi delle battute tolte. Vuoi continuare?'
    if (barsWouldLose(useBeat.getState().project, b) && !window.confirm(conferma)) return
    edit((p) => setBars(p, b))
  }

  return (
    <div className="tonalita">
      <div className="tonalita__scelte">
        <label className="campo" data-aiuto="Tonalità: la nota di casa. Cambiarla sposta basso, accordi e melodia di tutti i pattern.">
          <span className="campo__nome">Tonalità</span>
          <select value={key.root} onChange={(e) => edit((p) => setKeyRoot(p, e.target.value as Root))}>
            {ROOTS.map((r) => (
              <option key={r} value={r}>
                {italianRoot(r)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo" data-aiuto="Scala: le 7 note che stanno bene. Minore malinconica, maggiore solare, araba mediterranea.">
          <span className="campo__nome">Scala</span>
          <select value={key.scale} onChange={(e) => edit((p) => setScale(p, e.target.value as ScaleId))}>
            {SCALE_IDS.map((s) => (
              <option key={s} value={s}>
                {SCALE_NAMES[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="campo">
        <span className="campo__nome" id={giroId}>
          Giro
        </span>
        <div className="segmenti" role="group" aria-labelledby={giroId} data-aiuto="Quante battute dura il giro di basso, accordi e melodia.">
          {BAR_OPTIONS.map((b) => (
            <button key={b} type="button" aria-pressed={bars === b} onClick={() => onBars(b)}>
              {b === 1 ? '1 battuta' : `${b} battute`}
            </button>
          ))}
        </div>
      </div>
      <p className="aiuto">
        La tonalità è la nota "di casa"; la scala sono le 7 note che stanno bene con lei (minore = malinconica, maggiore =
        solare, araba = mediterranea). Il giro è quante battute durano basso, accordi e melodia: la batteria si ripete sotto.
      </p>
    </div>
  )
}
