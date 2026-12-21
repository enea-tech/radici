import { useId, useState } from 'react'
import { preview } from '../audio/beatPlayer'
import { isAudible } from '../core/playback'
import {
  DEFAULT_SETTINGS,
  DEFAULT_VOLUME,
  getChannel,
  INSTRUMENT_SETTINGS,
  isInstrument,
  kitSettings,
  resetSound,
  setFilterType,
  setSoundSetting,
  setTrackSound,
  setTrackVolume,
  SETTING_LIMITS,
  toggleReverse,
  type NumericSetting,
  type ChannelId,
  type SoundSettings,
} from '../core/project'
import { attackSeconds, cutoffHz, lengthSeconds, releaseSeconds } from '../core/soundMath'
import { schedaDelCanale } from '../data/impara/strumenti'
import { findKit } from '../data/kits'
import { channelName, findInstrument, instrumentsFor, SOUND_FAMILIES, soundsIn } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Manopola } from './Manopola'
import { Sheet } from './Sheet'
import { Slider } from './Slider'

type KnobKey = 'volume' | NumericSetting

interface KnobDef {
  key: KnobKey
  label: string
  /** quanto cambia con i tasti − e + */
  passo: number
  testo: (v: number, s: SoundSettings) => string
  aiuto: (s: SoundSettings) => string
}

const virgola = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 })
const secondi = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${virgola(s)} s`)
const hertz = (hz: number) => (hz < 1000 ? `${Math.round(hz)} Hz` : `${virgola(hz / 1000)} kHz`)
const percento = (v: number) => (v === 0 ? 'spento' : `${v}%`)

// Le manopole semplici, come in GarageBand: nomi chiari e una riga che spiega cosa fanno
const SEMPLICI: KnobDef[] = [
  { key: 'volume', label: 'Volume', passo: 5, testo: (v) => `${v}%`, aiuto: () => 'Quanto forte suona questa traccia rispetto alle altre.' },
  {
    key: 'pitch',
    label: 'Intonazione',
    passo: 1,
    testo: (v) => (v === 0 ? 'originale' : `${v > 0 ? '+' : '−'}${Math.abs(v)} ${Math.abs(v) === 1 ? 'semitono' : 'semitoni'}`),
    aiuto: () => "Più alto o più basso, come tendere la pelle di un tamburo. 12 semitoni fanno un'ottava.",
  },
  {
    key: 'length',
    label: 'Lunghezza',
    passo: 5,
    testo: (v) => {
      const s = lengthSeconds(v)
      return s === null ? 'intero' : secondi(s)
    },
    aiuto: () => 'Taglia la coda del suono: corta per un colpo secco, intera per lasciarlo suonare.',
  },
  {
    key: 'tone',
    label: 'Tono',
    passo: 5,
    testo: (v, s) => ((s.filter === 'lowpass' ? v >= 100 : v <= 0) ? 'aperto' : hertz(cutoffHz(v))),
    aiuto: (s) =>
      s.filter === 'lowpass'
        ? 'È un filtro: abbassalo per un suono scuro e ovattato, alzalo per uno brillante.'
        : 'Filtro passa-alto: alzalo per togliere i bassi e rendere il suono sottile.',
  },
  {
    key: 'drive',
    label: 'Spinta',
    passo: 5,
    testo: (v) => (v === 0 ? 'pulito' : `${v}%`),
    aiuto: () => 'Satura il suono come un amplificatore tirato al massimo: la 808 della trap la usa tanto.',
  },
  { key: 'reverb', label: 'Riverbero', passo: 5, testo: percento, aiuto: () => 'Mette il suono in una stanza grande: più lo alzi, più sembra lontano.' },
  { key: 'echo', label: 'Eco', passo: 5, testo: percento, aiuto: () => 'Ripete il suono a tempo col beat, come nel dub giamaicano.' },
]

// gli strumenti suonano note: l'intonazione si sposta di un'ottava alla volta, così si resta in tonalità
const OTTAVA: KnobDef = {
  key: 'pitch',
  label: 'Intonazione',
  passo: 12,
  testo: (v) => (v === 0 ? 'originale' : `${v > 0 ? '+' : '−'}${Math.abs(v)} semitoni`),
  aiuto: () => "Sposta tutto lo strumento più in alto o più in basso. I tasti − e + saltano di un'ottava (12 semitoni) e restano in tonalità.",
}

const decibel = (v: number) => (v === 0 ? 'piatto' : `${v > 0 ? '+' : '−'}${Math.abs(v)} dB`)

// L'equalizzatore, come i toni di uno stereo: alza o abbassa una zona del suono
const EQ: KnobDef[] = [
  {
    key: 'low',
    label: 'Bassi',
    passo: 1,
    testo: decibel,
    aiuto: () => 'Sotto i 200 Hz: il corpo di cassa e basso. Alzali per più botta, abbassali se il suono rimbomba.',
  },
  {
    key: 'mid',
    label: 'Medi',
    passo: 1,
    testo: decibel,
    aiuto: () => 'Attorno a 1 kHz: la voce dello strumento. Abbassali se il mix sembra affollato, alzali per farlo uscire.',
  },
  {
    key: 'high',
    label: 'Alti',
    passo: 1,
    testo: decibel,
    aiuto: () => 'Sopra i 4 kHz: brillantezza e aria. Alzali per hi-hat che luccicano, abbassali se il suono fischia.',
  },
]

// Le avanzate, come in FL Studio: per chi vuole scolpire il suono
const AVANZATE: KnobDef[] = [
  {
    key: 'attack',
    label: 'Attacco',
    passo: 5,
    testo: (v) => (v === 0 ? 'subito' : secondi(attackSeconds(v))),
    aiuto: () => 'Quanto ci mette il suono ad arrivare: alzalo e il colpo entra morbido.',
  },
  {
    key: 'release',
    label: 'Rilascio',
    passo: 5,
    testo: (v) => secondi(releaseSeconds(v)),
    aiuto: () => "Quanto ci mette a spegnersi quando la Lunghezza lo taglia, o quando l'hi-hat chiuso ferma l'aperto.",
  },
  {
    key: 'resonance',
    label: 'Risonanza',
    passo: 5,
    testo: (v) => `${v}%`,
    aiuto: () => 'Fa fischiare il filtro attorno al Tono: il suono diventa "acido".',
  },
  {
    key: 'pan',
    label: 'Pan',
    passo: 10,
    testo: (v) => (v === 0 ? 'centro' : `${Math.abs(v)}% ${v < 0 ? 'sinistra' : 'destra'}`),
    aiuto: () => 'Sposta il suono a sinistra o a destra: si sente bene con le cuffie.',
  },
]

interface Props {
  id: ChannelId | null
  onClose: () => void
  /** il "?": apre Impara sulla scheda dello strumento di questa traccia */
  onImpara: (scheda: string) => void
}

export function SoundSheet({ id, onClose, onImpara }: Props) {
  const aiuto = id ? `Impara: a cosa serve ${channelName(id)}` : undefined
  const impara = () => id && onImpara(schedaDelCanale(id, getChannel(useBeat.getState().project, id).sound))
  return (
    <Sheet open={id !== null} title={id ? `Suono di ${channelName(id)}` : ''} onClose={onClose} onAiuto={impara} aiuto={aiuto}>
      {id && <Scheda id={id} onClose={onClose} />}
    </Sheet>
  )
}

function Scheda({ id, onClose }: { id: ChannelId; onClose: () => void }) {
  const track = useBeat((s) => getChannel(s.project, id))
  const audible = useBeat((s) => isAudible(s.project, getChannel(s.project, id)))
  const strumento = isInstrument(id)
  const semplici = strumento ? SEMPLICI.map((d) => (d.key === 'pitch' ? OTTAVA : d)) : SEMPLICI
  const kit = findKit(useBeat((s) => s.project.kit))
  const edit = useBeat((s) => s.edit)
  const [scelta, setScelta] = useState<KnobKey>('volume')
  const [avanzate, setAvanzate] = useState(false)
  const avanzateId = useId()
  const sampler = id === 'sampler'
  const sampleName = useBeat((s) => s.project.sampler.sampleName)
  const base = sampler ? DEFAULT_SETTINGS : strumento ? INSTRUMENT_SETTINGS[id] : kitSettings(kit, id)
  const set = track.settings

  const valore = (k: KnobKey) => (k === 'volume' ? Math.round(track.volume * 100) : set[k])
  const limiti = (k: KnobKey) => (k === 'volume' ? { min: 0, max: 100 } : SETTING_LIMITS[k])
  const partenza = (k: KnobKey) => (k === 'volume' ? DEFAULT_VOLUME * 100 : base[k])
  // una manopola girata tutta d'un fiato è un passo solo di Annulla
  const cambia = (k: KnobKey, v: number) =>
    edit((p) => (k === 'volume' ? setTrackVolume(p, id, v / 100) : setSoundSetting(p, id, k, v)), `${id}:${k}`)

  const manopole = (defs: KnobDef[]) => (
    <div className="manopole">
      {defs.map((d) => (
        <Manopola
          key={d.key}
          label={d.label}
          value={valore(d.key)}
          {...limiti(d.key)}
          reset={partenza(d.key)}
          step={d.passo}
          valueText={d.testo(valore(d.key), set)}
          selected={scelta === d.key}
          onChange={(v) => cambia(d.key, v)}
          onSelect={() => setScelta(d.key)}
          aiuto={d.aiuto(set)}
        />
      ))}
    </div>
  )

  // il cursore grande con − e +: la regolazione precisa della manopola scelta
  const def = [...semplici, ...EQ, ...AVANZATE].find((d) => d.key === scelta)!
  const v = valore(scelta)
  const { min, max } = limiti(scelta)
  const dettaglio = (
    <div className="dettaglio">
      <p className="dettaglio__testa">
        <strong>{def.label}</strong> <span>{def.testo(v, set)}</span>
      </p>
      <p className="aiuto">{def.aiuto(set)}</p>
      <div className="campo__regola">
        <button type="button" className="tasto" aria-label={`Meno: ${def.label}`} onClick={() => cambia(scelta, Math.max(min, v - def.passo))}>
          −
        </button>
        <Slider
          label={`${def.label}, regolazione fine`}
          value={v}
          min={min}
          max={max}
          valueText={def.testo(v, set)}
          onChange={(x) => cambia(scelta, x)}
        />
        <button type="button" className="tasto" aria-label={`Più: ${def.label}`} onClick={() => cambia(scelta, Math.min(max, v + def.passo))}>
          +
        </button>
      </div>
    </div>
  )
  const sceltaAvanzata = AVANZATE.some((d) => d.key === scelta)
  const sceltaEq = EQ.some((d) => d.key === scelta)

  return (
    <>
      <div className="scheda__suono">
        {sampler ? (
          <p className="scheda__campo">
            <span className="campo__nome">Suono</span> {sampleName || 'nessuno'}: si cambia nella vista Sampler.
          </p>
        ) : (
        <label className="scheda__campo">
          <span className="campo__nome">Suono</span>
          <select
            value={track.sound}
            onChange={(e) => {
              const sound = e.target.value
              edit((p) => setTrackSound(p, id, sound))
              void preview(id) // come in GarageBand: scegli un suono e lo senti
            }}
          >
            {strumento
              ? instrumentsFor(id).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))
              : SOUND_FAMILIES.map((f) => (
                  <optgroup key={f.id} label={f.label}>
                    {soundsIn(f.id).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
          </select>
        </label>
        )}
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void preview(id)}>
          Prova
        </button>
      </div>
      {findInstrument(track.sound)?.samples && (
        <p className="aiuto">Suono registrato: si scarica la prima volta che lo usi (serve internet), poi funziona anche offline.</p>
      )}
      {!audible && <p className="aiuto aiuto--avviso">Ora questa traccia non si sente: è muta, oppure un'altra traccia è in solo.</p>}

      {manopole(semplici)}
      {!sceltaAvanzata && !sceltaEq && dettaglio}

      <h3 className="scheda__gruppo">EQ: bassi, medi e alti</h3>
      {manopole(EQ)}
      {sceltaEq && dettaglio}

      <button
        type="button"
        className="tasto-testo tasto-avanzate"
        aria-expanded={avanzate}
        aria-controls={avanzateId}
        onClick={() => {
          if (avanzate && sceltaAvanzata) setScelta('volume')
          setAvanzate((a) => !a)
        }}
      >
        Avanzate
      </button>
      {avanzate && (
        <div className="scheda__avanzate" id={avanzateId}>
          {manopole(AVANZATE)}
          {sceltaAvanzata && dettaglio}
          <div className="segmenti" role="group" aria-label="Tipo di filtro">
            <button type="button" aria-pressed={set.filter === 'lowpass'} onClick={() => edit((p) => setFilterType(p, id, 'lowpass'))}>
              Passa-basso
            </button>
            <button type="button" aria-pressed={set.filter === 'highpass'} onClick={() => edit((p) => setFilterType(p, id, 'highpass'))}>
              Passa-alto
            </button>
          </div>
          <p className="aiuto">
            Il filtro decide cosa lascia passare il Tono: il passa-basso tiene i bassi, il passa-alto tiene gli acuti.
          </p>
          {!strumento && (
            <button
              type="button"
              className="tasto-testo tasto-scelta"
              aria-pressed={set.reverse}
              onClick={() => edit((p) => toggleReverse(p, id))}
            >
              Al contrario
            </button>
          )}
        </div>
      )}

      <div className="foglio__azioni">
        <button
          type="button"
          className="tasto-testo"
          aria-label={
            sampler ? 'Ripristina le manopole di partenza' : strumento ? 'Ripristina il suono di partenza' : `Ripristina il suono del kit ${kit.name}`
          }
          onClick={() => edit((p) => resetSound(p, id, kit))}
        >
          Ripristina
        </button>
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onClose}>
          Fatto
        </button>
      </div>
    </>
  )
}
