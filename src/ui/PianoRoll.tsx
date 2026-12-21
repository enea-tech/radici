// Il piano roll di basso e melodia: le righe sono le note (in alto le acute), le colonne gli step della battuta.
import { memo, useCallback, useEffect, useId, useState } from 'react'
import { previewNotes } from '../audio/beatPlayer'
import { setMidiTarget } from '../audio/midi'
import { italianPc, midiToNote, mod12, rootPc, scalePcs, spokenPc } from '../core/music'
import { addNote, bassFromChords, midiOf, noteAt, removeNote, setNoteOptions, trackBase } from '../core/parts'
import { STEP_COUNT, type Note, type NoteTrackId, type Velocity } from '../core/project'
import { BASS_LINES } from '../data/parts'
import { findInstrument, soundLabel, VELOCITY_NAMES } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Sheet } from './Sheet'
import { MidiField, Tastiera } from './Tastiera'
import { TonalitaField } from './TonalitaField'
import { useLongPress } from './useLongPress'

const DURATE = [1, 2, 4, 8] as const
const FORZE = [3, 2, 1] as const
const STEPS = Array.from({ length: STEP_COUNT }, (_, i) => i)

const TESTI: Record<NoteTrackId, { nome: string; del: string; classe: string }> = {
  bass: { nome: 'Basso', del: 'del basso', classe: 'pannello-basso' },
  lead: { nome: 'Melodia', del: 'della melodia', classe: 'pannello-melodia' },
}

interface Props {
  track: NoteTrackId
  /** false quando la vista non si vede: le caselle non seguono lo step che suona */
  attivo: boolean
  /** su iPhone in verticale si vedono 8 step alla volta */
  page: 0 | 1
  /** la battuta del giro che si vede (0-3) */
  bar: number
  onBar: (bar: number) => void
  /** avvisa quando il menu di una nota si apre (start) o si chiude (null): la pagina resta ferma */
  onMenu: (start: number | null) => void
  onSound: () => void
}

type Tap = (midi: number, step: number, long: boolean) => void

export function PianoRoll({ track, attivo, page, bar, onBar, onMenu, onSound }: Props) {
  const [durata, setDurata] = useState<number>(2)
  const [blocco, setBlocco] = useState(true)
  const [sceglie, setSceglie] = useState(false)
  const [tastiera, setTastiera] = useState(false)
  const [menu, setMenu] = useState<number | null>(null)
  const [linea, setLinea] = useState(BASS_LINES[0].id)
  const key = useBeat((s) => s.project.key)
  const bars = useBeat((s) => s.project.bars)
  const sound = useBeat((s) => s.project[track].sound)
  // le altezze delle note già scritte: le loro righe restano visibili anche fuori scala o fuori dalle due ottave
  const usate = useBeat((s) => [...new Set(s.project[track].notes.map(midiOf))].join(','))
  const notaMenu = useBeat((s) => (menu === null ? undefined : s.project[track].notes.find((n) => n.start === menu)))
  const edit = useBeat((s) => s.edit)
  const titoloId = useId()
  const durataId = useId()
  const battutaId = useId()
  const testi = TESTI[track]

  // la tastiera MIDI suona la traccia che si sta guardando; nelle altre viste tace
  useEffect(() => {
    if (!attivo) return
    setMidiTarget(track)
    return () => setMidiTarget(null)
  }, [attivo, track])

  const base = trackBase(key, track)
  const pcs = scalePcs(key)
  const altezze = usate ? usate.split(',').map(Number) : []
  const alta = Math.max(base + 24, ...altezze)
  const bassa = Math.min(base, ...altezze)
  const righe: number[] = []
  for (let m = alta; m >= bassa; m--) if (!blocco || pcs.includes(mod12(m)) || altezze.includes(m)) righe.push(m)

  const apri = useCallback(
    (start: number | null) => {
      setMenu(start)
      onMenu(start)
    },
    [onMenu],
  )
  // stabile finché non cambiano durata o modo: le righe (memo) non si ridisegnano a ogni cambio di pagina
  const tocca = useCallback<Tap>((midi, step, long) => {
    const { project } = useBeat.getState()
    const nota = noteAt(project, step, track)
    if (nota && midiOf(nota) === midi) {
      // un tocco sulla coda della nota apre il menu: toglierla per sbaglio, senza Annulla, sarebbe un peccato
      if (long || sceglie || nota.start !== step) apri(nota.start)
      else edit((p) => removeNote(p, nota.start, track))
      return
    }
    // stessa partenza, altra riga: si corregge l'altezza tenendo forza, durata e glide
    const nuova = nota?.start === step ? { ...nota, pitch: midiToNote(midi) } : { pitch: midiToNote(midi), start: step, length: durata }
    edit((p) => addNote(p, nuova, track))
    void previewNotes(track, [midi], 0.3)
    if (long) apri(step)
  }, [track, durata, sceglie, edit, apri])

  function scriviBasso() {
    const { project } = useBeat.getState()
    const conferma = 'Il basso nuovo sostituisce le note che hai messo. Vuoi continuare?'
    if (project.bass.notes.length > 0 && !window.confirm(conferma)) return
    edit((p) => bassFromChords(p, BASS_LINES.find((l) => l.id === linea) ?? BASS_LINES[0]))
  }

  return (
    <section className={`pannello-note ${testi.classe}`} aria-labelledby={titoloId}>
      <div className="pannello__testa">
        <h2 id={titoloId} className="pannello__titolo">
          {testi.nome}
        </h2>
        <button
          type="button"
          className="tasto-testo"
          aria-label={`Suono ${testi.del}: ${soundLabel(sound)}`}
          data-aiuto="Cambia il suono e regola le manopole."
          onClick={onSound}
        >
          {soundLabel(sound)}
        </button>
      </div>
      <TonalitaField />

      {track === 'bass' && (
        <>
          <div className="basso__auto">
            <label className="campo">
              <span className="campo__nome">Linea</span>
              <select value={linea} onChange={(e) => setLinea(e.target.value)}>
                {BASS_LINES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="tasto-testo tasto-testo--pieno"
              data-aiuto="Scrive una linea di basso che segue gli accordi, nello stile scelto a fianco."
              onClick={scriviBasso}
            >
              Basso dagli accordi
            </button>
          </div>
          <p className="aiuto">Scrive una linea di basso che segue gli accordi: poi la cambi nota per nota.</p>
        </>
      )}

      <div className="basso__comandi">
        <div className="basso__gruppo">
          <span className="campo__nome" id={durataId}>
            Durata (step)
          </span>
          <div className="segmenti" role="group" aria-labelledby={durataId} data-aiuto="Quanti step dura una nota nuova.">
            {DURATE.map((d) => (
              <button key={d} type="button" aria-pressed={durata === d} aria-label={`${d} step`} onClick={() => setDurata(d)}>
                {d}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="tasto-testo tasto-scelta"
          aria-pressed={blocco}
          data-aiuto="Blocco scala: mostra solo le note della scala, quelle che non stonano."
          onClick={() => setBlocco((b) => !b)}
        >
          Blocco scala
        </button>
        <button
          type="button"
          className="tasto-testo tasto-scelta"
          aria-pressed={tastiera}
          data-aiuto="Apre una tastiera da suonare e da registrare, in fondo allo schermo."
          onClick={() => setTastiera((t) => !t)}
        >
          Tastiera
        </button>
        {bars > 1 && (
          <div className="basso__gruppo">
            <span className="campo__nome" id={battutaId}>
              Battuta
            </span>
            <div className="segmenti" role="group" aria-labelledby={battutaId}>
              {Array.from({ length: bars }, (_, b) => (
                <button key={b} type="button" aria-pressed={bar === b} aria-label={`Battuta ${b + 1}`} onClick={() => onBar(b)}>
                  {b + 1}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div
        className="roll"
        data-pagina={page}
        role="group"
        aria-label={`Note ${testi.del}, battuta ${bar + 1}`}
        data-aiuto="Ogni riga è una nota, ogni colonna uno step. Clic per mettere o togliere; tasto destro per forza, durata e glide."
      >
        {righe.map((midi) => (
          <Riga
            key={midi}
            midi={midi}
            nome={italianPc(midi, key)}
            parlato={`${spokenPc(midi, key)} ${ottava(midi)}`}
            casa={mod12(midi) === rootPc(key.root)}
            fuori={!pcs.includes(mod12(midi))}
            bar={bar}
            track={track}
            attivo={attivo}
            onTap={tocca}
          />
        ))}
      </div>

      <p className="aiuto">
        {sceglie
          ? 'Ora un tocco su una nota apre forza, durata e glide.'
          : `Tocca una casella per mettere una nota (con la durata scelta sopra), toccala di nuovo per toglierla. Tienila premuta per forza, durata e glide (la nota scivola nella successiva, come il basso 808). ${testi.nome === 'Basso' ? 'Il basso suona' : 'La melodia suona'} una nota alla volta: una nota nuova accorcia quella prima. Blocco scala mostra solo le note che stanno bene nella tonalità.`}
      </p>
      <button
        type="button"
        className="tasto-testo tasto-scelta"
        aria-pressed={sceglie}
        data-aiuto="Acceso, un tocco su una nota apre forza, durata e glide invece di toglierla."
        onClick={() => setSceglie((v) => !v)}
      >
        Scegli forza e glide
      </button>
      {tastiera && (
        <p className="aiuto">
          Tieni premuto un tasto: la nota suona finché non alzi il dito (dalla tastiera del computer: tieni premuto Spazio o Invio). Con Registra acceso il beat parte e quello che suoni si scrive qui sopra, agganciato al sedicesimo più vicino; il giro gira e ogni passaggio aggiunge note. Una nota suonata sopra un'altra la sostituisce.
        </p>
      )}
      <MidiField />
      {tastiera && <Tastiera track={track} blocco={blocco} />}

      <Sheet
        open={notaMenu !== undefined}
        title={
          notaMenu
            ? `${italianPc(midiOf(notaMenu), key)} ${ottava(midiOf(notaMenu))}, battuta ${Math.floor(notaMenu.start / STEP_COUNT) + 1}, step ${(notaMenu.start % STEP_COUNT) + 1}`
            : ''
        }
        onClose={() => apri(null)}
      >
        {notaMenu && <MenuNota track={track} start={notaMenu.start} glideOk={Boolean(findInstrument(sound)?.synth)} onClose={() => apri(null)} />}
      </Sheet>
    </section>
  )
}

/** L'ottava come nel file: La 1 è il La più basso del basso (A1) */
const ottava = (midi: number) => Math.floor(midi / 12) - 1

interface RigaProps {
  midi: number
  nome: string
  /** il nome per VoiceOver, con l'ottava: "Si bemolle 1" */
  parlato: string
  casa: boolean
  fuori: boolean
  bar: number
  track: NoteTrackId
  attivo: boolean
  onTap: Tap
}

const Riga = memo(function Riga({ midi, nome, parlato, casa, fuori, bar, track, attivo, onTap }: RigaProps) {
  return (
    <div className="roll__riga" data-casa={casa || undefined} data-fuori={fuori || undefined}>
      <span className="roll__nome" aria-hidden="true">
        {nome}
      </span>
      {STEPS.map((i) => (
        <Cella key={i} midi={midi} nome={parlato} step={bar * STEP_COUNT + i} track={track} attivo={attivo} onTap={onTap} />
      ))}
    </div>
  )
})

interface CellaProps {
  midi: number
  nome: string
  step: number
  track: NoteTrackId
  attivo: boolean
  onTap: Tap
}

function Cella({ midi, nome, step, track, attivo, onTap }: CellaProps) {
  // una stringa sola: la cella si ridisegna solo se cambia la sua nota
  const stato = useBeat((s) => {
    const n = noteAt(s.project, step, track)
    if (!n || midiOf(n) !== midi) return ''
    return `${n.start === step ? 'inizio' : 'dentro'} ${n.velocity} ${n.glide ? 'glide' : ''}`
  })
  const ora = useBeat((s) => attivo && s.playhead === step)
  const press = useLongPress(() => onTap(midi, step, true))
  const [parte, forza, glide] = stato.split(' ')
  const i = step % STEP_COUNT

  const descrizione = [nome, `step ${i + 1}`]
  if (parte === 'inizio') descrizione.push(`nota ${VELOCITY_NAMES[Number(forza) as Velocity]}${glide ? ', con glide' : ''}`)
  if (parte === 'dentro') descrizione.push('la nota continua: tocca per le opzioni')

  return (
    <button
      type="button"
      className="cella"
      data-parte={parte || undefined}
      data-forza={forza}
      data-ora={ora || undefined}
      data-meta={i < 8 ? 0 : 1}
      data-battito={Math.floor(i / 4) % 2}
      aria-pressed={Boolean(parte)}
      aria-label={descrizione.join(', ')}
      {...press.handlers}
      onClick={(e) => {
        if (!press.consumeLong(e)) onTap(midi, step, false)
      }}
      onKeyDown={(e) => {
        // da tastiera: Maiuscolo + Invio (o il tasto Menu) apre il menu della nota
        if (e.key === 'ContextMenu' || (e.key === 'Enter' && e.shiftKey)) {
          e.preventDefault()
          onTap(midi, step, true)
        }
      }}
    >
      {glide && parte === 'inizio' && (
        <span className="cella__glide" aria-hidden="true">
          ~
        </span>
      )}
    </button>
  )
}

function MenuNota({ track, start, glideOk, onClose }: { track: NoteTrackId; start: number; glideOk: boolean; onClose: () => void }) {
  const nota = useBeat((s) => s.project[track].notes.find((n) => n.start === start))
  const edit = useBeat((s) => s.edit)
  if (!nota) return null
  const cambia = (options: Partial<Note>) => edit((p) => addNote(p, { ...nota, ...options }, track))

  return (
    <>
      <fieldset className="scelta">
        <legend>Forza</legend>
        <div className="scelta__opzioni">
          {FORZE.map((v) => (
            <button key={v} type="button" aria-pressed={nota.velocity === v} onClick={() => edit((p) => setNoteOptions(p, start, { velocity: v }, track))}>
              {VELOCITY_NAMES[v]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="scelta">
        <legend>Durata, in step</legend>
        <div className="scelta__opzioni">
          {DURATE.map((d) => (
            <button key={d} type="button" aria-pressed={nota.length === d} onClick={() => cambia({ length: d })}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        className="tasto-testo tasto-scelta tasto-largo"
        aria-pressed={nota.glide}
        onClick={() => edit((p) => setNoteOptions(p, start, { glide: !nota.glide }, track))}
      >
        Glide
      </button>
      <p className="aiuto">
        {glideOk
          ? 'La nota scivola da quella prima invece di ripartire, come il basso 808 della trap. Funziona se la nota prima finisce dove parte questa.'
          : 'Il glide si sente solo coi suoni sintetizzati: Basso reggae, 808 e Synth lead.'}
      </p>
      <div className="foglio__azioni">
        <button
          type="button"
          className="tasto-testo"
          onClick={() => {
            edit((p) => removeNote(p, start, track))
            onClose()
          }}
        >
          Togli la nota
        </button>
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onClose}>
          Fatto
        </button>
      </div>
    </>
  )
}
