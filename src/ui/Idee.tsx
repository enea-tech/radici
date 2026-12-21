import { useState } from 'react'
import { play, stopExample } from '../audio/beatPlayer'
import { idea, IDEA_PARTS, type IdeaPart } from '../core/idee'
import { keyName } from '../core/music'
import { setBpm, setSwing } from '../core/project'
import { STILI, findStile } from '../data/stili'
import { useBeat } from '../state/useBeat'

const NOMI: Record<IdeaPart, string> = { drums: 'Batteria', bass: 'Basso', chords: 'Accordi', lead: 'Melodia' }

/** Il generatore di idee: scrive nel pattern aperto le parti scelte, nello stile scelto. Annulla torna indietro */
export function Idee() {
  const [stile, setStile] = useState(STILI[0].id)
  const [parti, setParti] = useState<IdeaPart[]>(['drums', 'bass', 'chords'])
  const [fatte, setFatte] = useState(0)
  const [fatto, setFatto] = useState('')
  const pattern = useBeat((s) => s.project.pattern)
  const key = useBeat((s) => s.project.key)
  const { edit, undo } = useBeat.getState()
  const rule = findStile(stile)

  const cambiaParte = (p: IdeaPart) => setParti((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : IDEA_PARTS.filter((x) => x === p || ps.includes(x))))

  function dammi() {
    if (!parti.length) return
    stopExample()
    // un seme nuovo ogni volta: con lo stesso seme uscirebbe la stessa idea
    const seed = Math.floor(Math.random() * 2 ** 31)
    edit((p) => idea(p, rule, parti, seed))
    setFatte((n) => n + 1)
    setFatto(`Idea ${rule.name} nel pattern ${pattern}: ${parti.map((p) => NOMI[p].toLowerCase()).join(', ')}. Non ti piace? "Un’altra idea", oppure Annulla.`)
    void play()
  }

  function annulla() {
    undo()
    // un Annulla solo: un altro tocco toglierebbe anche le modifiche fatte prima dell'idea
    setFatte(0)
    setFatto('Tornato come prima.')
  }

  function usaTempo() {
    edit((p) => setSwing(setBpm(p, rule.bpm), rule.swing))
    setFatto(`Velocità ${rule.bpm} BPM e swing ${rule.swing}%, per tutta la canzone.`)
  }

  return (
    <div className="idee">
      <p>Scegli uno stile e le parti: l’app inventa un’idea che segue le regole del genere. Poi la cambi come vuoi.</p>
      <fieldset className="scelta">
        <legend>Stile</legend>
        <div className="impara__scelte">
          {STILI.map((s) => (
            <button key={s.id} type="button" aria-pressed={stile === s.id} onClick={() => setStile(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="scelta">
        <legend>Parti da inventare</legend>
        <div className="impara__scelte impara__scelte--parti">
          {IDEA_PARTS.map((p) => (
            <button key={p} type="button" aria-pressed={parti.includes(p)} onClick={() => cambiaParte(p)}>
              {NOMI[p]}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="aiuto">
        Scrive nel pattern {pattern}, in {keyName(key)}: le parti non scelte restano come sono. Con la batteria cambia anche il kit, con basso e
        accordi il loro suono.
      </p>
      <div className="impara__azioni">
        <button type="button" className="tasto-testo tasto-testo--pieno" aria-disabled={!parti.length} onClick={dammi}>
          {fatte ? 'Un’altra idea' : 'Dammi un’idea'}
        </button>
        {fatte > 0 && (
          <button type="button" className="tasto-testo" onClick={annulla}>
            Annulla
          </button>
        )}
      </div>
      <button type="button" className="tasto-testo tasto-largo" onClick={usaTempo}>
        Usa velocità e swing del genere ({rule.bpm} BPM, swing {rule.swing}%)
      </button>
      <p className="aiuto" role="status">
        {parti.length ? fatto : 'Scegli almeno una parte.'}
      </p>
    </div>
  )
}
