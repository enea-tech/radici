import { memo } from 'react'
import { isAudible } from '../core/playback'
import { getTrack, STEP_COUNT, toggleStep, TRACK_IDS, type ChannelId, type TrackId } from '../core/project'
import { TRACK_NAMES, VELOCITY_NAMES } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { useLongPress } from './useLongPress'

const STEPS = Array.from({ length: STEP_COUNT }, (_, i) => i)

export type OpenMenu = (id: TrackId, step: number) => void

interface Props {
  /** su iPhone in verticale si vede una pagina da 8 step alla volta */
  page: 0 | 1
  onMenu: OpenMenu
  /** se c'è, un tocco semplice fa questo invece di accendere o spegnere */
  onTap?: OpenMenu
  /** apre la scheda Suono (dal nome della traccia, sugli schermi larghi) */
  onSound: (id: ChannelId) => void
}

interface RowProps {
  id: TrackId
  onMenu: OpenMenu
  onTap?: OpenMenu
}

export function StepGrid({ page, onMenu, onTap, onSound }: Props) {
  return (
    <div className="griglia" data-pagina={page} role="group" aria-label="Griglia degli step">
      {TRACK_IDS.map((id) => (
        <TrackRow key={id} id={id} onMenu={onMenu} onTap={onTap} onSound={onSound} />
      ))}
    </div>
  )
}

const TrackRow = memo(function TrackRow({ id, onMenu, onTap, onSound }: RowProps & Pick<Props, 'onSound'>) {
  const stato = useBeat((s) => {
    const t = getTrack(s.project, id)
    if (t.mute) return 'muto'
    if (!isAudible(s.project, t)) return 'zitto' // spenta dal solo di un'altra traccia
    return t.solo ? 'solo' : 'normale'
  })
  const nome = (
    <>
      {TRACK_NAMES[id]}
      {stato !== 'normale' && <em> {stato === 'zitto' ? 'non si sente' : stato}</em>}
    </>
  )
  return (
    <div className="riga" data-stato={stato}>
      {/* sul telefono il nome è una scritta sopra la riga; sul computer è un tasto che apre la scheda Suono */}
      <span className="riga__nome">{nome}</span>
      <button type="button" className="riga__nome riga__nome--tasto" title={`Apri la scheda Suono di ${TRACK_NAMES[id]}`} onClick={() => onSound(id)}>
        {nome}
      </button>
      <div className="riga__step">
        {STEPS.map((i) => (
          <StepButton key={i} id={id} step={i} onMenu={onMenu} onTap={onTap} />
        ))}
      </div>
    </div>
  )
})

function StepButton({ id, step, onMenu, onTap }: RowProps & { step: number }) {
  const velocity = useBeat((s) => getTrack(s.project, id).steps[step])
  const roll = useBeat((s) => getTrack(s.project, id).rolls[step])
  const ora = useBeat((s) => s.playhead % STEP_COUNT === step)
  const edit = useBeat((s) => s.edit)
  const press = useLongPress(() => onMenu(id, step))

  const descrizione = [TRACK_NAMES[id], `step ${step + 1}`]
  if (velocity) descrizione.push(VELOCITY_NAMES[velocity])
  if (roll > 1) descrizione.push(`raffica ${roll}`)

  return (
    <button
      type="button"
      className="step"
      data-forza={velocity}
      data-ora={ora || undefined}
      data-meta={step < 8 ? 0 : 1}
      data-battito={Math.floor(step / 4) % 2}
      aria-pressed={velocity > 0}
      aria-label={descrizione.join(', ')}
      {...press.handlers}
      onClick={(e) => {
        if (press.consumeLong(e)) return
        if (onTap) onTap(id, step)
        else edit((p) => toggleStep(p, id, step))
      }}
      onKeyDown={(e) => {
        // da tastiera: Maiuscolo + Invio (o il tasto Menu) apre forza e raffica
        if (e.key === 'ContextMenu' || (e.key === 'Enter' && e.shiftKey)) {
          e.preventDefault()
          onMenu(id, step)
        }
      }}
    >
      {roll > 1 && (
        <span className="step__raffica" aria-hidden="true">
          {roll}×
        </span>
      )}
    </button>
  )
}
