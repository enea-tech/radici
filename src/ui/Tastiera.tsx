// La tastiera da suonare col dito, attaccata in fondo allo schermo: solo le note della scala (2 file, come GarageBand)
// oppure un pianoforte di un'ottava. Con Registra acceso quello che suoni finisce nel piano roll.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { noteOff, noteOn, previewNotes, toggleRecording } from '../audio/beatPlayer'
import { isAudioRunning, unlockAudio } from '../audio/engine'
import { connectMidi, midiSupported, useMidi } from '../audio/midi'
import { italianPc, mod12, rootPc, SCALES, spokenPc, type Key } from '../core/music'
import { NOTE_RANGE, trackBase } from '../core/parts'
import type { NoteTrackId } from '../core/project'
import { useBeat } from '../state/useBeat'

/** i tasti neri del pianoforte: la mezza colonna (di 14) dove comincia ognuno; null = tra Mi e Fa non c'è */
const NERI = [2, 4, null, 8, 10, 12] as const
const BIANCHI = [0, 2, 4, 5, 7, 9, 11]

const ottava = (midi: number) => Math.floor(midi / 12) - 1
const nomeLungo = (midi: number, key: Key) => `${spokenPc(midi, key)} ${ottava(midi)}`

interface Props {
  track: NoteTrackId
  /** come il Blocco scala del piano roll: solo note della scala, o tutte e 12 */
  blocco: boolean
}

export function Tastiera({ track, blocco }: Props) {
  const key = useBeat((s) => s.project.key)
  const recording = useBeat((s) => s.recording)
  const [salto, setSalto] = useState(0) // ottave in su o in giù

  const { min, max } = NOTE_RANGE[track]
  const base = trackBase(key, track)
  // scala = 2 ottave dalla nota di casa, pianoforte = un'ottava dal Do più vicino alla nota di casa
  const doVicino = base - mod12(base) + (mod12(base) > 6 ? 12 : 0)
  const note = (s: number) =>
    blocco
      ? [0, 12].flatMap((o) => SCALES[key.scale].map((i) => base + 12 * s + o + i))
      : Array.from({ length: 12 }, (_, i) => doVicino + 12 * s + i)
  const entra = (s: number) => note(s).every((m) => m >= min && m <= max)
  const tasti = note(entra(salto) ? salto : 0)
  const tasto = (midi: number, extra?: { nero?: boolean; colonna?: number }) => (
    <Tasto
      key={midi}
      midi={midi}
      track={track}
      nome={italianPc(midi, key)}
      parlato={nomeLungo(midi, key) + (mod12(midi) === rootPc(key.root) ? ', nota di casa' : '')}
      casa={mod12(midi) === rootPc(key.root)}
      {...extra}
    />
  )

  return (
    <div className="tastiera" role="group" aria-label={`Tastiera, da ${nomeLungo(tasti[0], key)}`}>
      <div className="tastiera__testa">
        {/* aria-disabled e non disabled: il tasto al limite tiene il focus invece di perderlo */}
        <button type="button" className="tasto-testo" aria-disabled={!entra(salto - 1)} onClick={() => entra(salto - 1) && setSalto(salto - 1)}>
          Ottava −
        </button>
        <button type="button" className="tasto-testo" aria-disabled={!entra(salto + 1)} onClick={() => entra(salto + 1) && setSalto(salto + 1)}>
          Ottava +
        </button>
        <button
          type="button"
          className="tasto-testo registra"
          aria-pressed={recording}
          data-aiuto="Registra: fa partire il beat e scrive nel piano roll quello che suoni, a ogni giro."
          onClick={toggleRecording}
        >
          <span className="registra__pallino" aria-hidden="true" />
          Registra
        </button>
      </div>

      {blocco ? (
        // in alto le note più acute, come nel piano roll
        <div className="tastiera__scala">{[...tasti.slice(7), ...tasti.slice(0, 7)].map((m) => tasto(m))}</div>
      ) : (
        <div className="tastiera__piano">
          {/* prima i bianchi: VoiceOver li legge in ordine, la griglia mette i neri sopra */}
          {BIANCHI.map((n, i) => tasto(tasti[n], { colonna: i * 2 + 1 }))}
          {NERI.map((colonna, i) => colonna !== null && tasto(tasti[BIANCHI[i] + 1], { nero: true, colonna }))}
        </div>
      )}
    </div>
  )
}

interface TastoProps {
  midi: number
  track: NoteTrackId
  nome: string
  parlato: string
  casa: boolean
  nero?: boolean
  /** solo nel pianoforte: la mezza colonna dove comincia il tasto */
  colonna?: number
}

function Tasto({ midi, track, nome, parlato, casa, nero, colonna }: TastoProps) {
  const [acceso, setAcceso] = useState(false)
  const tenuto = useRef(false)
  const suonato = useRef(false) // il click che segue il dito non deve suonare una seconda volta
  const giu = () => {
    tenuto.current = true
    setAcceso(true)
    noteOn(track, midi, 3)
  }
  const lascia = () => {
    if (!tenuto.current) return
    tenuto.current = false
    setAcceso(false)
    noteOff(track, midi)
  }
  const su = () => {
    lascia()
    // su iPhone l'audio si accende solo quando il dito si alza: se non era acceso, dal secondo tocco si sente
    if (!isAudioRunning()) void unlockAudio().catch(() => undefined)
  }
  const invio = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  // il tasto sparisce mentre è tenuto (Ottava, tastiera chiusa): la nota si ferma
  useEffect(() => () => {
    if (tenuto.current) noteOff(track, midi)
  }, [track, midi])

  return (
    <button
      type="button"
      className="tasto-nota"
      data-casa={casa || undefined}
      data-nero={nero || undefined}
      data-giu={acceso || undefined}
      style={colonna ? { gridColumn: `${colonna} / span 2` } : undefined}
      aria-label={parlato}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return
        suonato.current = true
        giu()
        // il dito che scivola fuori dal tasto non lo lascia: la nota finisce quando si alza
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // un tocco già finito non si cattura: la nota suona lo stesso
        }
      }}
      onPointerUp={su}
      onPointerCancel={su}
      onLostPointerCapture={lascia}
      onBlur={lascia}
      onClick={() => {
        // il doppio tocco di VoiceOver arriva solo come click: la nota si sente per un attimo
        if (!suonato.current) void previewNotes(track, [midi], 0.4)
        suonato.current = false
      }}
      onKeyDown={(e) => {
        if (!invio(e)) return
        e.preventDefault()
        if (!e.repeat) giu()
      }}
      onKeyUp={(e) => {
        if (!invio(e)) return
        e.preventDefault() // niente click dopo lo Spazio: la nota è già suonata
        su()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {nome}
      <span className="tasto-nota__ottava" aria-hidden="true">
        {ottava(midi)}
      </span>
    </button>
  )
}

/** La tastiera MIDI: un tasto sul computer, una riga di spiegazione dove il browser non la vede */
export function MidiField() {
  const { status, inputs } = useMidi()
  if (!midiSupported()) {
    return <p className="aiuto">La tastiera MIDI si collega solo dal computer, con Chrome o Edge: su iPhone nessun browser la vede.</p>
  }
  const testo = {
    spento: 'Le note della tastiera MIDI vanno nella traccia che stai guardando, Basso o Melodia, e registrano come i tasti sullo schermo.',
    attesa: 'Rispondi alla domanda del browser per usare la tastiera MIDI…',
    collegato: inputs.length ? `Tastiera MIDI collegata: ${inputs.join(', ')}.` : 'Nessuna tastiera MIDI trovata: collegala col cavo USB, si accende da sola.',
    negato: 'Il browser non ha dato il permesso. Lo cambi dal lucchetto accanto all’indirizzo, poi ricarica la pagina.',
  }[status]
  return (
    <div className="midi">
      {status !== 'collegato' && (
        <button type="button" className="tasto-testo" disabled={status === 'attesa'} onClick={() => void connectMidi()}>
          Collega tastiera MIDI
        </button>
      )}
      <p className="aiuto" role="status">
        {testo}
      </p>
    </div>
  )
}
