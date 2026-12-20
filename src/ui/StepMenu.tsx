import { getTrack, setRoll, setVelocity, type ChannelId, type Roll, type TrackId, type Velocity } from '../core/project'
import { TRACK_NAMES, VELOCITY_NAMES } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Sheet } from './Sheet'

export interface MenuTarget {
  id: TrackId
  step: number
}

const FORZE: Velocity[] = [3, 2, 1]
const RAFFICHE: Roll[] = [1, 2, 3, 4]

interface Props {
  target: MenuTarget | null
  onClose: () => void
  /** apre la scheda Suono della traccia */
  onSound: (id: ChannelId) => void
}

export function StepMenu({ target, onClose, onSound }: Props) {
  return (
    <Sheet
      open={target !== null}
      title={target ? `${TRACK_NAMES[target.id]}, step ${target.step + 1}` : ''}
      onClose={onClose}
    >
      {target && <Scelte {...target} onClose={onClose} onSound={onSound} />}
    </Sheet>
  )
}

function Scelte({ id, step, onClose, onSound }: MenuTarget & Omit<Props, 'target'>) {
  const velocity = useBeat((s) => getTrack(s.project, id).steps[step])
  const roll = useBeat((s) => getTrack(s.project, id).rolls[step])
  const edit = useBeat((s) => s.edit)

  return (
    <>
      <fieldset className="scelta">
        <legend>Forza</legend>
        <div className="scelta__opzioni">
          {FORZE.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={velocity === v}
              onClick={() => edit((p) => setVelocity(p, id, step, v))}
            >
              {VELOCITY_NAMES[v]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="scelta">
        <legend>Raffica: più colpi veloci nello stesso step, come nella trap</legend>
        <div className="scelta__opzioni">
          {RAFFICHE.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={velocity > 0 && roll === r}
              aria-label={r === 1 ? '1 colpo' : `${r} colpi`}
              onClick={() => edit((p) => setRoll(p, id, step, r))}
            >
              {r}×
            </button>
          ))}
        </div>
      </fieldset>

      <button type="button" className="tasto-testo tasto-largo" onClick={() => onSound(id)}>
        Suono di {TRACK_NAMES[id]}…
      </button>

      <div className="foglio__azioni">
        <button
          type="button"
          className="tasto-testo"
          disabled={velocity === 0}
          onClick={() => {
            edit((p) => setVelocity(p, id, step, 0))
            onClose()
          }}
        >
          Spegni lo step
        </button>
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onClose}>
          Fatto
        </button>
      </div>
    </>
  )
}
