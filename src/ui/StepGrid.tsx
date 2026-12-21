import { memo } from 'react'
import { isAudible } from '../core/playback'
import { findRow, getTrack, rowChannel, STEP_COUNT, toggleStep, TRACK_IDS, type ChannelId, type RowId } from '../core/project'
import { rowName, VELOCITY_NAMES } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { useLongPress } from './useLongPress'

const STEPS = Array.from({ length: STEP_COUNT }, (_, i) => i)

export type OpenMenu = (id: RowId, step: number) => void


interface Props {
  /** le righe: le tracce della batteria (di base) o i pad del sampler */
  rows?: readonly RowId[]
  label?: string
  /** su iPhone in verticale si vede una pagina da 8 step alla volta */
  page: 0 | 1
  onMenu: OpenMenu
  /** se c'è, un tocco semplice fa questo invece di accendere o spegnere */
  onTap?: OpenMenu
  /** apre la scheda Suono (dal nome della traccia, sugli schermi larghi) */
  onSound: (id: ChannelId) => void
  /** la tappa del giro guidato che illumina questa griglia */
  tour?: string
  /** il fumetto del mouse */
  aiuto?: string
}

interface RowProps {
  id: RowId
  onMenu: OpenMenu
  onTap?: OpenMenu
}

const AIUTO_GRIGLIA =
  'Ogni casella è uno step, un sedicesimo di battuta. Tocca per accendere o spegnere; tasto destro (o pressione lunga) per forza e raffica.'

export function StepGrid({ rows = TRACK_IDS, label = 'Griglia degli step', page, onMenu, onTap, onSound, tour, aiuto = AIUTO_GRIGLIA }: Props) {
  return (
    <div className="griglia" data-pagina={page} role="group" aria-label={label} data-tour={tour} data-aiuto={aiuto}>
      {rows.map((id) => (
        <TrackRow key={id} id={id} onMenu={onMenu} onTap={onTap} onSound={onSound} />
      ))}
    </div>
  )
}

const TrackRow = memo(function TrackRow({ id, onMenu, onTap, onSound }: RowProps & Pick<Props, 'onSound'>) {
  const stato = useBeat((s) => {
    const t = typeof id === 'number' ? s.project.sampler : getTrack(s.project, id)
    if (t.mute) return 'muto'
    if (!isAudible(s.project, t)) return 'zitto' // spenta dal solo di un'altra traccia
    return t.solo ? 'solo' : 'normale'
  })
  const nome = (
    <>
      {rowName(id)}
      {stato !== 'normale' && <em> {stato === 'zitto' ? 'non si sente' : stato}</em>}
    </>
  )
  return (
    <div className="riga" data-stato={stato}>
      {/* sul telefono il nome è una scritta sopra la riga; sul computer è un tasto che apre la scheda Suono */}
      <span className="riga__nome">{nome}</span>
      <button type="button" className="riga__nome riga__nome--tasto" data-aiuto={`Apri la scheda Suono di ${rowName(id)}: suono, manopole, EQ ed effetti.`} onClick={() => onSound(rowChannel(id))}>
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
  const velocity = useBeat((s) => findRow(s.project, id)?.steps[step] ?? 0)
  const roll = useBeat((s) => findRow(s.project, id)?.rolls[step] ?? 1)
  const ora = useBeat((s) => s.playhead % STEP_COUNT === step)
  const edit = useBeat((s) => s.edit)
  const press = useLongPress(() => onMenu(id, step))

  const descrizione = [rowName(id), `step ${step + 1}`]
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
