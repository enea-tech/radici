import { useRef, useState } from 'react'
import { setSongMode } from '../audio/beatPlayer'
import { songSeconds } from '../audio/exportWav'
import { PATTERN_IDS, SONG_MAX, type PatternId } from '../core/project'
import { addBlock, clearPattern, copyPattern, hasNotes, moveBlock, patternContent, removeBlock } from '../core/song'
import { useBeat } from '../state/useBeat'
import { Sheet } from './Sheet'

const minuti = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/** La finestra Canzone: i pattern in fila, come intro, strofa e ritornello */
export function Canzone({ open, onClose, onImpara }: { open: boolean; onClose: () => void; onImpara: () => void }) {
  return (
    <Sheet open={open} title="Canzone" onClose={onClose} onAiuto={onImpara} aiuto="Impara: come funzionano pattern e canzone">
      {open && <Fila onClose={onClose} />}
    </Sheet>
  )
}

function Fila({ onClose }: { onClose: () => void }) {
  const project = useBeat((s) => s.project)
  const canzone = useBeat((s) => s.playMode === 'canzone')
  const ora = useBeat((s) => s.songBlock)
  const edit = useBeat((s) => s.edit)
  const [scelto, setScelto] = useState<number | null>(null)
  // cosa è appena cambiato, letto anche da VoiceOver
  const [fatto, setFatto] = useState('')
  const fila = useRef<HTMLOListElement>(null)
  const { song, pattern } = project
  const blocco = scelto !== null && scelto < song.length ? scelto : null
  const piena = song.length >= SONG_MAX

  // i tasti che non si possono usare restano col fuoco (aria-disabled): con "disabled" VoiceOver tornerebbe in cima
  function sposta(delta: -1 | 1) {
    if (blocco === null || blocco + delta < 0 || blocco + delta >= song.length) return
    edit((p) => moveBlock(p, blocco, delta))
    setScelto(blocco + delta)
    setFatto(`Blocco ${song[blocco]} spostato in posizione ${blocco + delta + 1}.`)
  }

  function togli() {
    if (blocco === null || song.length === 1) return
    edit((p) => removeBlock(p, blocco))
    setScelto(null)
    setFatto(`Blocco ${blocco + 1} tolto: restano ${song.length - 1} blocchi.`)
    fila.current?.focus() // il gruppo dei tasti sparisce: il fuoco va sulla fila
  }

  function aggiungi(id: PatternId) {
    if (piena) return
    edit((p) => addBlock(p, id))
    setFatto(`Aggiunto ${id}: ${song.length + 1} blocchi.`)
  }

  function copiaIn(id: PatternId) {
    const pieno = hasNotes(patternContent(project, id))
    if (pieno && !window.confirm(`Il pattern ${id} ha già delle note: copiando ${pattern} le perde. Vuoi continuare?`)) return
    edit((p) => copyPattern(p, id))
    setFatto(`${pattern} copiato in ${id}.`)
  }

  function svuota() {
    if (!window.confirm(`Tolgo tutte le note del pattern ${pattern}? I suoni restano.`)) return
    edit(clearPattern)
    setFatto(`Pattern ${pattern} svuotato.`)
  }

  return (
    <>
      <button type="button" className="tasto-testo tasto-scelta" aria-pressed={canzone} onClick={() => setSongMode(!canzone)}>
        Suona la canzone
      </button>
      <p className="aiuto">
        {canzone
          ? 'Play suona i blocchi in fila, uno dopo l’altro, e alla fine ricomincia.'
          : 'Spento: Play ripete il pattern aperto, come sempre.'}
      </p>

      <h3 className="scheda__gruppo">
        I blocchi in fila: {song.length}, durata {minuti(songSeconds(project))}
      </h3>
      <ol className="canzone__fila" aria-label="Blocchi della canzone" ref={fila} tabIndex={-1}>
        {song.map((id, i) => (
          <li key={i}>
            <button
              type="button"
              className="blocco"
              aria-pressed={blocco === i}
              data-ora={(canzone && ora === i) || undefined}
              aria-label={`Blocco ${i + 1}: pattern ${id}${canzone && ora === i ? ', suona adesso' : ''}`}
              onClick={() => setScelto(blocco === i ? null : i)}
            >
              <span className="blocco__n" aria-hidden="true">
                {i + 1}
              </span>
              {id}
            </button>
          </li>
        ))}
      </ol>
      {blocco !== null ? (
        <div className="canzone__azioni" role="group" aria-label={`Blocco ${blocco + 1}`}>
          <button type="button" className="tasto-testo" aria-disabled={blocco === 0} onClick={() => sposta(-1)}>
            Prima
          </button>
          <button type="button" className="tasto-testo" aria-disabled={blocco === song.length - 1} onClick={() => sposta(1)}>
            Dopo
          </button>
          <button type="button" className="tasto-testo" aria-disabled={song.length === 1} onClick={togli}>
            Togli
          </button>
        </div>
      ) : (
        <p className="aiuto">Tocca un blocco per spostarlo prima o dopo, o per toglierlo.</p>
      )}

      <fieldset className="scelta">
        <legend>Aggiungi in fondo</legend>
        <div className="scelta__opzioni">
          {PATTERN_IDS.map((id) => (
            <button key={id} type="button" aria-label={`Aggiungi il pattern ${id}`} aria-disabled={piena} onClick={() => aggiungi(id)}>
              {id}
            </button>
          ))}
        </div>
      </fieldset>
      {piena && <p className="aiuto">La canzone è al completo: {SONG_MAX} blocchi.</p>}

      <fieldset className="scelta">
        <legend>Copia il pattern aperto ({pattern}) in…</legend>
        <div className="scelta__opzioni">
          {PATTERN_IDS.filter((id) => id !== pattern).map((id) => (
            <button key={id} type="button" aria-label={`Copia ${pattern} in ${id}`} onClick={() => copiaIn(id)}>
              {id}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="aiuto">
        Un esempio: intro A, strofa B B, ritornello C, ancora strofa B e ritornello C. Fai la strofa, copiala nel ritornello e cambia
        qualcosa: un altro kit, più note, il basso che sale.
      </p>

      <p className="stato" role="status">
        {fatto}
      </p>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" onClick={svuota}>
          Svuota il pattern {pattern}
        </button>
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onClose}>
          Fatto
        </button>
      </div>
    </>
  )
}
