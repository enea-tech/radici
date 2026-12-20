// Da dove vengono suoni, ritmi e programmi (vedi anche i CREDITI.txt in public/samples/)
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
      <h3>Basso, accordi e melodia</h3>
      <p>
        Basso elettrico, chitarra elettrica e sax: campioni di{' '}
        <a href="https://www.karoryfer.com/karoryfer-samples" target="_blank" rel="noreferrer">
          Karoryfer Samples
        </a>
        . Tromba e trombone: campioni della{' '}
        <a href="http://vis.versilstudios.net/vsco-community.html" target="_blank" rel="noreferrer">
          VSCO 2 Community Edition
        </a>{' '}
        di Versilian Studios. Tutti raccolti e ripuliti da Nicholaus P. Brosowsky in{' '}
        <a href="https://github.com/nbrosowsky/tonejs-instruments" target="_blank" rel="noreferrer">
          tonejs-instruments
        </a>
        , con licenza{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
          CC BY 3.0
        </a>
        . Basso reggae, 808, piano elettrico, organo e synth lead sono suoni generati dall'app.
      </p>
      <h3>Ritmi</h3>
      <p>
        I groove pronti, i giri di accordi e le linee di basso sono scritti per Radici seguendo le regole di ogni genere,
        senza copiare canzoni.
      </p>
      <h3>Programmi</h3>
      <ul>
        <li>Tone.js (licenza MIT), il motore audio</li>
        <li>React, Zustand e Vite (licenza MIT)</li>
        <li>Carattere Shrikhand di Jonny Pinhorn (SIL Open Font License)</li>
      </ul>
    </div>
  )
}
