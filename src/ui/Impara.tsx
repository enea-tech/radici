import { useEffect, useRef, useState, type ReactNode } from 'react'
import { play, playExample, stopExample } from '../audio/beatPlayer'
import { idea } from '../core/idee'
import { setBpm, setSwing, STEP_COUNT, type Project } from '../core/project'
import { extractPattern, hasNotes } from '../core/song'
import type { Esempio, Vista } from '../data/impara/esempi'
import { GENERI, type Genere } from '../data/impara/generi'
import { CAPITOLI, type Capitolo } from '../data/impara/guida'
import { LEZIONI, type Lezione, type Prova } from '../data/impara/lezioni'
import { STRUMENTI, type Scheda } from '../data/impara/strumenti'
import { findStile } from '../data/stili'
import { useBeat } from '../state/useBeat'
import { Idee } from './Idee'
import { Sheet } from './Sheet'

export type Sezione = 'strumenti' | 'generi' | 'lezioni' | 'idee' | 'guida'
/** Dove si apre Impara: una sezione e, se c'è, una scheda */
export interface ImparaApri {
  sezione: Sezione
  id?: string
}

const SEZIONI: { id: Sezione; nome: string }[] = [
  { id: 'strumenti', nome: 'Strumenti' },
  { id: 'generi', nome: 'Generi' },
  { id: 'lezioni', nome: 'Lezioni' },
  { id: 'idee', nome: 'Idee' },
  { id: 'guida', nome: 'Guida' },
]

interface Props {
  apri: ImparaApri | null
  onClose: () => void
  /** "Portami lì": chiude Impara e apre la vista */
  onVista: (vista: Vista) => void
  onTour: () => void
}

/** La modalità Impara: schede di strumenti e generi, lezioni, generatore di idee e guida. Chiudendola l'esempio si ferma */
export function Impara({ apri, onClose, onVista, onTour }: Props) {
  const chiudi = () => {
    stopExample()
    onClose()
  }
  return (
    <Sheet open={apri !== null} title="Impara" onClose={chiudi}>
      {apri && (
        <Dentro
          apri={apri}
          onClose={chiudi}
          onVista={(v) => {
            chiudi()
            onVista(v)
          }}
          onTour={() => {
            chiudi()
            onTour()
          }}
        />
      )}
    </Sheet>
  )
}

function Dentro({ apri, onClose, onVista, onTour }: { apri: ImparaApri } & Omit<Props, 'apri'>) {
  const [sezione, setSezione] = useState<Sezione>(apri.sezione)
  const [id, setId] = useState<string | null>(apri.id ?? null)
  // tornando all'elenco il fuoco va sulla voce da cui si veniva (VoiceOver non perde il posto)
  const [daDove, setDaDove] = useState<string | undefined>()
  // l'esempio si ferma anche quando la finestra si chiude in un altro modo (Esc, tocco fuori)
  useEffect(() => () => stopExample(), [])

  function scegli(s: Sezione) {
    stopExample()
    setSezione(s)
    setId(null)
    setDaDove(undefined) // il fuoco resta sul tasto della sezione
  }
  const apriScheda = (nuovo: string | null) => {
    stopExample()
    setDaDove(id ?? undefined)
    setId(nuovo)
  }
  const indietro = () => apriScheda(null)

  let contenuto: ReactNode
  if (sezione === 'strumenti') {
    const s = STRUMENTI.find((x) => x.id === id)
    contenuto = s ? <SchedaStrumento s={s} onIndietro={indietro} onVista={onVista} /> : <Elenco voci={STRUMENTI} fuoco={daDove} onApri={apriScheda} />
  } else if (sezione === 'generi') {
    const g = GENERI.find((x) => x.id === id)
    contenuto = g ? <SchedaGenere g={g} onIndietro={indietro} /> : <Elenco voci={GENERI} fuoco={daDove} onApri={apriScheda} />
  } else if (sezione === 'lezioni') {
    const l = LEZIONI.find((x) => x.id === id)
    contenuto = l ? (
      <VistaLezione key={l.id} l={l} onIndietro={indietro} onVista={onVista} />
    ) : (
      <Elenco voci={LEZIONI.map((x) => ({ id: x.id, titolo: x.titolo, sotto: `${x.sottotitolo}, 2 minuti` }))} fuoco={daDove} onApri={apriScheda} />
    )
  } else if (sezione === 'idee') {
    contenuto = <Idee />
  } else {
    const c = CAPITOLI.find((x) => x.id === id)
    contenuto = c ? (
      <VistaCapitolo c={c} onIndietro={indietro} onVista={onVista} />
    ) : (
      <>
        <button type="button" className="tasto-testo tasto-testo--pieno tasto-largo" onClick={onTour}>
          Fai il giro guidato (1 minuto)
        </button>
        <Elenco voci={CAPITOLI} fuoco={daDove} onApri={apriScheda} />
      </>
    )
  }

  return (
    <>
      <div className="segmenti segmenti--impara" role="group" aria-label="Sezioni di Impara">
        {SEZIONI.map((s) => (
          <button key={s.id} type="button" aria-pressed={sezione === s.id} onClick={() => scegli(s.id)}>
            {s.nome}
          </button>
        ))}
      </div>
      {contenuto}
      <div className="foglio__azioni">
        <span />
        <button type="button" className="tasto-testo" onClick={onClose}>
          Chiudi
        </button>
      </div>
    </>
  )
}

interface Voce {
  id: string
  titolo: string
  sotto?: string
}

function Elenco({ voci, fuoco, onApri }: { voci: Voce[]; fuoco?: string; onApri: (id: string) => void }) {
  const lista = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (fuoco) lista.current?.querySelector<HTMLElement>(`[data-voce="${fuoco}"]`)?.focus()
  }, [fuoco])
  return (
    <ul ref={lista} className="impara__elenco">
      {voci.map((v) => (
        <li key={v.id}>
          <button type="button" className="impara__voce" data-voce={v.id} onClick={() => onApri(v.id)}>
            <strong>{v.titolo}</strong>
            {v.sotto && <span>{v.sotto}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Il titolo della scheda prende il fuoco quando si apre: VoiceOver legge da lì */
function Titolo({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // al fotogramma dopo: aprendosi, la finestra mette il fuoco sul suo primo tasto
  useEffect(() => {
    const f = requestAnimationFrame(() => ref.current?.focus())
    return () => cancelAnimationFrame(f)
  }, [])
  return (
    <h3 ref={ref} tabIndex={-1} className="impara__titolo">
      {children}
    </h3>
  )
}

function Indietro({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="tasto-testo" onClick={onClick}>
      ← Indietro
    </button>
  )
}

/** Suona un esempio o lo ferma. Il beat dell'utente non cambia */
function Senti({ esempio }: { esempio: Esempio }) {
  const acceso = useBeat((s) => s.esempio === esempio.id)
  return (
    <button
      type="button"
      className="tasto-testo senti"
      aria-pressed={acceso}
      onClick={() => (acceso ? stopExample() : void playExample(esempio.id, esempio.crea()))}
    >
      <span className="senti__segno" aria-hidden="true">
        {acceso ? '■' : '▶'}
      </span>
      {esempio.nome}
    </button>
  )
}

/** I 16 step dell'esempio che suona, per contare */
function Striscia() {
  const ora = useBeat((s) => (s.esempio && s.audio === 'suona' ? s.playhead % STEP_COUNT : -1))
  return (
    <div className="striscia" aria-hidden="true">
      {Array.from({ length: STEP_COUNT }, (_, i) => (
        <span key={i} data-battito={i % 4 === 0 || undefined} data-ora={ora === i || undefined} />
      ))}
    </div>
  )
}

function SchedaStrumento({ s, onIndietro, onVista }: { s: Scheda; onIndietro: () => void; onVista: (v: Vista) => void }) {
  return (
    <article className="impara__scheda">
      <Titolo>{s.titolo}</Titolo>
      <p>
        <strong>Cos’è.</strong> {s.cosE}
      </p>
      <p>
        <strong>Che ruolo ha.</strong> {s.ruolo}
      </p>
      <p>
        <strong>Nei tuoi generi.</strong> {s.generi}
      </p>
      <div className="impara__azioni">
        {s.esempio && <Senti esempio={s.esempio} />}
        {s.vista && (
          <button type="button" className="tasto-testo" onClick={() => onVista(s.vista!)}>
            Portami lì
          </button>
        )}
        <Indietro onClick={onIndietro} />
      </div>
    </article>
  )
}

/** Mette lo stile del genere nel pattern aperto, con velocità e swing: lo stesso esempio che si sente */
function usaGenere(p: Project, g: Genere): Project {
  const rule = findStile(g.stile)
  return setSwing(setBpm(idea(p, rule, ['drums', 'chords', 'bass'], 7), rule.bpm), rule.swing)
}

function SchedaGenere({ g, onIndietro }: { g: Genere; onIndietro: () => void }) {
  const pattern = useBeat((s) => s.project.pattern)
  const [fatto, setFatto] = useState('')

  function usa() {
    const { project, edit } = useBeat.getState()
    const conferma = `Batteria, basso e accordi del pattern ${pattern} vengono sostituiti. Vuoi continuare? (Con ↶ torni indietro)`
    if (hasNotes(extractPattern(project)) && !window.confirm(conferma)) return
    stopExample()
    edit((p) => usaGenere(p, g))
    setFatto(`Fatto: lo stile ${g.titolo} è nel pattern ${pattern}, con la sua velocità. Ora suona il tuo beat. Con ↶ torni indietro.`)
    void play()
  }

  return (
    <article className="impara__scheda">
      <Titolo>{g.titolo}</Titolo>
      <p>
        <strong>Da dove viene.</strong> {g.daDove}
      </p>
      <p>
        <strong>Come si riconosce.</strong> {g.comeSiRiconosce}
      </p>
      <p>
        <strong>Batteria.</strong> {g.batteria}
      </p>
      <p>
        <strong>Velocità.</strong> {g.bpm}
      </p>
      <p>
        <strong>Da ascoltare.</strong> {g.ascolta}
      </p>
      {g.nota && <p className="aiuto">{g.nota}</p>}
      <div className="impara__azioni">
        <Senti esempio={g.esempio} />
        <button type="button" className="tasto-testo" onClick={usa}>
          Usalo nel mio beat
        </button>
        <Indietro onClick={onIndietro} />
      </div>
      <p className="aiuto" role="status">
        {fatto}
      </p>
    </article>
  )
}

function VistaLezione({ l, onIndietro, onVista }: { l: Lezione; onIndietro: () => void; onVista: (v: Vista) => void }) {
  const [n, setN] = useState(0)
  // le schermate, poi la domanda, poi la prova nel beat
  const totale = l.schermate.length + 2
  const vai = (k: number) => {
    stopExample()
    setN(k)
  }
  let pagina: ReactNode
  if (n < l.schermate.length) {
    const s = l.schermate[n]
    pagina = (
      <>
        {s.testo.map((t) => (
          <p key={t}>{t}</p>
        ))}
        {s.esempi && (
          <>
            <div className="impara__azioni">
              {s.esempi.map((e) => (
                <Senti key={e.id} esempio={e} />
              ))}
            </div>
            <Striscia />
          </>
        )}
      </>
    )
  } else if (n === l.schermate.length) {
    pagina = <Domanda key={l.id} l={l} />
  } else {
    pagina = <Prove prove={l.prove} onVista={onVista} />
  }

  return (
    <article className="impara__scheda">
      <Titolo>{l.titolo}</Titolo>
      <p className="impara__conta">
        Schermata {n + 1} di {totale}
      </p>
      {pagina}
      <div className="impara__azioni impara__azioni--passi">
        <button type="button" className="tasto-testo" onClick={() => (n === 0 ? onIndietro() : vai(n - 1))}>
          ← {n === 0 ? 'Lezioni' : 'Indietro'}
        </button>
        {n < totale - 1 ? (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => vai(n + 1)}>
            Avanti →
          </button>
        ) : (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onIndietro}>
            Fine
          </button>
        )}
      </div>
    </article>
  )
}

/** "Quale senti?": l'app suona una scelta a caso, tu indovini */
function Domanda({ l }: { l: Lezione }) {
  const { testo, scelte } = l.domanda
  const [giusta, setGiusta] = useState<number | null>(null)
  const [risposta, setRisposta] = useState<number | null>(null)
  const suona = useBeat((s) => s.esempio === 'domanda')

  function nuova() {
    // l'audio si sta ancora accendendo con la scelta di prima: un secondo tocco la cambierebbe solo a parole
    const { esempio, audio } = useBeat.getState()
    if (esempio === 'domanda' && audio !== 'suona') return
    const i = Math.floor(Math.random() * scelte.length)
    setGiusta(i)
    setRisposta(null)
    void playExample('domanda', scelte[i].crea())
  }
  function riascolta() {
    if (suona) stopExample()
    else if (giusta !== null) void playExample('domanda', scelte[giusta].crea())
  }

  let esito = ''
  if (giusta !== null && risposta !== null) {
    esito = risposta === giusta ? `Giusto! Era: ${scelte[giusta].nome}.` : `No, era: ${scelte[giusta].nome}. Riascolta, poi prova con "Un’altra".`
  }

  return (
    <>
      <p>
        <strong>Quale senti?</strong> {testo} Tocca "Fammi sentire": l’app ne sceglie una a caso.
      </p>
      <div className="impara__azioni">
        {giusta === null ? (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={nuova}>
            ▶ Fammi sentire
          </button>
        ) : (
          <button type="button" className="tasto-testo senti" aria-pressed={suona} onClick={riascolta}>
            <span className="senti__segno" aria-hidden="true">
              {suona ? '■' : '▶'}
            </span>
            Riascolta
          </button>
        )}
        {risposta !== null && (
          <button type="button" className="tasto-testo" onClick={nuova}>
            Un’altra
          </button>
        )}
      </div>
      <Striscia />
      {giusta !== null && (
        <div className="impara__scelte" role="group" aria-label="La tua risposta">
          {scelte.map((s, i) => (
            <button
              key={s.id}
              type="button"
              data-scelta={risposta === i || undefined}
              data-giusta={risposta !== null && i === giusta ? true : undefined}
              onClick={() => setRisposta(i)}
            >
              {s.nome}
            </button>
          ))}
        </div>
      )}
      <p className="impara__esito" role="status" data-esito={risposta === null ? undefined : risposta === giusta ? 'giusto' : 'sbagliato'}>
        {esito}
      </p>
    </>
  )
}

function Prove({ prove, onVista }: { prove: Prova[]; onVista: (v: Vista) => void }) {
  const pattern = useBeat((s) => s.project.pattern)
  const [fatto, setFatto] = useState('')
  function prova(p: Prova) {
    if (p.vista) return onVista(p.vista)
    stopExample()
    useBeat.getState().edit(p.fai!)
    setFatto(`Fatto: "${p.nome}" nel tuo beat (pattern ${pattern}). Chiudi per sentirlo; con ↶ torni indietro.`)
  }
  return (
    <>
      <p>
        <strong>Provalo nel tuo beat.</strong> Un tocco cambia il beat aperto; con ↶ torni indietro quando vuoi.
      </p>
      <div className="impara__azioni">
        {prove.map((p) => (
          <button key={p.nome} type="button" className="tasto-testo" onClick={() => prova(p)}>
            {p.nome}
          </button>
        ))}
      </div>
      <p className="aiuto" role="status">
        {fatto}
      </p>
    </>
  )
}

function VistaCapitolo({ c, onIndietro, onVista }: { c: Capitolo; onIndietro: () => void; onVista: (v: Vista) => void }) {
  return (
    <article className="impara__scheda">
      <Titolo>{c.titolo}</Titolo>
      {c.testo.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <div className="impara__azioni">
        {c.vista && (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => onVista(c.vista!)}>
            Portami lì
          </button>
        )}
        <Indietro onClick={onIndietro} />
      </div>
    </article>
  )
}
