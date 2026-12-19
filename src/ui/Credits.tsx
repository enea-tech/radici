// Da dove vengono suoni, ritmi e programmi (vedi anche public/samples/tr808/CREDITI.txt)
export function Credits() {
  return (
    <div className="crediti">
      <h3>Batteria</h3>
      <p>
        Campioni della Roland TR-808 registrati da Michael Fischer nel 1994 da una 808 vera e da lui dichiarati liberi
        ("absolutely free"). I file vengono da{' '}
        <a href="https://github.com/smpldsnds/drum-machines" target="_blank" rel="noreferrer">
          smpldsnds/drum-machines
        </a>

        . Bongo, darbuka e tamburello sono suoni generati dall'app.
      </p>
      <h3>Ritmi</h3>
      <p>I groove pronti sono scritti per Radici seguendo le regole di ogni genere, senza copiare canzoni.</p>
      <h3>Programmi</h3>
      <ul>
        <li>Tone.js (licenza MIT), il motore audio</li>
        <li>React, Zustand e Vite (licenza MIT)</li>
        <li>Carattere Shrikhand di Jonny Pinhorn (SIL Open Font License)</li>
      </ul>
    </div>
  )
}
