// Le versioni del beat aperto: nascono a ogni Salva e a ogni import da Claude, come le foto di un quadro mentre lo dipingi.
import { useEffect, useState } from 'react'
import { stopExample } from '../audio/beatPlayer'
import type { Project } from '../core/project'
import { useBeat } from '../state/useBeat'
import { listVersions, type Version } from '../storage/db'
import { SentiVersione } from './Claude'

type Avvisa = (testo: string, errore?: boolean) => void

const data = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const MODIFICHE = 'Il beat aperto ha modifiche non salvate: tornando a questa versione le lasci (↶ le riporta). Vuoi continuare?'
// nome e nota restano sempre quelli attuali: non contano per dire "è quella aperta"
const impronta = (p: Project) => JSON.stringify({ ...p, name: '', note: '' })

export function Versioni({ chiudi, avvisa }: { chiudi: () => void; avvisa: Avvisa }) {
  const savedId = useBeat((s) => s.savedId)
  const project = useBeat((s) => s.project)
  const [versioni, setVersioni] = useState<Version[] | null>(null)
  const [errore, setErrore] = useState('')

  // l'ascolto di una versione si ferma chiudendo la finestra
  useEffect(() => () => stopExample(), [])

  useEffect(() => {
    if (!savedId) return
    let aperta = true
    listVersions(savedId).then(
      (v) => aperta && setVersioni(v),
      (error: unknown) => {
        console.error(error)
        if (aperta) setErrore('Il telefono non mi lascia leggere le versioni salvate nell’app.')
      },
    )
    return () => {
      aperta = false
    }
  }, [savedId])

  function torna(v: Version) {
    if (useBeat.getState().dirty && !window.confirm(MODIFICHE)) return
    stopExample()
    useBeat.getState().restoreVersion(v.project)
    chiudi()
    avvisa('Versione rimessa: tocca Salva per tenerla, ↶ torna indietro')
  }

  const attuale = impronta(project)
  return (
    <>
      {!savedId && <p className="aiuto">Le versioni nascono quando salvi il beat: tocca Salva in alto e dagli un nome.</p>}
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}
      {savedId && !versioni && !errore && (
        <p className="aiuto" role="status">
          Carico le versioni…
        </p>
      )}
      {savedId && versioni?.length === 0 && <p className="aiuto">Nessuna versione ancora: nasce la prossima volta che salvi.</p>}
      {savedId && versioni && versioni.length > 0 && (
        <>
          <p className="aiuto">
            Una versione nasce a ogni Salva e a ogni import da Claude; restano le ultime 50. “Senti” suona il pattern aperto
            di quella versione senza toccare il tuo beat.
          </p>
          <ul className="beat-lista">
            {versioni.map((v) => {
              const aperta = impronta(v.project) === attuale
              // VoiceOver legge i tasti uno per uno: ogni tasto dice di quale versione è
              const quale = `${v.tipo}, ${data.format(v.savedAt)}`
              return (
                <li key={v.id} className="beat versione" data-aperto={aperta || undefined}>
                  <div className="versione__info">
                    <span className="beat__nome">{v.tipo}</span>
                    <span className="beat__info">
                      {aperta ? 'uguale al beat aperto, ' : ''}
                      {data.format(v.savedAt)}, {v.project.bpm} BPM
                    </span>
                  </div>
                  <div className="versione__tasti">
                    <SentiVersione id={`versione-${v.id}`} project={v.project} nome="Senti" etichetta={`Senti: ${quale}`} />
                    <button
                      type="button"
                      className="tasto-testo"
                      aria-label={`Torna a questa: ${quale}`}
                      disabled={aperta}
                      onClick={() => torna(v)}
                    >
                      Torna a questa
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <div className="foglio__azioni">
        <span />
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}
