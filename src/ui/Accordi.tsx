// Gli accordi: due caselle per battuta, un ritmo (skank, bubble…) e i giri pronti per stile.
import { useState } from 'react'
import { previewNotes } from '../audio/beatPlayer'
import { chordItalian, chordMidis, chordSpoken, scaleChords } from '../core/music'
import { applyProgression, progressionChords, setChord, setChordRhythm } from '../core/parts'
import type { Progression } from '../core/project'
import { CHORD_RHYTHMS, findRhythm, PROGRESSIONS } from '../data/parts'
import { soundLabel } from '../data/sounds'
import { useBeat } from '../state/useBeat'
import { Sheet } from './Sheet'
import { TonalitaField } from './TonalitaField'

const META = ['prima metà', 'seconda metà']

export function Accordi({ onSound }: { onSound: () => void }) {
  const [casella, setCasella] = useState<number | null>(null)
  const key = useBeat((s) => s.project.key)
  const slots = useBeat((s) => s.project.chords.slots)
  const rhythm = findRhythm(useBeat((s) => s.project.chords.rhythm))
  const sound = useBeat((s) => s.project.chords.sound)
  // la casella che suona adesso: ogni casella dura mezza battuta (8 step)
  const ora = useBeat((s) => (s.playhead < 0 ? -1 : Math.floor(s.playhead / 8)))
  const edit = useBeat((s) => s.edit)
  const giri = PROGRESSIONS.filter((g) => g.scales.includes(key.scale))
  const parlato = (c: string | null) => (c ? chordSpoken(c, key) : 'vuota')

  function usaGiro(g: Progression) {
    const { project } = useBeat.getState()
    const conferma = 'Il giro nuovo sostituisce gli accordi che hai messo. Vuoi continuare?'
    if (project.chords.slots.some(Boolean) && !window.confirm(conferma)) return
    edit((p) => applyProgression(p, g))
  }

  return (
    <section className="pannello-accordi" aria-labelledby="accordi-titolo">
      <div className="pannello__testa">
        <h2 id="accordi-titolo" className="pannello__titolo">
          Accordi
        </h2>
        <button
          type="button"
          className="tasto-testo"
          aria-label={`Suono degli accordi: ${soundLabel(sound)}`}
          data-aiuto="Cambia il suono degli accordi e regola le manopole."
          onClick={onSound}
        >
          {soundLabel(sound)}
        </button>
      </div>
      <TonalitaField />

      <fieldset className="scelta">
        <legend>Giri pronti</legend>
        <div className="giri" data-aiuto="Giri pronti: una fila di accordi già fatta per la tua scala. Un tocco la mette nel giro.">
          {giri.map((g) => (
            <button
              key={g.id}
              type="button"
              className="giro"
              aria-label={`${g.style}: ${dedup(progressionChords(g, key).map((c) => chordSpoken(c, key))).join(', poi ')}`}
              onClick={() => usaGiro(g)}
            >
              <strong>{g.style}</strong>
              <span>{dedup(progressionChords(g, key).map((c) => chordItalian(c, key))).join(' → ')}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="caselle" role="group" aria-label="Accordi del giro" data-aiuto="Due caselle per battuta: tocca per scegliere l’accordo.">
        {Array.from({ length: slots.length / 2 }, (_, b) => (
          <div key={b} className="caselle__battuta">
            <span className="caselle__nome">Battuta {b + 1}</span>
            {[0, 1].map((h) => {
              const i = b * 2 + h
              return (
                <button
                  key={h}
                  type="button"
                  className="casella"
                  data-vuota={!slots[i] || undefined}
                  data-ora={ora === i || undefined}
                  aria-label={`Battuta ${b + 1}, ${META[h]}: ${parlato(slots[i])}. Cambia accordo`}
                  onClick={() => setCasella(i)}
                >
                  {slots[i] ? chordItalian(slots[i], key) : 'vuota'}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <p className="aiuto">
        Ogni battuta ha due caselle, mezza battuta l'una. Tocca una casella per scegliere l'accordo: un accordo è tre note
        insieme. "m" vuol dire minore (malinconico), senza "m" è maggiore (solare).
      </p>

      <fieldset className="scelta">
        <legend>Ritmo</legend>
        <div className="scelta__opzioni scelta__opzioni--a-capo">
          {CHORD_RHYTHMS.map((r) => (
            <button key={r.id} type="button" aria-pressed={rhythm.id === r.id} onClick={() => edit((p) => setChordRhythm(p, r.id))}>
              {r.name}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="aiuto">{rhythm.description}</p>

      <Sheet
        open={casella !== null}
        title={casella !== null ? `Battuta ${Math.floor(casella / 2) + 1}, ${META[casella % 2]}` : ''}
        onClose={() => setCasella(null)}
      >
        {casella !== null && <SceltaAccordo casella={casella} onClose={() => setCasella(null)} />}
      </Sheet>
    </section>
  )
}

/** Toglie le ripetizioni di fila: Lam Lam Rem Rem → Lam Rem */
const dedup = (names: string[]) => names.filter((n, i) => n !== names[i - 1])

function SceltaAccordo({ casella, onClose }: { casella: number; onClose: () => void }) {
  const key = useBeat((s) => s.project.key)
  const attuale = useBeat((s) => s.project.chords.slots[casella])
  const edit = useBeat((s) => s.edit)
  const scegli = (c: string | null) => {
    edit((p) => setChord(p, casella, c))
    if (c) void previewNotes('chords', chordMidis(c), 0.8)
  }

  return (
    <>
      <div className="tasti-accordo" role="group" aria-label="Accordi della scala">
        {scaleChords(key).map((c, i) => (
          <button
            key={c}
            type="button"
            aria-pressed={attuale === c}
            aria-label={chordSpoken(c, key) + (i === 0 ? ', casa' : '')}
            onClick={() => scegli(c)}
          >
            {chordItalian(c, key)}
            {i === 0 && <small>casa</small>}
          </button>
        ))}
      </div>
      <p className="aiuto">Sono i 7 accordi della scala: stanno bene insieme. Toccali per sentirli.</p>
      <div className="foglio__azioni">
        <button type="button" className="tasto-testo" disabled={!attuale} onClick={() => scegli(null)}>
          Lascia vuota
        </button>
        <button type="button" className="tasto-testo tasto-testo--pieno" onClick={onClose}>
          Fatto
        </button>
      </div>
    </>
  )
}
