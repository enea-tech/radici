import { useCallback, useState } from 'react'
import { isAudioSupported } from './audio/engine'
import { STEP_COUNT, type ChannelId, type RowId } from './core/project'
import { GROOVES } from './data/grooves'
import { useBeat, type AudioStatus } from './state/useBeat'
import { Accordi } from './ui/Accordi'
import { Canzone } from './ui/Canzone'
import { Credits } from './ui/Credits'
import { Dub } from './ui/Dub'
import { FileBar } from './ui/FileBar'
import { Mixer } from './ui/Mixer'
import { AnnullaRipeti, PatternBar } from './ui/PatternBar'
import { PianoRoll } from './ui/PianoRoll'
import { Sampler } from './ui/Sampler'
import { Sheet } from './ui/Sheet'
import { SoundSheet } from './ui/SoundSheet'
import { StepGrid } from './ui/StepGrid'
import { StepMenu, type MenuTarget } from './ui/StepMenu'
import { Tamburello } from './ui/Tamburello'
import { GrooveField, TempoFields } from './ui/TransportBar'
import './ui/app.css'

const MESSAGGI: Record<AudioStatus, string> = {
  spento: 'Tocca Play per sentire il beat.',
  carica: 'Carico i suoni…',
  suona: '',
  errore: "L'audio non è partito: controlla la connessione e tocca di nuovo Play.",
  nonSupportato: 'Questo browser non può suonare. Apri Radici con Safari o Chrome aggiornati.',
}

function StatoAudio() {
  const audio = useBeat((s) => (isAudioSupported() ? s.audio : 'nonSupportato'))
  const errore = audio === 'errore' || audio === 'nonSupportato'
  return (
    <p className="stato" role="status" data-errore={errore || undefined}>
      {MESSAGGI[audio]}
    </p>
  )
}

interface NotaProps {
  sceglie: boolean
  onSceglie: () => void
}

function NotaGroove({ sceglie, onSceglie }: NotaProps) {
  const grooveId = useBeat((s) => s.grooveId)
  const groove = GROOVES.find((g) => g.id === grooveId)
  return (
    <div className="nota">
      {groove && (
        <p>
          <strong>{groove.name}</strong>, {groove.style}, {groove.bpm} BPM. {groove.description}
        </p>
      )}
      <p className="aiuto">
        {sceglie
          ? 'Ora un tocco su uno step apre forza e raffica. Tocca di nuovo il tasto qui sotto per tornare ad accendere e spegnere.'
          : 'Tocca uno step per accenderlo o spegnerlo. Per forza e raffica tienilo premuto (col mouse: tasto destro; da tastiera: Maiuscolo + Invio) oppure usa il tasto qui sotto.'}
      </p>
      <button type="button" className="tasto-testo tasto-scelta" aria-pressed={sceglie} onClick={onSceglie}>
        Scegli forza e raffica
      </button>
    </div>
  )
}

type Vista = 'batteria' | 'basso' | 'accordi' | 'melodia' | 'sampler' | 'mixer' | 'dub'
const VISTE: { id: Vista; nome: string }[] = [
  { id: 'batteria', nome: 'Batteria' },
  { id: 'basso', nome: 'Basso' },
  { id: 'accordi', nome: 'Accordi' },
  { id: 'melodia', nome: 'Melodia' },
  { id: 'sampler', nome: 'Sampler' },
  { id: 'mixer', nome: 'Mixer' },
  { id: 'dub', nome: 'Dub' },
]

export default function App() {
  const [vista, setVista] = useState<Vista>('batteria')
  const [pagina, setPagina] = useState<0 | 1>(0)
  const [battuta, setBattuta] = useState(0)
  const [notaMenu, setNotaMenu] = useState<number | null>(null)
  const [segui, setSegui] = useState(true)
  const [menu, setMenu] = useState<MenuTarget | null>(null)
  const [crediti, setCrediti] = useState(false)
  const [sceglie, setSceglie] = useState(false)
  const [suono, setSuono] = useState<ChannelId | null>(null)
  const [canzone, setCanzone] = useState(false)
  const bars = useBeat((s) => s.project.bars)

  // pagina e battuta dello step che suona: cambiano solo due volte per battuta
  const paginaSuono = useBeat((s) => (s.playhead < 0 ? null : s.playhead % STEP_COUNT < 8 ? 0 : 1))
  const battutaSuono = useBeat((s) => (s.playhead < 0 ? null : Math.floor(s.playhead / STEP_COUNT)))
  let paginaVista = segui && paginaSuono !== null ? paginaSuono : pagina
  let battutaVista = Math.min(segui && battutaSuono !== null ? battutaSuono : battuta, bars - 1)
  // col menu aperto la pagina resta ferma: alla chiusura lo step di partenza deve essere ancora visibile
  if (menu) paginaVista = menu.step < 8 ? 0 : 1
  if (notaMenu !== null && (vista === 'basso' || vista === 'melodia')) {
    paginaVista = notaMenu % STEP_COUNT < 8 ? 0 : 1
    battutaVista = Math.floor(notaMenu / STEP_COUNT)
  }

  const apriMenu = useCallback((id: RowId, step: number) => setMenu({ id, step }), [])
  const chiudiMenu = useCallback(() => setMenu(null), [])
  // dal menu dello step si passa alla scheda Suono: una finestra alla volta
  const apriSuono = useCallback((id: ChannelId) => {
    setMenu(null)
    setSuono(id)
  }, [])

  function scegliPagina(p: 0 | 1) {
    setPagina(p)
    setBattuta(battutaVista)
    setSegui(false)
  }

  function scegliBattuta(b: number) {
    setBattuta(b)
    setPagina(paginaVista)
    setSegui(false)
  }

  return (
    <div className="app" data-vista={vista}>
      <FileBar />
      <header className="trasporto">
        <Tamburello />
        <div className="trasporto__testa">
          <GrooveField />
          <StatoAudio />
        </div>
        <TempoFields />
      </header>

      <PatternBar segui={segui} onScelta={() => setSegui(false)} onCanzone={() => setCanzone(true)} />

      <div className="barra">
        <div className="segmenti segmenti--vista" role="group" aria-label="Cosa vedere">
          {VISTE.map((v) => (
            <button key={v.id} type="button" data-vista={v.id} aria-pressed={vista === v.id} onClick={() => setVista(v.id)}>
              {v.nome}
            </button>
          ))}
        </div>
        <div className="segmenti segmenti--pagine" role="group" aria-label="Pagina degli step">
          <button type="button" aria-pressed={paginaVista === 0} aria-label="Step 1-8" onClick={() => scegliPagina(0)}>
            1-8
          </button>
          <button type="button" aria-pressed={paginaVista === 1} aria-label="Step 9-16" onClick={() => scegliPagina(1)}>
            9-16
          </button>
          <button
            type="button"
            className="segui"
            aria-pressed={segui}
            aria-label="Segui: la pagina va dietro allo step che suona"
            onClick={() => setSegui((s) => !s)}
          >
            Segui
          </button>
        </div>
        <AnnullaRipeti />
      </div>

      <main className="pannelli">
        <section className="pannello-griglia" aria-label="Batteria">
          <StepGrid page={paginaVista} onMenu={apriMenu} onTap={sceglie ? apriMenu : undefined} onSound={apriSuono} />
          <NotaGroove sceglie={sceglie} onSceglie={() => setSceglie((v) => !v)} />
        </section>
        <PianoRoll
          track="bass"
          attivo={vista === 'basso'}
          page={paginaVista}
          bar={battutaVista}
          onBar={scegliBattuta}
          onMenu={setNotaMenu}
          onSound={() => setSuono('bass')}
        />
        <Accordi onSound={() => setSuono('chords')} />
        <PianoRoll
          track="lead"
          attivo={vista === 'melodia'}
          page={paginaVista}
          bar={battutaVista}
          onBar={scegliBattuta}
          onMenu={setNotaMenu}
          onSound={() => setSuono('lead')}
        />
        <Sampler
          attivo={vista === 'sampler'}
          page={paginaVista}
          onMenu={apriMenu}
          onTap={sceglie ? apriMenu : undefined}
          onSound={apriSuono}
        />
        <Mixer onSound={apriSuono} />
        <Dub attivo={vista === 'dub'} />
      </main>

      <footer className="piede">
        <button type="button" className="tasto-testo" onClick={() => setCrediti(true)}>
          Crediti
        </button>
      </footer>

      <StepMenu target={menu} onClose={chiudiMenu} onSound={apriSuono} />
      <SoundSheet id={suono} onClose={() => setSuono(null)} />
      <Canzone open={canzone} onClose={() => setCanzone(false)} />
      <Sheet open={crediti} title="Crediti" onClose={() => setCrediti(false)}>
        <Credits />
        <div className="foglio__azioni">
          <button type="button" className="tasto-testo tasto-testo--pieno" onClick={() => setCrediti(false)}>
            Chiudi
          </button>
        </div>
      </Sheet>
    </div>
  )
}
