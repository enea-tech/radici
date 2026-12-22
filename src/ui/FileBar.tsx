import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { exportAudio } from '../audio/beatPlayer'
import { SONG_MAX_SECONDS, songSeconds, TAIL_SECONDS } from '../audio/exportWav'
import { STEP_COUNT, NAME_MAX } from '../core/project'
import { ProjectFileError } from '../core/projectFile'
import { sixteenthSeconds } from '../core/soundMath'
import { useBeat } from '../state/useBeat'
import { listBeats, type SavedBeat } from '../storage/db'
import { projectBlob, readProjectFile, safeFileName, saveFile } from '../storage/files'
import { useOnline } from '../online/online'
import { ImportaDaClaude, MandaAClaude } from './Claude'
import { PropostaDiClaude, RadiciOnline, StrisciaProposta } from './Online'
import { Sheet } from './Sheet'
import { Versioni } from './Versioni'

type Foglio = null | 'beat' | 'salva' | 'copia' | 'file' | 'esporta' | 'manda' | 'importa' | 'versioni' | 'online' | 'proposta'
type Avvisa = (testo: string, errore?: boolean) => void

const ERRORE_MAGAZZINO = 'Il telefono non mi lascia salvare nell’app. Usa File, poi “Scarica il file del progetto”.'
const MODIFICHE = 'Il beat aperto ha modifiche non salvate: se continui le perdi. Vuoi continuare?'
const puoiLasciare = () => !useBeat.getState().dirty || window.confirm(MODIFICHE)
const virgola = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 })
const touch = () => window.matchMedia('(pointer: coarse)').matches

async function scaricaProgetto(avvisa: Avvisa, project = useBeat.getState().project) {
  try {
    const esito = await saveFile(await projectBlob(project), `${safeFileName(project.name)}.json`, 'Beat di Radici')
    if (esito === 'salvato') avvisa(`File di “${project.name}” pronto`)
  } catch (error) {
    console.error(error)
    avvisa('Il file non è stato salvato.', true)
  }
}

/** La barra in alto: nome del beat (apre "I miei beat"), Salva e il menu File */
export function FileBar() {
  const name = useBeat((s) => s.project.name)
  const dirty = useBeat((s) => s.dirty)
  const savedId = useBeat((s) => s.savedId)
  const proposta = useOnline((s) => s.proposte[0])
  const [foglio, setFoglio] = useState<Foglio>(null)
  const [avviso, setAvviso] = useState<{ testo: string; errore: boolean } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileTasto = useRef<HTMLButtonElement>(null)
  const prima = useRef<Foglio>(null)
  const statoBeat = dirty ? 'non salvato' : savedId ? 'salvato' : 'nuovo'
  const chiudi = useCallback(() => setFoglio(null), [])
  const avvisa = useCallback<Avvisa>((testo, errore = false) => setAvviso({ testo, errore }), [])

  // una finestra aperta da un'altra (File → Esporta) non ha più il tasto da cui è partita: il fuoco torna su File
  useEffect(() => {
    // Safari, se il tasto di partenza non c'è più (la striscia della proposta), lascia il fuoco sulla finestra chiusa
    const a = document.activeElement
    const perso = !a || a === document.body || !a.isConnected || !!a.closest('dialog:not([open])')
    if (foglio === null && prima.current !== null && perso) fileTasto.current?.focus()
    prima.current = foglio
  }, [foglio])

  // una proposta nuova di Claude si annuncia (VoiceOver legge il messaggio; la striscia resta)
  useEffect(
    () =>
      useOnline.subscribe((s, prima) => {
        const nome = s.proposte[0]?.nome
        if (nome && nome !== prima.proposte[0]?.nome) avvisa(`Claude ha preparato una versione di “${nome}”`)
      }),
    [avvisa],
  )

  // il messaggio sparisce da solo: è solo interfaccia, niente audio
  useEffect(() => {
    if (!avviso) return
    const t = setTimeout(() => setAvviso(null), avviso.errore ? 10_000 : 3000)
    return () => clearTimeout(t)
  }, [avviso])

  const salva = useCallback(async () => {
    if (!useBeat.getState().savedId) {
      setFoglio('salva')
      return
    }
    try {
      await useBeat.getState().save()
      avvisa('Salvato')
    } catch (error) {
      console.error(error)
      avvisa(ERRORE_MAGAZZINO, true)
    }
  }, [avvisa])

  // Ctrl+S (Cmd+S sul Mac) salva, come in tutti i programmi
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void salva()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [salva])

  // il selettore dei file va aperto subito dentro il tocco: per questo il foglio si chiude e l'input resta qui fuori
  const scegliFile = () => {
    chiudi()
    fileInput.current?.click()
  }

  async function apriFile(file: File) {
    try {
      const project = await readProjectFile(file)
      if (!puoiLasciare()) return
      useBeat.getState().openProject(project)
      avvisa(`Aperto “${project.name}”: tocca Salva per tenerlo tra i tuoi beat`)
    } catch (error) {
      avvisa(error instanceof ProjectFileError ? error.message : 'Non riesco a leggere questo file.', true)
    }
  }

  function nuovo() {
    if (!puoiLasciare()) return
    useBeat.getState().newBeat()
    chiudi()
  }

  return (
    <>
      <div className="file-barra">
        <h1 className="file-barra__marchio">Radici</h1>
        <button
          type="button"
          className="file-barra__nome"
          aria-label={`${name}, ${statoBeat}. Apri I miei beat`}
          data-aiuto="I miei beat: apri, rinomina, duplica, scarica o elimina i beat salvati."
          onClick={() => setFoglio('beat')}
        >
          <span className="file-barra__titolo">{name}</span>
          <span className="file-barra__stato" data-modificato={dirty || undefined}>
            {statoBeat}
          </span>
        </button>
        <button
          type="button"
          className="tasto-testo tasto-testo--pieno"
          data-tour="salva"
          data-aiuto="Salva il beat nell’app (Ctrl+S). La prima volta chiede il nome."
          onClick={() => void salva()}
        >
          Salva
        </button>
        <button
          ref={fileTasto}
          type="button"
          className="tasto-testo"
          data-tour="file"
          data-aiuto="File: beat nuovo, salva con nome, file del beat, audio WAV, Manda a Claude, Importa da Claude, Versioni e Radici online."
          onClick={() => setFoglio('file')}
        >
          File
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = '' // così lo stesso file si può riaprire
            if (file) void apriFile(file)
          }}
        />
        <p className="avviso" role="status" data-errore={avviso?.errore || undefined}>
          {avviso?.testo}
        </p>

        <Sheet open={foglio === 'beat'} title="I miei beat" onClose={chiudi}>
          <MieiBeat chiudi={chiudi} avvisa={avvisa} nuovo={nuovo} scegliFile={scegliFile} />
        </Sheet>
        <Sheet open={foglio === 'salva' || foglio === 'copia'} title={foglio === 'copia' ? 'Salva una copia' : 'Salva il beat'} onClose={chiudi}>
          <SalvaConNome copia={foglio === 'copia'} chiudi={chiudi} avvisa={avvisa} />
        </Sheet>
        <Sheet open={foglio === 'file'} title="File" onClose={chiudi}>
          <div className="menu">
            <button type="button" className="tasto-testo" onClick={nuovo}>
              Nuovo beat
            </button>
            <button type="button" className="tasto-testo" onClick={() => setFoglio(savedId ? 'copia' : 'salva')}>
              Salva con nome…
            </button>
            <button
              type="button"
              className="tasto-testo"
              onClick={() => {
                chiudi()
                void scaricaProgetto(avvisa)
              }}
            >
              Scarica il file del progetto
            </button>
            <button type="button" className="tasto-testo" onClick={scegliFile}>
              Apri un file…
            </button>
            <button type="button" className="tasto-testo" onClick={() => setFoglio('esporta')}>
              Esporta audio (WAV)…
            </button>
            <button type="button" className="tasto-testo" onClick={() => setFoglio('beat')}>
              I miei beat…
            </button>
            <button
              type="button"
              className="tasto-testo"
              data-aiuto="Copia il beat come testo, con la tua richiesta, da incollare nella chat di Claude."
              onClick={() => setFoglio('manda')}
            >
              Manda a Claude…
            </button>
            <button
              type="button"
              className="tasto-testo"
              data-aiuto="Incolla la risposta di Claude: vedi cosa cambia, la senti e la tieni come nuova versione."
              onClick={() => setFoglio('importa')}
            >
              Importa da Claude…
            </button>
            <button
              type="button"
              className="tasto-testo"
              data-aiuto="Le versioni salvate di questo beat: ascoltale e torna a quella che vuoi."
              onClick={() => setFoglio('versioni')}
            >
              Versioni del beat…
            </button>
            <button
              type="button"
              className="tasto-testo"
              data-aiuto="Collega Radici al tuo centralino online: Claude legge i tuoi beat dalla chat e ti prepara proposte."
              onClick={() => setFoglio('online')}
            >
              Radici online…
            </button>
          </div>
          <p className="aiuto">
            Il file del progetto si riapre in Radici su un altro telefono o computer. L’audio WAV si ascolta ovunque e si
            manda su WhatsApp. Claude non sente l’audio, ma legge il beat come testo: per questo c’è “Manda a Claude”.
          </p>
          <div className="foglio__azioni">
            <span />
            <button type="button" className="tasto-testo tasto-testo--pieno" onClick={chiudi}>
              Chiudi
            </button>
          </div>
        </Sheet>
        <Sheet open={foglio === 'esporta'} title="Esporta audio" onClose={chiudi}>
          <Esporta chiudi={chiudi} avvisa={avvisa} />
        </Sheet>
        <Sheet open={foglio === 'manda'} title="Manda a Claude" onClose={chiudi}>
          <MandaAClaude
            chiudi={chiudi}
            scarica={() => {
              chiudi() // il messaggio "File pronto" si vede solo fuori dalla finestra
              void scaricaProgetto(avvisa)
            }}
          />
        </Sheet>
        <Sheet open={foglio === 'importa'} title="Importa da Claude" onClose={chiudi}>
          <ImportaDaClaude chiudi={chiudi} avvisa={avvisa} />
        </Sheet>
        <Sheet open={foglio === 'versioni'} title="Versioni del beat" onClose={chiudi}>
          <Versioni chiudi={chiudi} avvisa={avvisa} />
        </Sheet>
        <Sheet open={foglio === 'online'} title="Radici online e Claude" onClose={chiudi}>
          <RadiciOnline chiudi={chiudi} avvisa={avvisa} />
        </Sheet>
        <Sheet open={foglio === 'proposta' && !!proposta} title="Proposta di Claude" onClose={chiudi}>
          {proposta && <PropostaDiClaude key={proposta.beatId} proposta={proposta} chiudi={chiudi} avvisa={avvisa} puoiLasciare={puoiLasciare} />}
        </Sheet>
      </div>
      <StrisciaProposta apri={() => setFoglio('proposta')} />
    </>
  )
}

function SalvaConNome({ copia, chiudi, avvisa }: { copia: boolean; chiudi: () => void; avvisa: Avvisa }) {
  const attuale = useBeat((s) => s.project.name)
  const [nome, setNome] = useState(copia ? `${attuale} (copia)`.slice(0, NAME_MAX) : attuale)
  const [errore, setErrore] = useState('')

  async function salva(scarica: boolean) {
    if (!nome.trim()) return
    try {
      await useBeat.getState().saveAs(nome)
    } catch (error) {
      console.error(error)
      setErrore(ERRORE_MAGAZZINO)
      return
    }
    chiudi()
    avvisa(`Salvato “${nome.trim()}”`)
    if (scarica) await scaricaProgetto(avvisa)
  }

  return (
    // Invio salva soltanto: il download parte solo dal suo tasto
    <form
      className="modulo"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void salva(false)
      }}
    >
      <label className="modulo__campo">
        <span className="campo__nome">Nome del beat</span>
        <input
          type="text"
          value={nome}
          maxLength={NAME_MAX}
          required
          autoFocus
          enterKeyHint="done"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setNome(e.target.value)}
        />
      </label>
      <p className="aiuto">
        {copia ? 'La copia diventa il beat aperto; l’originale resta com’era. ' : ''}I beat salvati li trovi toccando il
        nome in alto, in “I miei beat”.
      </p>
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}
      <button type="button" className="tasto-testo tasto-largo" onClick={() => void salva(true)}>
        Salva e scarica il file
      </button>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Annulla
        </button>
        <button type="submit" className="tasto-testo tasto-testo--pieno">
          Salva
        </button>
      </div>
    </form>
  )
}

const data = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

interface MieiBeatProps {
  chiudi: () => void
  avvisa: Avvisa
  nuovo: () => void
  scegliFile: () => void
}

function MieiBeat({ chiudi, avvisa, nuovo, scegliFile }: MieiBeatProps) {
  const [beats, setBeats] = useState<SavedBeat[] | null>(null)
  const [errore, setErrore] = useState('')
  const savedId = useBeat((s) => s.savedId)
  const chiudiTasto = useRef<HTMLButtonElement>(null)

  const ricarica = useCallback(
    () =>
      listBeats().then(setBeats, (error: unknown) => {
        console.error(error)
        setErrore(ERRORE_MAGAZZINO)
      }),
    [],
  )

  useEffect(() => {
    let aperto = true
    listBeats().then(
      (b) => aperto && setBeats(b),
      (error: unknown) => {
        console.error(error)
        if (aperto) setErrore(ERRORE_MAGAZZINO)
      },
    )
    return () => {
      aperto = false
    }
  }, [])

  // ogni azione sulla lista: se fallisce lo si dice, poi la lista si rilegge
  const azione = useCallback(
    async (fa: () => Promise<void>) => {
      try {
        await fa()
      } catch (error) {
        console.error(error)
        setErrore(ERRORE_MAGAZZINO)
      }
      await ricarica()
    },
    [ricarica],
  )

  return (
    <>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" onClick={nuovo}>
          Nuovo beat
        </button>
        <button type="button" className="tasto-testo" onClick={scegliFile}>
          Apri un file…
        </button>
      </div>
      {errore && (
        <p className="aiuto aiuto--avviso" role="alert">
          {errore}
        </p>
      )}
      {beats?.length === 0 && (
        <p className="aiuto">Non hai ancora salvato nessun beat. Tocca Salva in alto e dagli un nome: lo ritrovi qui.</p>
      )}
      {beats && beats.length > 0 && (
        <ul className="beat-lista">
          {beats.map((b) => (
            <BeatRow
              key={b.id}
              beat={b}
              aperto={b.id === savedId}
              chiudi={chiudi}
              avvisa={avvisa}
              azione={azione}
              dopoElimina={() => chiudiTasto.current?.focus()}
            />
          ))}
        </ul>
      )}
      <div className="foglio__azioni">
        <span />
        <button ref={chiudiTasto} type="button" className="tasto-testo tasto-testo--pieno" onClick={chiudi}>
          Chiudi
        </button>
      </div>
    </>
  )
}

interface BeatRowProps {
  beat: SavedBeat
  aperto: boolean
  chiudi: () => void
  avvisa: Avvisa
  azione: (fa: () => Promise<void>) => Promise<void>
  dopoElimina: () => void
}

function BeatRow({ beat, aperto, chiudi, avvisa, azione, dopoElimina }: BeatRowProps) {
  const [modo, setModo] = useState<'chiuso' | 'azioni' | 'rinomina' | 'elimina'>('chiuso')
  const nome = beat.project.name
  const [nuovoNome, setNuovoNome] = useState(nome)
  const pannelloId = useId()
  const altro = useRef<HTMLButtonElement>(null)
  const torna = useRef(false)
  // finita un'azione, il tasto premuto sparisce: il fuoco torna su ⋯ (dopo che la lista si è riordinata)
  const fine = () => {
    torna.current = true
    setModo('chiuso')
  }
  useEffect(() => {
    if (modo !== 'chiuso' || !torna.current) return
    torna.current = false
    altro.current?.focus()
  }, [modo])

  function apri() {
    if (!aperto) {
      if (!puoiLasciare()) return
      useBeat.getState().openBeat(beat)
    }
    chiudi()
  }

  return (
    <li className="beat" data-aperto={aperto || undefined}>
      <div className="beat__riga">
        <button type="button" className="beat__apri" onClick={apri}>
          <span className="beat__nome">{nome}</span>
          <span className="beat__info">
            {aperto ? 'aperto ora, ' : ''}
            {beat.project.bpm} BPM, {data.format(beat.updatedAt)}
          </span>
        </button>
        <button
          ref={altro}
          type="button"
          className="tasto beat__altro"
          aria-expanded={modo !== 'chiuso'}
          aria-controls={pannelloId}
          aria-label={`Altre azioni per ${nome}`}
          onClick={() => setModo((m) => (m === 'chiuso' ? 'azioni' : 'chiuso'))}
        >
          ⋯
        </button>
      </div>

      <div className="beat__pannello" id={pannelloId}>
        {modo === 'azioni' && (
          <div className="beat__azioni">
            <button type="button" className="tasto-testo" onClick={() => setModo('rinomina')}>
              Rinomina
            </button>
            <button
              type="button"
              className="tasto-testo"
              onClick={() => void azione(() => useBeat.getState().duplicateBeat(beat.id)).then(fine)}
            >
              Duplica
            </button>
            <button
              type="button"
              className="tasto-testo"
              onClick={() => {
                chiudi() // il messaggio "File pronto" si vede solo fuori dalla finestra
                void scaricaProgetto(avvisa, beat.project)
              }}
            >
              Scarica
            </button>
            <button type="button" className="tasto-testo tasto-testo--rischio" onClick={() => setModo('elimina')}>
              Elimina
            </button>
          </div>
        )}

        {modo === 'rinomina' && (
          <form
            className="modulo"
            onSubmit={(e) => {
              e.preventDefault()
              if (nuovoNome.trim()) void azione(() => useBeat.getState().renameBeat(beat.id, nuovoNome)).then(fine)
            }}
          >
            <label className="modulo__campo">
              <span className="campo__nome">Nuovo nome</span>
              <input
                type="text"
                value={nuovoNome}
                maxLength={NAME_MAX}
                required
                autoFocus
                enterKeyHint="done"
                onChange={(e) => setNuovoNome(e.target.value)}
              />
            </label>
            <div className="foglio__azioni">
              <button type="button" className="tasto-testo" onClick={fine}>
                Annulla
              </button>
              <button type="submit" className="tasto-testo tasto-testo--pieno">
                Rinomina
              </button>
            </div>
          </form>
        )}

        {modo === 'elimina' && (
          <div className="beat__conferma">
            <p>
              Eliminare “{nome}”? Dall’app non si può recuperare
              {aperto ? ': il beat resta sullo schermo, ma non sarà più salvato' : ''}.
            </p>
            <div className="foglio__azioni">
              <button type="button" className="tasto-testo" onClick={fine}>
                Annulla
              </button>
              <button
                type="button"
                className="tasto-testo tasto-testo--rischio-pieno"
                onClick={() => void azione(() => useBeat.getState().removeBeat(beat.id)).then(dopoElimina)}
              >
                Elimina
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

const BATTUTE = [1, 2, 4, 8] as const
const minuti = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

function Esporta({ chiudi, avvisa }: { chiudi: () => void; avvisa: Avvisa }) {
  const project = useBeat((s) => s.project)
  const [battute, setBattute] = useState<(typeof BATTUTE)[number] | 'canzone'>(project.song.length > 1 ? 'canzone' : 4)
  const [stato, setStato] = useState<'scelta' | 'calcolo' | 'pronto' | 'errore'>('scelta')
  const [wav, setWav] = useState<Blob | null>(null)
  const canzone = songSeconds(project)
  const troppoLunga = battute === 'canzone' && canzone > SONG_MAX_SECONDS
  const durata = (battute === 'canzone' ? canzone : battute * STEP_COUNT * sixteenthSeconds(project.bpm)) + TAIL_SECONDS
  // stereo, 16 bit, 48 000 campioni al secondo: circa 0,19 MB al secondo
  const mb = (durata * 48000 * 4) / 1_000_000
  const nomeFile = `${safeFileName(project.name)}.wav`

  async function crea() {
    setStato('calcolo')
    try {
      setWav(await exportAudio(battute))
      setStato('pronto')
    } catch (error) {
      console.error('Export non riuscito:', error)
      setStato('errore')
    }
  }

  async function salvaWav() {
    if (!wav) return
    try {
      if ((await saveFile(wav, nomeFile, 'Audio WAV')) === 'annullato') return
      chiudi()
      avvisa(`Audio “${nomeFile}” pronto`)
    } catch (error) {
      console.error(error)
      avvisa('Il file audio non è stato salvato.', true)
    }
  }

  return (
    <>
      <fieldset className="scelta">
        <legend>Quanto: tutta la canzone, oppure delle battute del pattern {project.pattern} (una battuta = 16 step)</legend>
        <div className="scelta__opzioni">
          <button
            type="button"
            className="scelta__largo"
            aria-pressed={battute === 'canzone'}
            disabled={stato === 'calcolo'}
            onClick={() => {
              setBattute('canzone')
              setWav(null)
              setStato('scelta')
            }}
          >
            Tutta la canzone ({minuti(canzone)})
          </button>
          {BATTUTE.map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={battute === b}
              aria-label={b === 1 ? '1 battuta' : `${b} battute`}
              disabled={stato === 'calcolo'}
              onClick={() => {
                setBattute(b)
                setWav(null)
                setStato('scelta')
              }}
            >
              {b}
            </button>
          ))}
        </div>
      </fieldset>
      {troppoLunga ? (
        <p className="aiuto aiuto--avviso">
          La canzone dura più di {SONG_MAX_SECONDS / 60} minuti: è troppo per la memoria del telefono. Togli qualche blocco nella finestra Canzone.
        </p>
      ) : (
        <p className="aiuto">
          Circa {Math.round(durata)} secondi, con 2 secondi in fondo per le code di riverbero ed eco. Il file WAV pesa circa{' '}
          {virgola(mb)} MB.
        </p>
      )}
      <p className="stato" role="status" data-errore={stato === 'errore' || undefined}>
        {stato === 'calcolo' && 'Calcolo l’audio…'}
        {stato === 'pronto' && `“${nomeFile}” è pronto.`}
        {stato === 'errore' && 'L’audio non è stato creato. Riprova; se succede ancora, ricarica la pagina.'}
      </p>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" onClick={chiudi}>
          Chiudi
        </button>
        {stato === 'pronto' ? (
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => void salvaWav()}>
            {touch() ? 'Condividi o salva' : 'Salva il file'}
          </button>
        ) : (
          <button
            type="button"
            className="tasto-testo tasto-testo--pieno"
            aria-disabled={stato === 'calcolo' || troppoLunga}
            onClick={() => {
              if (stato !== 'calcolo' && !troppoLunga) void crea()
            }}
          >
            Crea il file audio
          </button>
        )}
      </div>
    </>
  )
}
