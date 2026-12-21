import {
  applyKit,
  getChannel,
  INSTRUMENT_IDS,
  isKitCustomized,
  setTrackVolume,
  toggleMute,
  toggleSolo,
  TRACK_IDS,
  type ChannelId,
} from '../core/project'
import { findKit, KITS } from '../data/kits'
import { channelName, soundLabel } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Slider } from './Slider'

export type OpenSound = (id: ChannelId) => void

export function Mixer({ onSound, onImpara }: { onSound: OpenSound; onImpara: () => void }) {
  return (
    <section className="mixer" aria-labelledby="mixer-titolo">
      <div className="pannello__testa">
        <h2 id="mixer-titolo" className="pannello__titolo">
          Mixer
        </h2>
        <button type="button" className="tasto tasto-impara" aria-label="Impara: a cosa serve il mixer" data-aiuto="Impara: volume, pan, EQ e compressore spiegati semplici." onClick={onImpara}>
          ?
        </button>
      </div>
      <KitField />
      <p className="aiuto">
        Tocca il nome di una traccia per cambiarne il suono con le manopole. M spegne la traccia, S fa sentire solo lei.
      </p>
      {[...TRACK_IDS, ...INSTRUMENT_IDS, 'sampler' as const].map((id) => (
        <MixerRow key={id} id={id} onSound={onSound} />
      ))}
    </section>
  )
}

function KitField() {
  const kitId = useBeat((s) => s.project.kit)
  const pattern = useBeat((s) => s.project.pattern)
  const edit = useBeat((s) => s.edit)

  function onKit(id: string) {
    const { project } = useBeat.getState()
    // un kit nuovo sostituisce suoni e manopole: se li hai cambiati a mano, prima si chiede
    const conferma = 'Il kit nuovo sostituisce i suoni e le manopole che hai cambiato. Vuoi continuare?'
    if (isKitCustomized(project, findKit(project.kit)) && !window.confirm(conferma)) return
    edit((p) => applyKit(p, findKit(id)))
  }

  return (
    <label className="kit">
      <span className="campo__nome">Kit del pattern {pattern}</span>
      <select value={kitId} onChange={(e) => onKit(e.target.value)}>
        {KITS.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name} ({k.style})
          </option>
        ))}
      </select>
    </label>
  )
}

function MixerRow({ id, onSound }: { id: ChannelId; onSound: OpenSound }) {
  const track = useBeat((s) => getChannel(s.project, id))
  const edit = useBeat((s) => s.edit)
  const sampleName = useBeat((s) => s.project.sampler.sampleName)
  const nome = channelName(id)
  const suono = id === 'sampler' ? sampleName || 'nessun suono' : soundLabel(track.sound)

  return (
    <div className="mixer__riga">
      <button
        type="button"
        className="mixer__suono"
        aria-label={`Suono di ${nome}: ${suono}`}
        data-aiuto={`Scheda Suono di ${nome}: suono, manopole, EQ ed effetti.`}
        onClick={() => onSound(id)}
      >
        <span className="mixer__traccia">{nome}</span>
        <span className="mixer__campione">{suono}</span>
      </button>
      <Slider
        label={`Volume di ${nome}`}
        value={track.volume}
        min={0}
        max={1}
        step={0.01}
        valueText={`${Math.round(track.volume * 100)}%`}
        onChange={(v) => edit((p) => setTrackVolume(p, id, v), `volume:${id}`)}
      />
      <button
        type="button"
        className="tasto tasto--muto"
        aria-pressed={track.mute}
        aria-label={`Muto: ${nome}`}
        data-aiuto="M = muto: spegne questa traccia."
        onClick={() => edit((p) => toggleMute(p, id))}
      >
        M
      </button>
      <button
        type="button"
        className="tasto tasto--solo"
        aria-pressed={track.solo}
        aria-label={`Solo: ${nome}`}
        data-aiuto="S = solo: fa sentire solo questa traccia (e le altre in solo)."
        onClick={() => edit((p) => toggleSolo(p, id))}
      >
        S
      </button>
    </div>
  )
}
