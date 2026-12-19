import { BPM_MAX, BPM_MIN, setBpm, setSwing } from '../core/project'
import { GROOVES } from '../data/grooves'
import { useBeat } from '../state/useBeat'
import { Slider } from './Slider'

export function GrooveField() {
  const grooveId = useBeat((s) => s.grooveId)
  const chooseGroove = useBeat((s) => s.chooseGroove)

  function onGroove(id: string) {
    // in Fase 1 non c'è salvataggio: meglio chiedere prima di buttare il lavoro
    const conferma = 'Il groove nuovo sostituisce il beat che hai cambiato. Vuoi continuare?'
    if (useBeat.getState().edited && !window.confirm(conferma)) return
    chooseGroove(id)
  }

  return (
    <select aria-label="Groove pronto" value={grooveId} onChange={(e) => onGroove(e.target.value)}>
      {GROOVES.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name} ({g.style})
        </option>
      ))}
    </select>
  )
}

export function TempoFields() {
  const bpm = useBeat((s) => s.project.bpm)
  const swing = useBeat((s) => s.project.swing)
  const edit = useBeat((s) => s.edit)

  return (
    <div className="tempo">
      <div className="campo">
        <span className="campo__nome">
          Velocità <span className="campo__valore">{bpm} BPM</span>
        </span>
        <div className="campo__regola">
          <button type="button" className="tasto" aria-label="Più lento" onClick={() => edit((p) => setBpm(p, p.bpm - 1))}>
            −
          </button>
          <Slider
            label="Velocità in BPM (battiti al minuto)"
            value={bpm}
            min={BPM_MIN}
            max={BPM_MAX}
            valueText={`${bpm} BPM`}
            onChange={(v) => edit((p) => setBpm(p, v))}
          />
          <button type="button" className="tasto" aria-label="Più veloce" onClick={() => edit((p) => setBpm(p, p.bpm + 1))}>
            +
          </button>
        </div>
      </div>

      <div className="campo">
        <span className="campo__nome">
          Swing <span className="campo__valore">{swing}%</span>
        </span>
        <div className="campo__regola">
          <button type="button" className="tasto" aria-label="Meno swing" onClick={() => edit((p) => setSwing(p, p.swing - 5))}>
            −
          </button>
          <Slider
            label="Swing"
            value={swing}
            min={0}
            max={100}
            valueText={`${swing}%`}
            onChange={(v) => edit((p) => setSwing(p, v))}
          />
          <button type="button" className="tasto" aria-label="Più swing" onClick={() => edit((p) => setSwing(p, p.swing + 5))}>
            +
          </button>
        </div>
      </div>
    </div>
  )
}
