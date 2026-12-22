// Radici online: collegare l'app al centralino, l'indirizzo per Claude, le proposte che Claude prepara dalla chat.
import { useEffect, useRef, useState } from 'react'
import { stopExample } from '../audio/beatPlayer'
import { describeChanges } from '../core/differenze'
import { chiediCodice, controllaCodice, ErroreOnline, INDIRIZZO_MCP, paginaCollega, scartaProposta, scollega, useOnline, type PropostaOnline } from '../online/online'
import { useBeat } from '../state/useBeat'
import { getBeat, type SavedBeat } from '../storage/db'
import { NOMI } from '../data/sounds'
import { CosaCambia, SentiVersione } from './Claude'

type Avvisa = (testo: string, errore?: boolean) => void

const OGNI = 2000
const DURATA = 10 * 60 * 1000
const messaggio = (error: unknown) => (error instanceof ErroreOnline ? error.message : 'Qualcosa non è andato: riprova.')

export function RadiciOnline({ chiudi, avvisa }: { chiudi: () => void; avvisa: Avvisa }) {
  const utente = useOnline((s) => s.utente)
  const [attesa, setAttesa] = useState<{ codice: string; segreto: string; fino: number } | null>(null)
  const [errore, setErrore] = useState('')
  const [esito, setEsito] = useState('')
  const indirizzo = useRef<HTMLInputElement>(null)
  const fuoco = useRef<HTMLElement | null>(null)
  const primo = useRef(true)
  const fase = utente ? 'collegata' : attesa ? 'attesa' : 'spenta'

  // quando il contenuto cambia, il tasto toccato sparisce: il fuoco va su quello che è comparso (VoiceOver lo legge)
  useEffect(() => {
    if (primo.current) {
      primo.current = false
      return
    }
    fuoco.current?.focus()
  }, [fase])

  // l'app chiede ogni 2 s se il codice è stato approvato (timer dell'interfaccia, non dell'audio)
  useEffect(() => {
    if (!attesa) return
    let finito = false
    let timer: ReturnType<typeof setTimeout>
    const prova = async () => {
      if (Date.now() > attesa.fino) {
        setAttesa(null)
        setEsito('')
        setErrore('Il codice è scaduto: tocca di nuovo Collega.')
        return
      }
      try {
        const pronto = await controllaCodice(attesa.codice, attesa.segreto)
        if (finito) return
        if (pronto) {
          setAttesa(null)
          setEsito('Collegata! I beat salvati partono verso Radici online.')
          return
        }
      } catch (error) {
        if (finito) return
        // la rete può mancare per un attimo (telefono in tasca): solo un codice rifiutato ferma l'attesa
        if (error instanceof ErroreOnline && !/non risponde/.test(error.message)) {
          setAttesa(null)
          setEsito('')
          setErrore(error.message)
          return
        }
      }
      timer = setTimeout(prova, OGNI)
    }
    timer = setTimeout(prova, OGNI)
    return () => {
      finito = true
      clearTimeout(timer)
    }
  }, [attesa])

  async function collega() {
    setErrore('')
    setEsito('')
    try {
      const c = await chiediCodice()
      setAttesa({ ...c, fino: Date.now() + DURATA })
      setEsito('Aspetto il collegamento…')
    } catch (error) {
      setErrore(messaggio(error))
    }
  }

  async function copia() {
    try {
      await navigator.clipboard.writeText(INDIRIZZO_MCP)
      setEsito('Indirizzo copiato.')
    } catch {
      indirizzo.current?.select()
      setEsito('Non riesco a copiare da solo: l’indirizzo è selezionato, tienilo premuto e scegli Copia.')
    }
  }

  return (
    <>
      {utente ? (
        <>
          <p className="aiuto" ref={(el) => void (fuoco.current = el)} tabIndex={-1}>
            Collegata come <strong>{utente}</strong>. Ogni beat che salvi va anche su Radici online; Elimina lo toglie anche lì.
            Il suono del sampler resta sul telefono.
          </p>
          <h3 className="claude__titolo">Collega Claude (una volta sola)</h3>
          <ol className="online__passi">
            <li>Su claude.ai, anche da Safari (tasto “Apri claude.ai” qui sotto): Impostazioni, Connettori, Aggiungi connettore personalizzato.</li>
            <li>Nome: Radici. Indirizzo: quello qui sotto.</li>
            <li>Tocca Connetti, poi Consenti ed entra con GitHub.</li>
            <li>In chat scrivi per esempio “Elenca i miei beat di Radici”, poi chiedi una modifica: la proposta arriva qui.</li>
          </ol>
          <label className="modulo__campo">
            <span className="campo__nome">Indirizzo per Claude</span>
            <input ref={indirizzo} type="text" value={INDIRIZZO_MCP} readOnly spellCheck={false} />
          </label>
          <div className="claude__tasti">
            <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void copia()}>
              Copia l’indirizzo
            </button>
            <a className="tasto-testo tasto-link" href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">
              Apri claude.ai
            </a>
          </div>
          <p className="aiuto">Con Claude gratuito puoi aggiungere un solo connettore personalizzato.</p>
        </>
      ) : attesa ? (
        <>
          <p className="aiuto">Il tuo codice:</p>
          <p className="online__codice" ref={(el) => void (fuoco.current = el)} tabIndex={-1}>
            {attesa.codice}
          </p>
          <div className="claude__tasti">
            <a className="tasto-testo tasto-testo--pieno tasto-link" href={paginaCollega(attesa.codice)} target="_blank" rel="noopener noreferrer">
              Apri la pagina di accesso
            </a>
            <button
              type="button"
              className="tasto-testo"
              onClick={() => {
                setAttesa(null)
                setEsito('')
              }}
            >
              Annulla
            </button>
          </div>
          <p className="aiuto">
            Si apre il browser: controlla che il codice sia lo stesso ed entra con GitHub. Poi torna qui, me ne accorgo da solo.
          </p>
        </>
      ) : (
        <>
          <p className="aiuto">
            Collega Radici al tuo centralino online: i beat salvati vanno anche lì, e Claude li legge e ti prepara proposte
            direttamente dalla chat, anche dall’iPhone. Le proposte le controlli tu, qui nell’app.
          </p>
          <div className="claude__tasti">
            <button ref={(el) => void (fuoco.current = el)} type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void collega()}>
              Collega
            </button>
          </div>
        </>
      )}
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}
      <p className="aiuto" role="status">
        {esito}
      </p>
      <div className="foglio__azioni">
        {utente ? (
          <button
            type="button"
            className="tasto-testo"
            onClick={() => {
              void scollega().then(() => avvisa('Radici scollegata da questo telefono: i beat online restano'))
              chiudi()
            }}
          >
            Scollega
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}

/** La striscia sotto la barra in alto quando Claude ha preparato qualcosa */
export function StrisciaProposta({ apri }: { apri: () => void }) {
  const proposte = useOnline((s) => s.proposte)
  if (!proposte.length) return null
  const altre = proposte.length - 1
  return (
    <section className="invito" aria-label="Proposta di Claude">
      <p>
        Claude ha preparato una versione di “{proposte[0].nome}”{altre > 0 ? ` (e altre ${altre})` : ''}.
      </p>
      <div className="invito__azioni">
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={apri}>
          Controlla la proposta
        </button>
      </div>
    </section>
  )
}

interface PropostaProps {
  proposta: PropostaOnline
  chiudi: () => void
  avvisa: Avvisa
  puoiLasciare: () => boolean
}

export function PropostaDiClaude({ proposta: p, chiudi, avvisa, puoiLasciare }: PropostaProps) {
  // undefined: lo sto cercando; null: non è su questo telefono
  const [locale, setLocale] = useState<SavedBeat | null | undefined>(undefined)
  const [errore, setErrore] = useState('')
  const [lavoro, setLavoro] = useState(false)
  const inizio = useRef<HTMLHeadingElement>(null)

  // VoiceOver parte dalla spiegazione di Claude, non dal primo tasto
  useEffect(() => inizio.current?.focus(), [])
  useEffect(() => {
    let vivo = true
    getBeat(p.beatId).then(
      (b) => vivo && setLocale(b),
      () => vivo && setLocale(null),
    )
    return () => {
      vivo = false
    }
  }, [p.beatId])
  useEffect(() => () => stopExample(), [])

  async function togli() {
    // la proposta usata non deve tornare: se il centralino non risponde, sparisce solo da qui fino alla prossima apertura
    await scartaProposta(p.beatId).catch((error) => {
      console.warn('Proposta non tolta online:', error)
      useOnline.setState((s) => ({ proposte: s.proposte.filter((x) => x.beatId !== p.beatId) }))
    })
  }

  async function usa() {
    if (!locale || lavoro) return
    const s = useBeat.getState()
    if (s.savedId !== locale.id) {
      if (!puoiLasciare()) return
      s.openBeat(locale)
    }
    setLavoro(true)
    stopExample()
    try {
      const salvata = await useBeat.getState().importVersion(p.progetto)
      await togli()
      chiudi()
      if (salvata) avvisa('Versione di Claude in uso: ↶ la toglie, la tua resta in Versioni del beat')
      else avvisa('Versione di Claude in uso, ma il telefono non mi lascia salvarla: tocca Salva', true)
    } catch (error) {
      console.error(error)
      setErrore('Il telefono non mi lascia salvare nell’app: la versione di Claude non è stata usata.')
      setLavoro(false)
    }
  }

  async function apriNuovo() {
    if (!puoiLasciare()) return
    stopExample()
    useBeat.getState().openProject(p.progetto)
    await togli()
    chiudi()
    avvisa(`Aperta la versione di Claude di “${p.nome}”: tocca Salva per tenerla`)
  }

  async function nonLaVoglio() {
    setLavoro(true)
    try {
      await scartaProposta(p.beatId)
      chiudi()
      avvisa('Proposta scartata')
    } catch (error) {
      setErrore(messaggio(error))
      setLavoro(false)
    }
  }

  return (
    <>
      <h3 ref={inizio} tabIndex={-1} className="claude__titolo">
        Claude dice
      </h3>
      <p className="proposta__spiegazione">{p.spiegazione || 'Nessuna spiegazione.'}</p>
      {locale === undefined ? (
        <p className="aiuto" role="status">
          Cerco “{p.nome}” sul telefono…
        </p>
      ) : locale ? (
        <>
          <CosaCambia titolo="Cosa cambia rispetto al tuo beat" righe={describeChanges(locale.project, p.progetto, NOMI)} avvisi={[]} />
          {locale.updatedAt > p.baseAggiornato && (
            <p className="aiuto aiuto--avviso">
              Hai salvato questo beat dopo che Claude l’ha letto: se usi questa versione, le modifiche fatte dopo restano in
              Versioni del beat.
            </p>
          )}
        </>
      ) : (
        <p className="aiuto">Questo beat non è su questo telefono (forse l’hai salvato da un altro): puoi aprire la versione di Claude come beat nuovo.</p>
      )}
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}
      <div className="claude__tasti">
        <SentiVersione id="proposta" project={p.progetto} nome="Senti prima" />
        {locale !== null ? (
          <button type="button" className="tasto-testo tasto-testo--pieno" disabled={!locale || lavoro} onClick={() => void usa()}>
            Usa questa versione
          </button>
        ) : (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void apriNuovo()}>
            Apri come beat nuovo
          </button>
        )}
      </div>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" disabled={lavoro} onClick={() => void nonLaVoglio()}>
          Non la voglio
        </button>
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}
