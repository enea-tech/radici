// La vista Dub: si "suona il mixer" dal vivo, come i fonici giamaicani.
// Filtro a mano, lancio d'eco, sirena e molla sono gesti dal vivo; eco, riverbero e master si salvano nel beat.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import {
  clearMixRecording,
  meterLevels,
  mixRecordSupported,
  mixSeconds,
  setHandFilter,
  siren,
  springHit,
  throwEcho,
  toggleMixRecording,
} from '../audio/beatPlayer'
import { SIREN_TYPES, type SirenType } from '../audio/dub'
import { DEFAULT_MIX, ECHO_TIMES, setMix, type EchoTime } from '../core/project'
import { handFilter, meterHeight } from '../core/soundMath'
import { useBeat } from '../state/useBeat'
import { safeFileName, saveFile } from '../storage/files'
import { Manopola } from './Manopola'
import { Slider } from './Slider'

const hertz = (hz: number) => (hz < 1000 ? `${Math.round(hz)} Hz` : `${(hz / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} kHz`)

const TEMPI_ECO: Record<EchoTime, string> = { '4n': '1/4', '8n.': '1/8 puntato', '8n': '1/8', '8t': 'Terzina' }

const SIRENE: Record<SirenType, string> = { classica: 'Classica', sale: 'Sale', laser: 'Laser' }

function testoFiltro(x: number) {
  const f = handFilter(x)
  if (f.lowpass >= 20000 && f.highpass <= 20) return 'spento'
  return x < 0 ? `sott'acqua, sopra ${hertz(f.lowpass)} non passa` : `sottile, sotto ${hertz(f.highpass)} non passa`
}

export function Dub({ attivo }: { attivo: boolean }) {
  return (
    <section className="pannello-dub" aria-labelledby="dub-titolo">
      <h2 id="dub-titolo" className="pannello__titolo">
        Dub
      </h2>
      <p className="aiuto">
        Suona il mixer mentre il beat gira, come i fonici giamaicani. Filtro, lancio d'eco, sirena e molla sono gesti dal vivo: non si
        salvano nel beat, per tenerli in un file usa <strong>Registra il mix</strong>.
      </p>
      <FiltroAMano />
      <Pad />
      <Eco />
      <Master attivo={attivo} />
      <RegistraMix attivo={attivo} />
    </section>
  )
}

function FiltroAMano() {
  const x = useBeat((s) => s.handFilter)
  return (
    <div className="dub__gruppo">
      <div className="dub__testa">
        <h3>Filtro a mano</h3> <span>{testoFiltro(x)}</span>
      </div>
      <div onDoubleClick={() => setHandFilter(0)} data-aiuto="Filtro a mano: a sinistra il suono va sott’acqua, a destra diventa sottile. Doppio clic = al centro.">
        <Slider label="Filtro a mano" value={x} min={-100} max={100} valueText={testoFiltro(x)} onChange={setHandFilter} />
      </div>
      <div className="dub__estremi" aria-hidden="true">
        <span>◀ Sott'acqua</span>
        <span>Sottile ▶</span>
      </div>
      <button type="button" className="tasto-testo" aria-disabled={x === 0} onClick={() => setHandFilter(0)}>
        Al centro
      </button>
    </div>
  )
}

function Pad() {
  const [tipo, setTipo] = useState<SirenType>('classica')
  const aiuto = useId()
  return (
    <div className="dub__gruppo">
      <div className="dub__pad" data-aiuto="Tieni premuto Lancio d’eco o Sirena: suonano finché tieni premuto. Colpo di molla scuote la molla.">
        <TastoTenuto nome="Lancio d'eco" aiuto={aiuto} giu={() => throwEcho(true)} su={() => throwEcho(false)} />
        <TastoTenuto nome="Sirena" aiuto={aiuto} giu={() => siren(tipo)} su={() => siren(null)} />
        <button type="button" className="pad" aria-describedby={aiuto} onClick={() => void springHit()} onContextMenu={(e) => e.preventDefault()}>
          Colpo di molla
        </button>
      </div>
      <div className="segmenti" role="group" aria-label="Tipo di sirena" data-aiuto="Classica va su e giù a tempo, Sale sale, Laser scende veloce.">
        {SIREN_TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}>
            {SIRENE[t]}
          </button>
        ))}
      </div>
      <p className="aiuto" id={aiuto}>
        Tieni premuto Lancio d'eco o Sirena: suonano finché tieni il dito. Colpo di molla scuote la molla a ogni tocco. Sirena
        Classica va su e giù a tempo, Sale sale, Laser scende veloce.
      </p>
    </div>
  )
}

/**
 * Un pad che suona finché lo tieni (dito, mouse, Spazio o Invio).
 * Col doppio tocco di VoiceOver arriva solo un click: allora fa da interruttore, un tocco accende e uno spegne.
 */
function TastoTenuto({ nome, aiuto, giu, su }: { nome: string; aiuto: string; giu: () => void; su: () => void }) {
  const [acceso, setAcceso] = useState(false)
  const tenuto = useRef(false)
  // il click che il browser aggiunge dopo dito o tastiera non deve riaccendere il pad appena lasciato
  const dalDito = useRef(false)
  const daTastiera = useRef(false)
  const ultimoSu = useRef(su)
  const premi = () => {
    if (tenuto.current) return
    tenuto.current = true
    setAcceso(true)
    giu()
  }
  const lascia = () => {
    if (!tenuto.current) return
    tenuto.current = false
    setAcceso(false)
    su()
  }
  const invio = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  useEffect(() => {
    ultimoSu.current = su
  })
  // il pad sparisce mentre è tenuto (si cambia vista): il suono si ferma
  useEffect(() => () => {
    if (tenuto.current) ultimoSu.current()
  }, [])
  // app in secondo piano: il suono lo ferma releaseHeld, qui il pad torna spento (iOS non manda il dito alzato)
  useEffect(() => {
    const nascosta = () => {
      if (!document.hidden) return
      tenuto.current = false
      dalDito.current = false
      setAcceso(false)
    }
    document.addEventListener('visibilitychange', nascosta)
    return () => document.removeEventListener('visibilitychange', nascosta)
  }, [])

  return (
    <button
      type="button"
      className="pad"
      aria-pressed={acceso}
      aria-describedby={aiuto}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return
        dalDito.current = true
        daTastiera.current = false
        premi()
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // un tocco già finito non si cattura: il pad suona lo stesso
        }
      }}
      onPointerUp={lascia}
      onPointerCancel={() => {
        dalDito.current = false // un tocco annullato non manda il click: il prossimo click (VoiceOver) deve valere
        lascia()
      }}
      onLostPointerCapture={lascia}
      onBlur={lascia}
      onClick={() => {
        if (dalDito.current || daTastiera.current) {
          dalDito.current = daTastiera.current = false
          return
        }
        if (tenuto.current) lascia()
        else premi()
      }}
      onKeyDown={(e) => {
        if (!invio(e)) return
        e.preventDefault()
        daTastiera.current = true
        if (!e.repeat) premi()
      }}
      onKeyUp={(e) => {
        if (!invio(e)) return
        e.preventDefault()
        lascia()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {nome}
    </button>
  )
}

function Eco() {
  const mix = useBeat((s) => s.project.mix)
  const edit = useBeat((s) => s.edit)
  return (
    <div className="dub__gruppo">
      <div className="dub__testa">
        <h3>Eco e riverbero</h3>
      </div>
      <div className="manopole">
        <Manopola
          label="Ripetizioni"
          aiuto="Quante volte torna l’eco."
          value={mix.echoRepeats}
          min={0}
          max={100}
          reset={DEFAULT_MIX.echoRepeats}
          step={5}
          valueText={mix.echoRepeats === 0 ? 'una sola' : mix.echoRepeats >= 90 ? `${mix.echoRepeats}%, quasi infinite` : `${mix.echoRepeats}%`}
          selected={false}
          onChange={(v) => edit((p) => setMix(p, 'echoRepeats', v), 'mix:echoRepeats')}
          onSelect={() => undefined}
        />
      </div>
      <div className="dub__scelte" role="group" aria-label="Tempo dell'eco" data-aiuto="Distanza tra una ripetizione dell’eco e l’altra, a tempo col beat.">
        {ECHO_TIMES.map((t) => (
          <button
            key={t}
            type="button"
            className="tasto-testo tasto-scelta"
            aria-pressed={mix.echoTime === t}
            onClick={() => edit((p) => setMix(p, 'echoTime', t))}
          >
            {TEMPI_ECO[t]}
          </button>
        ))}
      </div>
      <p className="aiuto">
        Ripetizioni: quante volte torna l'eco. Il tempo è la distanza tra una ripetizione e l'altra (1/8 puntato è il classico del
        dub): cambiarlo mentre l'eco suona la fa "scivolare", come un nastro rallentato.
      </p>
      <div className="segmenti" role="group" aria-label="Riverbero" data-aiuto="Sala è morbida, Molla è metallica: quella del dub.">
        <button type="button" aria-pressed={mix.reverb === 'sala'} onClick={() => edit((p) => setMix(p, 'reverb', 'sala'))}>
          Sala
        </button>
        <button type="button" aria-pressed={mix.reverb === 'molla'} onClick={() => edit((p) => setMix(p, 'reverb', 'molla'))}>
          Molla
        </button>
      </div>
      <p className="aiuto">Il riverbero dove vanno le manopole Riverbero delle tracce: Sala è morbida, Molla è metallica, quella del dub.</p>
    </div>
  )
}

function Master({ attivo }: { attivo: boolean }) {
  const mix = useBeat((s) => s.project.mix)
  const edit = useBeat((s) => s.edit)
  const volume = Math.round(mix.volume * 100)
  return (
    <div className="dub__gruppo">
      <div className="dub__testa">
        <h3>Master</h3>
      </div>
      <div className="manopole">
        <Manopola
          label="Volume generale"
          aiuto="Il volume di tutto il beat, prima del limiter."
          value={volume}
          min={0}
          max={100}
          reset={100}
          step={5}
          valueText={`${volume}%`}
          selected={false}
          onChange={(v) => edit((p) => setMix(p, 'volume', v / 100), 'mix:volume')}
          onSelect={() => undefined}
        />
        <Manopola
          label="Compressione"
          aiuto="Abbassa i colpi più forti: il beat sembra più pieno."
          value={mix.compress}
          min={0}
          max={100}
          reset={0}
          step={5}
          valueText={mix.compress === 0 ? 'spenta' : `${mix.compress}%`}
          selected={false}
          onChange={(v) => edit((p) => setMix(p, 'compress', v), 'mix:compress')}
          onSelect={() => undefined}
        />
      </div>
      <p className="aiuto">
        La compressione abbassa i colpi più forti e fa sembrare il beat più pieno. Dopo c'è sempre il limiter, il salvavita che non fa
        mai distorcere.
      </p>
      {attivo && <Vu />}
    </div>
  )
}

/** Il VU: due barre (sinistra e destra) ridisegnate a ogni fotogramma. È grafica: l'audio non dipende da questo giro. */
function Vu() {
  const barre = useRef<(HTMLSpanElement | null)[]>([])
  const [picco, setPicco] = useState(false)

  useEffect(() => {
    let giro = 0
    let rosso = false
    const disegna = () => {
      const livelli = meterLevels() ?? [-Infinity, -Infinity]
      livelli.forEach((db, i) => {
        const barra = barre.current[i]
        if (!barra) return
        barra.style.setProperty('--livello', String(meterHeight(db)))
        barra.dataset.db = Number.isFinite(db) ? db.toFixed(1) : '-inf'
      })
      // si accende sopra -3 dB e si spegne solo sotto -9: VoiceOver non lo sente accendersi e spegnersi di continuo
      const ora = livelli.some((db) => db > (rosso ? -9 : -3))
      if (ora !== rosso) setPicco((rosso = ora))
      giro = requestAnimationFrame(disegna)
    }
    giro = requestAnimationFrame(disegna)
    return () => cancelAnimationFrame(giro)
  }, [])

  return (
    <div className="vu">
      <div className="vu__canali" aria-hidden="true">
        {['S', 'D'].map((lato, i) => (
          <div key={lato} className="vu__canale">
            <span className="vu__lato">{lato}</span>
            <span className="vu__pista">
              <span
                className="vu__barra"
                ref={(el) => {
                  barre.current[i] = el
                }}
              />
            </span>
          </div>
        ))}
      </div>
      <p className="vu__picco" role="status">
        {picco ? 'Picco: il suono tocca il massimo, abbassa il volume generale' : ''}
      </p>
    </div>
  )
}

const minuti = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function RegistraMix({ attivo }: { attivo: boolean }) {
  const stato = useBeat((s) => s.mixRec)
  const wav = useBeat((s) => s.mixWav)
  const nome = useBeat((s) => s.project.name)
  const tempo = useRef<HTMLSpanElement>(null)
  const [esito, setEsito] = useState({ testo: '', errore: false })
  const nomeFile = `${safeFileName(nome)} dub.wav`

  // il cronometro si aggiorna a ogni fotogramma solo mentre si registra
  useEffect(() => {
    if (stato !== 'registra' || !attivo) return
    let giro = 0
    const conta = () => {
      if (tempo.current) tempo.current.textContent = minuti(mixSeconds())
      giro = requestAnimationFrame(conta)
    }
    giro = requestAnimationFrame(conta)
    return () => cancelAnimationFrame(giro)
  }, [stato, attivo])

  if (!mixRecordSupported()) {
    return <p className="aiuto aiuto--avviso">Questo browser non sa registrare l'audio: aggiorna Safari o usa Chrome.</p>
  }

  async function salva() {
    if (!wav) return
    try {
      if ((await saveFile(wav, nomeFile, 'Audio WAV')) === 'annullato') return
      setEsito({ testo: `“${nomeFile}” salvato.`, errore: false })
      clearMixRecording()
    } catch (error) {
      console.error(error)
      setEsito({ testo: 'Il file audio non è stato salvato. Riprova con Salva o condividi.', errore: true })
    }
  }

  const testi = {
    spento: '',
    registra: 'Sto registrando quello che senti. Tocca di nuovo per finire.',
    prepara: 'Prendo le code di eco e riverbero e preparo il WAV…',
    pronto: `“${nomeFile}” è pronto.`,
    errore: 'La registrazione non è riuscita. Riprova; se succede ancora, ricarica la pagina.',
  }

  return (
    <div className="dub__gruppo">
      <div className="dub__registra">
        <button
          type="button"
          className="tasto-testo registra"
          data-aiuto="Registra il mix: tutto quello che suoni (effetti compresi) finisce in un file WAV."
          aria-pressed={stato === 'registra'}
          aria-disabled={stato === 'prepara'}
          onClick={() => {
            setEsito({ testo: '', errore: false })
            void toggleMixRecording()
          }}
        >
          <span className="registra__pallino" aria-hidden="true" />
          Registra il mix
        </button>
        {stato === 'registra' && (
          <span className="dub__tempo" ref={tempo} aria-hidden="true">
            0:00
          </span>
        )}
      </div>
      <p className="stato" role="status" data-errore={stato === 'errore' || esito.errore || undefined}>
        {esito.testo || testi[stato]}
      </p>
      {stato === 'pronto' && (
        <div className="foglio__azioni">
          <button type="button" className="tasto-testo" onClick={clearMixRecording}>
            Lascia stare
          </button>
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void salva()}>
            Salva o condividi
          </button>
        </div>
      )}
      <p className="aiuto">
        Registra quello che esce dalle casse, gesti dal vivo compresi; se il beat è fermo lo fa partire. Alla fine aspetta 2 secondi
        per le code, poi il WAV è pronto. Su iPhone tieni lo schermo acceso: in secondo piano iOS ferma l'audio.
      </p>
    </div>
  )
}
