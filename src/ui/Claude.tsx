// Lavorare con Claude: il beat diventa un testo da incollare in chat, e la risposta di Claude torna beat.
import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import { playExample, stopExample } from '../audio/beatPlayer'
import { parseClaudeText, projectToClaudeText, type ClaudeImport } from '../core/claudeText'
import { describeChanges } from '../core/differenze'
import { NAME_MAX, NOTE_MAX, setNote, type Project } from '../core/project'
import { ProjectFileError } from '../core/projectFile'
import { CATALOG, NOMI } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { readProjectFile } from '../storage/files'

type Avvisa = (testo: string, errore?: boolean) => void

const NON_SALVATO = 'Il telefono non mi lascia salvare nell’app: la versione di Claude non è stata usata.'
// un testo di Claude pesa pochi KB: un file enorme non è una sua risposta
const MAX_TESTO = 2_000_000

/** ▶ Senti: suona un progetto al posto del beat, senza toccarlo (lo stesso motore degli esempi di Impara) */
export function SentiVersione({ id, project, nome, etichetta }: { id: string; project: Project; nome: string; etichetta?: string }) {
  const acceso = useBeat((s) => s.esempio === id)
  return (
    <button
      type="button"
      className="tasto-testo senti"
      aria-pressed={acceso}
      aria-label={etichetta}
      onClick={() => (acceso ? stopExample() : void playExample(id, project))}
    >
      <span className="senti__segno" aria-hidden="true">
        {acceso ? '■' : '▶'}
      </span>
      {nome}
    </button>
  )
}

/** Cosa cambia e righe saltate: lo stesso elenco per Importa da Claude e per le proposte da Radici online */
export function CosaCambia({ titolo, righe, avvisi, titoloRef }: { titolo: string; righe: string[]; avvisi: string[]; titoloRef?: Ref<HTMLHeadingElement> }) {
  return (
    <>
      <h3 ref={titoloRef} tabIndex={-1} className="claude__titolo">
        {titolo}
      </h3>
      {righe.length ? (
        <ul className="claude__righe">
          {righe.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      ) : (
        <p className="aiuto">Nessuna differenza: è uguale al tuo beat.</p>
      )}
      {avvisi.length > 0 && (
        <>
          <h3 className="claude__titolo">Righe che ho saltato</h3>
          <ul className="claude__righe claude__righe--avvisi">
            {avvisi.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

export function MandaAClaude({ chiudi, scarica }: { chiudi: () => void; scarica: () => void }) {
  const project = useBeat((s) => s.project)
  const testo = useMemo(() => projectToClaudeText(project, CATALOG), [project])
  const area = useRef<HTMLTextAreaElement>(null)
  const [esito, setEsito] = useState('')
  const condividi = typeof navigator.share === 'function'

  function seleziona() {
    area.current?.focus()
    area.current?.setSelectionRange(0, testo.length)
  }

  async function copia() {
    try {
      await navigator.clipboard.writeText(testo)
      setEsito('Copiato! Apri la chat di Claude e incolla il testo.')
    } catch {
      seleziona()
      setEsito('Non riesco a copiare da solo: il testo è selezionato, tienilo premuto e scegli Copia.')
    }
  }

  async function manda() {
    try {
      await navigator.share({ title: project.name, text: testo })
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setEsito('Condividi non è riuscito: usa “Copia il testo”.')
    }
  }

  return (
    <>
      <label className="modulo__campo">
        <span className="campo__nome">Note per Claude</span>
        <textarea
          value={project.note}
          maxLength={NOTE_MAX}
          rows={3}
          placeholder="Per esempio: fammi un ritornello più carico nel pattern B"
          onChange={(e) => useBeat.getState().edit((p) => setNote(p, e.target.value), 'nota-claude')}
        />
      </label>
      <p className="aiuto">
        Claude non può sentire il beat, ma lo legge nota per nota da questo testo. Copialo, incollalo nella chat di Claude
        e chiedigli quello che vuoi; poi torna qui e usa “Importa da Claude”. La nota resta salvata nel beat.
      </p>
      <label className="modulo__campo">
        <span className="campo__nome">Il testo per Claude</span>
        <textarea ref={area} className="claude__testo" value={testo} readOnly rows={7} spellCheck={false} />
      </label>
      <div className="claude__tasti">
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void copia()}>
          Copia il testo
        </button>
        {condividi && (
          <button type="button" className="tasto-testo" onClick={() => void manda()}>
            Condividi…
          </button>
        )}
        <button type="button" className="tasto-testo" onClick={scarica}>
          Scarica anche il file .json
        </button>
      </div>
      <p className="aiuto" role="status">
        {esito}
      </p>
      <div className="foglio__azioni">
        <span />
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}

interface Controllo {
  arrivo: ClaudeImport
  righe: string[]
}

export function ImportaDaClaude({ chiudi, avvisa }: { chiudi: () => void; avvisa: Avvisa }) {
  const savedId = useBeat((s) => s.savedId)
  const nomeAttuale = useBeat((s) => s.project.name)
  const [testo, setTesto] = useState('')
  const [controllo, setControllo] = useState<Controllo | null>(null)
  const [errore, setErrore] = useState('')
  const [nome, setNome] = useState(nomeAttuale)
  const [lavoro, setLavoro] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const titolo = useRef<HTMLHeadingElement>(null)

  // l'ascolto della versione di Claude si ferma chiudendo la finestra
  useEffect(() => () => stopExample(), [])
  // il risultato compare sotto: il fuoco ci va, così VoiceOver lo legge e il telefono lo mostra
  useEffect(() => titolo.current?.focus(), [controllo])

  function controlla(t: string, dalFile?: Project) {
    setErrore('')
    setControllo(null)
    stopExample()
    try {
      const base = useBeat.getState().project
      const arrivo = dalFile ? { project: { ...dalFile, name: base.name, note: base.note }, avvisi: [] } : parseClaudeText(t, base, CATALOG)
      setControllo({ arrivo, righe: describeChanges(base, arrivo.project, NOMI) })
    } catch (error) {
      setErrore(error instanceof ProjectFileError ? error.message : 'Non riesco a leggere questo testo.')
    }
  }

  async function incolla() {
    try {
      const t = await navigator.clipboard.readText()
      setTesto(t)
      controlla(t)
    } catch {
      setErrore('Il telefono non mi lascia leggere gli appunti: tieni premuto nel riquadro e scegli Incolla.')
    }
  }

  async function apriFile(file: File) {
    try {
      if (/\.json$/i.test(file.name)) controlla('', await readProjectFile(file))
      else if (file.size > MAX_TESTO) setErrore('Il file è troppo grande per essere una risposta di Claude.')
      else {
        const t = await file.text()
        setTesto(t)
        controlla(t)
      }
    } catch (error) {
      setErrore(error instanceof ProjectFileError ? error.message : 'Non riesco a leggere questo file.')
    }
  }

  async function usa() {
    if (!controllo || lavoro) return
    if (!savedId && !nome.trim()) {
      setErrore('Scrivi il nome del beat: serve a tenere le versioni.')
      return
    }
    setLavoro(true)
    stopExample()
    try {
      const salvata = await useBeat.getState().importVersion(controllo.arrivo.project, nome)
      chiudi()
      if (salvata) avvisa('Versione di Claude in uso: ↶ la toglie, la tua resta in Versioni del beat')
      else avvisa('Versione di Claude in uso, ma il telefono non mi lascia salvarla: tocca Salva', true)
    } catch (error) {
      console.error(error)
      setErrore(NON_SALVATO)
      setLavoro(false)
    }
  }

  return (
    <>
      <label className="modulo__campo">
        <span className="campo__nome">La risposta di Claude</span>
        <textarea
          className="claude__testo"
          value={testo}
          rows={6}
          spellCheck={false}
          placeholder="Incolla qui tutta la risposta: le righe che non sono il beat le salto io."
          onChange={(e) => {
            setTesto(e.target.value)
            setControllo(null)
          }}
        />
      </label>
      <div className="claude__tasti">
        <button type="button" className="tasto-testo" onClick={() => void incolla()}>
          Incolla
        </button>
        <button type="button" className="tasto-testo" onClick={() => fileInput.current?.click()}>
          Apri un file…
        </button>
        {/* dopo il controllo il tasto d'oro è "Usa questa versione": uno solo alla volta */}
        <button
          type="button"
          className={controllo ? 'tasto-testo' : 'tasto-testo tasto-testo--pieno'}
          disabled={!testo.trim()}
          onClick={() => controlla(testo)}
        >
          Controlla
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.txt,application/json,text/plain"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void apriFile(file)
        }}
      />
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}

      {controllo && (
        <section className="claude__esito" aria-label="Cosa cambia">
          <CosaCambia titolo="Cosa cambia rispetto al tuo beat" righe={controllo.righe} avvisi={controllo.arrivo.avvisi} titoloRef={titolo} />
          {!savedId && (
            <label className="modulo__campo">
              <span className="campo__nome">Nome del beat (serve a tenere le versioni)</span>
              <input type="text" value={nome} maxLength={NAME_MAX} required enterKeyHint="done" onChange={(e) => setNome(e.target.value)} />
            </label>
          )}
          <p className="aiuto">
            “Usa questa versione” tiene anche la tua: la ritrovi in File, “Versioni del beat”. Il nome e le note per Claude
            restano i tuoi.
          </p>
          <div className="claude__tasti">
            <SentiVersione id="claude" project={controllo.arrivo.project} nome="Senti prima" />
            <button
              type="button"
              className="tasto-testo tasto-testo--pieno"
              disabled={lavoro}
              onClick={() => void usa()}
            >
              {savedId ? 'Usa questa versione' : 'Salva e usa questa versione'}
            </button>
          </div>
        </section>
      )}
      <div className="foglio__azioni">
        <span />
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}
