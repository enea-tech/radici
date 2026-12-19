import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as Tone from 'tone'
import { isAudioSupported, unlockAudio } from './audio/engine'
import './ui/hello.css'

const SONAGLI = Array.from({ length: 10 }, (_, i) => i)

type Stato = 'spento' | 'acceso' | 'errore' | 'nonSupportato'

const MESSAGGI: Record<Stato, string> = {
  spento: "Tocca il tamburello per accendere l'audio.",
  acceso: 'Audio acceso. Se non senti niente, alza il volume.',
  errore: "L'audio non è partito. Tocca di nuovo il tamburello.",
  nonSupportato: 'Questo browser non può suonare. Apri Radici con Safari o Chrome aggiornati.',
}

export default function App() {
  const synthRef = useRef<Tone.Synth | null>(null)
  const [colpi, setColpi] = useState(0)
  const [stato, setStato] = useState<Stato>(() => (isAudioSupported() ? 'spento' : 'nonSupportato'))

  // Libera il sintetizzatore quando la pagina viene chiusa
  useEffect(
    () => () => {
      synthRef.current?.dispose()
      synthRef.current = null
    },
    [],
  )

  async function suona() {
    if (stato === 'nonSupportato') return
    try {
      await unlockAudio()
      synthRef.current ??= new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.01, decay: 0.4, sustain: 0.15, release: 1.2 },
        volume: -6,
      }).toDestination()
      synthRef.current.triggerAttackRelease('A3', '4n')
      setColpi((n) => n + 1)
      setStato('acceso')
    } catch (errore) {
      console.error('Audio non avviato:', errore)
      setStato('errore')
    }
  }

  return (
    <main className="hello">
      <header>
        <h1 className="hello__titolo">Radici</h1>
        <p className="hello__sottotitolo">Beat reggae, dancehall, reggaeton e rap, con i colori del Sud.</p>
      </header>

      <div className="hello__palco">
        <button type="button" className="tamburello" onClick={suona}>
          {/* key: a ogni colpo il tamburello si ricrea e l'animazione riparte */}
          <span className="tamburello__corpo" key={colpi} data-suonato={colpi > 0}>
            {SONAGLI.map((i) => (
              <span key={i} className="sonaglio" style={{ '--i': i } as CSSProperties} />
            ))}
            <span className="tamburello__pelle">Suona</span>
          </span>
        </button>
        <p className="hello__stato" role="status" data-errore={stato === 'errore' || stato === 'nonSupportato'}>
          {MESSAGGI[stato]}
        </p>
      </div>

      <p className="hello__piede">Qui nascerà la tua drum machine.</p>
    </main>
  )
}
