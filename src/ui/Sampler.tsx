import { useEffect, useMemo, useRef, useState } from 'react'
import type * as Tone from 'tone'
import { playPad } from '../audio/beatPlayer'
import { importSampleFile, micSupported, SampleError, startMic, type MicTake, type NewSample } from '../audio/sampleInput'
import { loadSample } from '../audio/sampler'
import { chopEnd, equalChops, moveChop, onsetChops, setChops, setSample } from '../core/chop'
import { CHOP_MIN, PAD_COUNTS, type ChannelId, type SamplerTrack } from '../core/project'
import { useBeat } from '../state/useBeat'
import { Slider } from './Slider'
import { StepGrid, type OpenMenu } from './StepGrid'

interface Props {
  attivo: boolean
  page: 0 | 1
  onMenu: OpenMenu
  onTap?: OpenMenu
  onSound: (id: ChannelId) => void
}

const secondi = (s: number) => `${s.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`
const minuti = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const messaggio = (error: unknown) => (error instanceof SampleError ? error.message : 'Qualcosa non ha funzionato: riprova.')

/** Il suono decodificato, per disegnarlo e trovare i colpi; missing se non è nel magazzino di questo telefono */
function useBuffer(id: string) {
  const [stato, setStato] = useState<{ id: string; buffer: Tone.ToneAudioBuffer | null; missing: boolean }>({
    id: '',
    buffer: null,
    missing: false,
  })
  useEffect(() => {
    if (!id) return
    let vivo = true
    loadSample(id).then(
      (buffer) => vivo && setStato({ id, buffer, missing: false }),
      () => vivo && setStato({ id, buffer: null, missing: true }),
    )
    return () => {
      vivo = false
    }
  }, [id])
  return stato.id === id ? stato : { id, buffer: null, missing: false }
}

/** La vista Sampler: il tuo suono tagliato in pezzi, un pad per pezzo, e la griglia per metterli nel ritmo */
export function Sampler({ attivo, page, onMenu, onTap, onSound }: Props) {
  const sampler = useBeat((s) => s.project.sampler)
  const { buffer, missing } = useBuffer(sampler.sound)
  const [scelto, setScelto] = useState(0)
  const [avviso, setAvviso] = useState({ testo: '', errore: false })
  const pad = Math.min(scelto, Math.max(0, sampler.chops.length - 1))
  const righe = useMemo(() => sampler.pads.map((_, i) => i), [sampler.pads])

  function nuovo(s: NewSample) {
    useBeat.getState().edit((p) => setSample(p, s))
    setScelto(0)
    const tagliato = s.trimmed ? ' Uso solo il primo minuto.' : ''
    const pezzi = useBeat.getState().project.sampler.chops.length
    setAvviso({ testo: `“${s.name}” tagliato in ${pezzi} pezzi.${tagliato}`, errore: false })
  }

  return (
    <section className="pannello-sampler" aria-labelledby="sampler-titolo">
      <h2 id="sampler-titolo" className="pannello__titolo">
        Sampler
      </h2>
      <Fonte attivo={attivo} nome={sampler.sampleName} onNuovo={nuovo} onAvviso={setAvviso} />
      <p className="stato" role="status" data-errore={avviso.errore || missing || undefined}>
        {avviso.testo ||
          (missing
            ? `Il suono “${sampler.sampleName}” non è in questo telefono: aprilo di nuovo, oppure apri il file del beat che lo contiene.`
            : '')}
      </p>
      {!sampler.sound ? (
        <p className="aiuto">
          Apri un file audio (m4a, mp3, wav) o registra col microfono: una voce, una chitarra, un rumore. Lo taglio in pezzi e ogni
          pezzo va su un pad, da suonare a mano o da mettere nella griglia come la batteria.
        </p>
      ) : (
        <>
          <Onda buffer={buffer} sampler={sampler} scelto={pad} onScegli={setScelto} />
          <Taglio buffer={buffer} sampler={sampler} onAvviso={setAvviso} />
          <div className="pad-campioni" role="group" aria-label="Pad del sampler">
            {sampler.chops.map((start, i) => (
              <PadCampione key={i} i={i} scelto={pad === i} durata={chopEnd(sampler, i) - start} onScegli={setScelto} />
            ))}
          </div>
          <Pezzo sampler={sampler} pad={pad} />
          <h3 className="scheda__gruppo">Nel ritmo: una riga per pad</h3>
          <StepGrid rows={righe} label="Griglia del sampler" page={page} onMenu={onMenu} onTap={onTap} onSound={onSound} />
          <button type="button" className="tasto-testo tasto-largo" onClick={() => onSound('sampler')}>
            Suono del sampler: intonazione, tono, eco…
          </button>
        </>
      )}
    </section>
  )
}

interface FonteProps {
  attivo: boolean
  nome: string
  onNuovo: (s: NewSample) => void
  onAvviso: (a: { testo: string; errore: boolean }) => void
}

function Fonte({ attivo, nome, onNuovo, onAvviso }: FonteProps) {
  const input = useRef<HTMLInputElement>(null)
  const tempo = useRef<HTMLSpanElement>(null)
  const take = useRef<MicTake | null>(null)
  // contro il doppio tocco mentre il telefono chiede il permesso, e contro la vista che sparisce intanto
  const avvio = useRef(false)
  const vivo = useRef(true)
  const [mic, setMic] = useState<'spento' | 'registra' | 'prepara'>('spento')
  const [inizio, setInizio] = useState(0)
  const [apre, setApre] = useState(false)

  // il cronometro del microfono si ridisegna a ogni fotogramma, solo con la vista aperta
  useEffect(() => {
    if (mic !== 'registra' || !attivo) return
    let giro = 0
    const conta = () => {
      if (tempo.current) tempo.current.textContent = minuti((performance.now() - inizio) / 1000)
      giro = requestAnimationFrame(conta)
    }
    giro = requestAnimationFrame(conta)
    return () => cancelAnimationFrame(giro)
  }, [mic, attivo, inizio])

  // la vista che sparisce non lascia il microfono acceso
  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      take.current?.cancel()
      take.current = null
    }
  }, [])

  async function apri(file: File) {
    setApre(true)
    onAvviso({ testo: 'Apro il suono…', errore: false })
    try {
      onNuovo(await importSampleFile(file))
    } catch (error) {
      console.error(error)
      onAvviso({ testo: messaggio(error), errore: true })
    } finally {
      setApre(false)
    }
  }

  async function ferma() {
    const t = take.current
    if (!t) return
    take.current = null
    setMic('prepara')
    onAvviso({ testo: 'Preparo la registrazione…', errore: false })
    try {
      onNuovo(await t.stop())
    } catch (error) {
      console.error(error)
      onAvviso({ testo: messaggio(error), errore: true })
    } finally {
      setMic('spento')
    }
  }

  async function registra() {
    if (mic === 'registra') return void ferma()
    if (mic === 'prepara' || avvio.current) return
    avvio.current = true
    onAvviso({ testo: '', errore: false })
    try {
      const t = await startMic(() => void ferma())
      if (!vivo.current) return t.cancel()
      take.current = t
      setInizio(performance.now())
      setMic('registra')
      onAvviso({ testo: 'Sto registrando dal microfono: al massimo un minuto. Tocca di nuovo per finire.', errore: false })
    } catch (error) {
      console.error(error)
      onAvviso({ testo: messaggio(error), errore: true })
    } finally {
      avvio.current = false
    }
  }

  const occupato = apre || mic !== 'spento'
  return (
    <div className="sampler__fonte">
      <p className="sampler__nome">{nome || 'Nessun suono'}</p>
      <div className="sampler__tasti">
        <button
          type="button"
          className="tasto-testo"
          aria-disabled={occupato}
          data-aiuto="Apri un file audio dal computer (m4a, mp3, wav…). Si usa il primo minuto."
          onClick={() => !occupato && input.current?.click()}
        >
          Apri un file…
        </button>
        {micSupported() && (
          <button
            type="button"
            className="tasto-testo registra"
            aria-pressed={mic === 'registra'}
            aria-disabled={mic === 'prepara' || apre}
            data-aiuto="Registra col microfono, al massimo 60 secondi. Meglio con le cuffie."
            onClick={() => !apre && void registra()}
          >
            <span className="registra__pallino" aria-hidden="true" />
            Registra col microfono
          </button>
        )}
        {mic === 'registra' && (
          <span className="dub__tempo" ref={tempo} aria-hidden="true">
            0:00
          </span>
        )}
      </div>
      {!micSupported() && <p className="aiuto">Questo browser non registra dal microfono: puoi aprire un file audio.</p>}
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // lo stesso file scelto di nuovo deve arrivare ancora
          if (file) void apri(file)
        }}
      />
    </div>
  )
}

interface OndaProps {
  buffer: Tone.ToneAudioBuffer | null
  sampler: SamplerTrack
  scelto: number
  onScegli: (i: number) => void
}

/** La forma d'onda con i tagli numerati: un tocco sceglie il pezzo che sta lì */
function Onda({ buffer, sampler, scelto, onScegli }: OndaProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [larghezza, setLarghezza] = useState(0)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const osserva = new ResizeObserver(([e]) => setLarghezza(Math.round(e.contentRect.width)))
    osserva.observe(c)
    return () => osserva.disconnect()
  }, [])

  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d')
    if (!c || !g || !larghezza || !sampler.sampleSeconds) return
    const alto = 96
    const dpr = window.devicePixelRatio || 1
    c.width = larghezza * dpr
    c.height = alto * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, larghezza, alto)
    const stile = getComputedStyle(c)
    const x = (t: number) => (t / sampler.sampleSeconds) * larghezza
    const inizio = sampler.chops[scelto] ?? 0
    g.fillStyle = 'rgb(255 182 39 / 0.18)'
    g.fillRect(x(inizio), 0, x(chopEnd(sampler, scelto)) - x(inizio), alto)
    if (buffer) {
      const data = buffer.getChannelData(0)
      const n = Math.min(data.length, Math.floor(sampler.sampleSeconds * buffer.sampleRate))
      const passo = n / larghezza
      const mezzo = alto / 2
      g.fillStyle = stile.getPropertyValue('--pietra-tenue')
      for (let px = 0; px < larghezza; px++) {
        let min = 0
        let max = 0
        for (let i = Math.floor(px * passo); i < Math.floor((px + 1) * passo); i++) {
          if (data[i] < min) min = data[i]
          else if (data[i] > max) max = data[i]
        }
        g.fillRect(px, mezzo - max * mezzo, 1, Math.max(1, (max - min) * mezzo))
      }
    }
    g.fillStyle = stile.getPropertyValue('--luminaria')
    g.font = '700 11px system-ui, sans-serif'
    sampler.chops.forEach((t, i) => {
      g.fillRect(x(t), 0, 1.5, alto)
      g.fillText(String(i + 1), x(t) + 3, 12)
    })
  }, [buffer, sampler, scelto, larghezza])

  return (
    <canvas
      ref={canvas}
      className="onda"
      role="img"
      aria-label={`Forma d'onda di ${sampler.sampleName}, ${secondi(sampler.sampleSeconds)}, tagliata in ${sampler.chops.length} pezzi, pezzo ${scelto + 1} scelto`}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        const t = ((e.clientX - box.left) / box.width) * sampler.sampleSeconds
        onScegli(Math.max(0, sampler.chops.findLastIndex((c) => c <= t)))
      }}
    />
  )
}

interface TaglioProps {
  buffer: Tone.ToneAudioBuffer | null
  sampler: SamplerTrack
  onAvviso: FonteProps['onAvviso']
}

function Taglio({ buffer, sampler, onAvviso }: TaglioProps) {
  const edit = useBeat((s) => s.edit)
  const n = sampler.chops.length
  const uguali = (count: number) => {
    edit((p) => setChops(p, equalChops(p.sampler.sampleSeconds, count)))
    onAvviso({ testo: `Tagliato in ${count} pezzi uguali.`, errore: false })
  }
  const suiColpi = () => {
    if (!buffer) return onAvviso({ testo: 'Il suono non è ancora pronto: riprova tra un attimo.', errore: false })
    const data = buffer.getChannelData(0).subarray(0, Math.floor(sampler.sampleSeconds * buffer.sampleRate))
    edit((p) => setChops(p, onsetChops(data, buffer.sampleRate, n)))
    onAvviso({ testo: `Tagliato sui colpi in ${n} pezzi.`, errore: false })
  }
  return (
    <div className="sampler__taglio">
      <div className="segmenti" role="group" aria-label="In quanti pezzi" data-aiuto="In quanti pezzi tagliare il suono: uno per pad.">
        {PAD_COUNTS.map((c) => (
          <button key={c} type="button" aria-pressed={n === c} onClick={() => n !== c && uguali(c)}>
            {c} pezzi
          </button>
        ))}
      </div>
      <button type="button" className="tasto-testo" data-aiuto="Taglia il suono in pezzi della stessa lunghezza." onClick={() => uguali(n)}>
        Parti uguali
      </button>
      <button type="button" className="tasto-testo" aria-disabled={!buffer} data-aiuto="Taglia dove il suono batte più forte: va bene per voce e batteria." onClick={suiColpi}>
        Sui colpi
      </button>
    </div>
  )
}

interface PadProps {
  i: number
  scelto: boolean
  durata: number
  onScegli: (i: number) => void
}

function PadCampione({ i, scelto, durata, onScegli }: PadProps) {
  const dalDito = useRef(false)
  const suona = () => {
    onScegli(i)
    void playPad(i)
  }
  return (
    <button
      type="button"
      className="pad pad--campione"
      data-scelto={scelto || undefined}
      aria-current={scelto || undefined}
      aria-label={`Pad ${i + 1}, ${secondi(durata)}`}
      data-aiuto="Un tocco suona il pezzo e lo sceglie: sotto ne sposti l’inizio."
      // col dito suona appena tocchi; da tastiera e VoiceOver arriva solo il click
      onPointerDown={() => {
        dalDito.current = true
        suona()
      }}
      onPointerCancel={() => {
        dalDito.current = false
      }}
      // un dito alzato fuori dal pad lascerebbe il segno acceso: la tastiera deve suonare comunque
      onKeyDown={() => {
        dalDito.current = false
      }}
      onClick={() => {
        if (!dalDito.current) suona()
        dalDito.current = false
      }}
    >
      {i + 1}
    </button>
  )
}

/** Il pezzo scelto: dove inizia, con −/+ di 10 ms e il cursore */
function Pezzo({ sampler, pad }: { sampler: SamplerTrack; pad: number }) {
  const edit = useBeat((s) => s.edit)
  const inizio = sampler.chops[pad] ?? 0
  const fine = chopEnd(sampler, pad)
  const min = pad === 0 ? 0 : sampler.chops[pad - 1] + CHOP_MIN
  const max = Math.max(min, fine - CHOP_MIN)
  // spostamenti di fila sullo stesso pezzo sono un passo solo di Annulla
  const sposta = (s: number) => edit((p) => moveChop(p, pad, s), `chop:${pad}`)
  return (
    <div className="dettaglio">
      <p className="dettaglio__testa">
        <strong>Pezzo {pad + 1}</strong>{' '}
        <span>
          da {secondi(inizio)} a {secondi(fine)}
        </span>
      </p>
      <p className="aiuto">Sposta l'inizio del pezzo: più avanti salta il silenzio, più indietro prende l'attacco del suono.</p>
      <div className="campo__regola">
        <button type="button" className="tasto" aria-label={`Inizio del pezzo ${pad + 1} prima`} onClick={() => sposta(inizio - 0.01)}>
          −
        </button>
        <Slider
          label={`Inizio del pezzo ${pad + 1}`}
          value={Math.round(inizio * 1000)}
          min={Math.round(min * 1000)}
          max={Math.round(max * 1000)}
          valueText={secondi(inizio)}
          onChange={(ms) => sposta(ms / 1000)}
        />
        <button type="button" className="tasto" aria-label={`Inizio del pezzo ${pad + 1} dopo`} onClick={() => sposta(inizio + 0.01)}>
          +
        </button>
      </div>
    </div>
  )
}
