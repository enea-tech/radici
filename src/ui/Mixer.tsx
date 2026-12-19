import { getTrack, setTrackSound, setTrackVolume, toggleMute, toggleSolo, TRACK_IDS, type TrackId } from '../core/project'
import { soundsFor, TRACK_NAMES } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Slider } from './Slider'

export function Mixer() {
  return (
    <section className="mixer" aria-labelledby="mixer-titolo">
      <h2 id="mixer-titolo" className="pannello__titolo">
        Mixer
      </h2>
      <p className="aiuto">M spegne la traccia (muto). S fa sentire solo quella traccia. Il cursore è il volume.</p>
      {TRACK_IDS.map((id) => (
        <MixerRow key={id} id={id} />
      ))}
    </section>
  )
}

function MixerRow({ id }: { id: TrackId }) {
  const track = useBeat((s) => getTrack(s.project, id))
  const edit = useBeat((s) => s.edit)
  const nome = TRACK_NAMES[id]
  const suoni = soundsFor(id)

  return (
    <div className="mixer__riga">
      {suoni.length > 1 ? (
        <select
          className="mixer__suono"
          aria-label={`Suono della traccia ${nome}`}
          value={track.sound}
          onChange={(e) => edit((p) => setTrackSound(p, id, e.target.value))}
        >
          {suoni.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      ) : (
        <span className="mixer__suono mixer__suono--fisso">{nome}</span>
      )}
      <Slider
        label={`Volume di ${nome}`}
        value={track.volume}
        min={0}
        max={1}
        step={0.01}
        valueText={`${Math.round(track.volume * 100)}%`}
        onChange={(v) => edit((p) => setTrackVolume(p, id, v))}
      />
      <button
        type="button"
        className="tasto tasto--muto"
        aria-pressed={track.mute}
        aria-label={`Muto: ${nome}`}
        onClick={() => edit((p) => toggleMute(p, id))}
      >
        M
      </button>
      <button
        type="button"
        className="tasto tasto--solo"
        aria-pressed={track.solo}
        aria-label={`Solo: ${nome}`}
        onClick={() => edit((p) => toggleSolo(p, id))}
      >
        S
      </button>
    </div>
  )
}
