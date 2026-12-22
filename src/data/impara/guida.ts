// La Guida all'uso dell'app: capitoli brevi con "Portami lì", e le tappe del giro guidato.
import type { Vista } from './esempi'

export interface Capitolo {
  id: string
  titolo: string
  testo: string[]
  vista?: Vista
}

export const CAPITOLI: Capitolo[] = [
  {
    id: 'primi-passi',
    titolo: 'Primi passi',
    testo: [
      'Tocca il tamburello per sentire il beat: Play e Stop. I sonagli si accendono con lo step che suona.',
      'In alto scegli un groove pronto (un ritmo già fatto) e la velocità. Sotto ci sono i pattern A-D e le viste: Batteria, Basso, Accordi, Melodia, Sampler, Mixer, Dub.',
      'Hai sbagliato? ↶ annulla e ↷ ripete. Ogni "?" spiega la vista che hai aperto.',
    ],
    vista: 'batteria',
  },
  {
    id: 'batteria',
    titolo: 'Batteria',
    testo: [
      'Ogni riga è un tamburo, ogni casella uno step (un sedicesimo di battuta). Tocca una casella per accenderla o spegnerla.',
      'Tieni premuto uno step (col mouse: tasto destro) per scegliere la forza (piano, medio, forte) e la raffica (2-4 colpi nello stesso step). Se preferisci, usa il tasto "Scegli forza e raffica".',
      'Sul telefono in verticale vedi 8 step alla volta: 1-8 e 9-16. Segui fa andare la pagina dietro allo step che suona.',
    ],
    vista: 'batteria',
  },
  {
    id: 'basso-accordi',
    titolo: 'Basso e accordi',
    testo: [
      'Nella vista Accordi scegli la tonalità e un giro pronto, oppure tocca le caselle e metti gli accordi a mano (due per battuta). Il ritmo decide come suonano: skank, bubble, lungo…',
      'Nella vista Basso ogni riga è una nota, ogni colonna uno step. "Basso dagli accordi" scrive una linea che segue gli accordi, nello stile che scegli.',
      'Il giro di basso e accordi può durare 1, 2 o 4 battute; la batteria si ripete sotto.',
    ],
    vista: 'accordi',
  },
  {
    id: 'melodia',
    titolo: 'Melodia e tastiera',
    testo: [
      'La vista Melodia funziona come il basso, due ottave sopra. Il suono lo scegli tra synth lead, tromba, sax e trombone.',
      'Il tasto Tastiera apre una tastiera da suonare in fondo allo schermo. Con Blocco scala ci sono solo le note giuste.',
      'Registra (il pallino rosso) fa partire il beat: quello che suoni sulla tastiera si scrive da solo nel piano roll, a ogni giro.',
    ],
    vista: 'melodia',
  },
  {
    id: 'canzone',
    titolo: 'Canzone e pattern',
    testo: [
      'Un pattern è una sezione del beat, con note e suoni suoi: per esempio A strofa e B ritornello. Tocca una lettera per modificarla.',
      'Nella finestra Canzone metti i pattern in fila (A A B B A…) e accendi "Suona la canzone". Da lì copi anche il pattern aperto in un altro.',
      'Velocità, swing, tonalità e mix valgono per tutta la canzone.',
    ],
    vista: 'batteria',
  },
  {
    id: 'sampler',
    titolo: 'Sampler',
    testo: [
      'Apri un file audio o registra col microfono (meglio con le cuffie). Il suono si taglia in 8 o 16 pezzi, uno per pad.',
      'Tocca un pad per sentirlo e sceglierlo; −/+ spostano l’inizio del pezzo. "Sui colpi" taglia dove il suono batte più forte.',
      'Nella griglia sotto i pad, ogni riga è un pad: accendi gli step come nella batteria.',
    ],
    vista: 'sampler',
  },
  {
    id: 'dub',
    titolo: 'Dub e mix',
    testo: [
      'Nel Mixer ogni traccia ha volume, M (mute) e S (solo). Tocca il nome di una traccia per la scheda Suono: manopole, EQ ed effetti.',
      'Nella vista Dub suoni gli effetti dal vivo: filtro a mano, lancio d’eco, sirena, colpo di molla. Registra il mix salva l’esibizione in un file.',
    ],
    vista: 'dub',
  },
  {
    id: 'salvare',
    titolo: 'Salvare ed esportare',
    testo: [
      'Salva tiene il beat nell’app (la prima volta chiede il nome). Toccando il nome in alto trovi I miei beat: apri, rinomina, duplica, scarica, elimina.',
      'Nel menu File: beat nuovo, salva con nome, scarica o apri il file del beat, esporta l’audio in WAV (da mandare su WhatsApp, per esempio).',
      'Ogni tanto scarica il file del beat: è la copia di sicurezza.',
    ],
  },
  {
    id: 'claude',
    titolo: 'Lavorare con Claude',
    testo: [
      'Claude non può sentire il beat, ma sa leggerlo nota per nota. Nel menu File tocca "Manda a Claude…", scrivi nelle Note per Claude cosa vuoi (per esempio "ritornello più carico nel pattern B"), poi "Copia il testo" e incollalo nella chat di Claude.',
      'Claude risponde con il beat modificato. Copia la sua risposta, torna in Radici e tocca File, "Importa da Claude…", Incolla e Controlla: vedi cosa cambia, e con "Senti prima" lo ascolti senza toccare il tuo beat.',
      '"Usa questa versione" la mette al posto della tua, ma la tua non si perde: resta in "Versioni del beat…", come le foto di un quadro mentre lo dipingi. Anche ↶ la toglie subito.',
      'Senza copia e incolla: nel menu File tocca "Radici online…" e collega l’app una volta (entri con GitHub). Da lì i beat salvati vanno anche online, e su claude.ai aggiungi Radici come connettore. In chat chiedi per esempio "fammi il pattern B più carico in Sole di Lecce": Claude prepara una proposta, e in Radici compare la striscia "Claude ha preparato una versione…". Tocca Controlla, senti prima e decidi tu.',
    ],
  },
]

/** Una tappa del giro guidato: il tasto con data-tour = id si illumina */
export interface Tappa {
  id: string
  titolo: string
  testo: string
  /** il tasto c'è solo sugli schermi stretti (sotto i 700 px), dove si vedono 8 step alla volta */
  soloStretto?: true
}

export const TAPPE: Tappa[] = [
  { id: 'play', titolo: 'Play e Stop', testo: 'Il tamburello fa partire e ferma il beat. I sonagli si accendono con lo step che suona.' },
  { id: 'groove', titolo: 'Groove pronto', testo: 'Un ritmo di batteria già fatto, con i suoi suoni e la sua velocità. Ottimo per cominciare.' },
  { id: 'tempo', titolo: 'Velocità e swing', testo: 'BPM = battiti al minuto. Lo swing fa dondolare il ritmo. Valgono per tutta la canzone.' },
  { id: 'pattern', titolo: 'Pattern A-D', testo: 'Quattro sezioni del beat, ognuna con note e suoni suoi: strofa, ritornello…' },
  { id: 'canzone', titolo: 'Canzone', testo: 'Qui metti i pattern in fila per fare la canzone intera.' },
  { id: 'viste', titolo: 'Le viste', testo: 'Scegli cosa modificare: batteria, basso, accordi, melodia, sampler, mixer, effetti dub.' },
  { id: 'griglia', titolo: 'La griglia', testo: 'Ogni casella è uno step. Tocca per accendere; tieni premuto per forza e raffica.' },
  {
    id: 'segui',
    titolo: 'Segui',
    testo: 'La pagina degli step va dietro a quello che suona. Scegliendo una pagina a mano si spegne.',
    soloStretto: true,
  },
  { id: 'annulla', titolo: 'Annulla e Ripeti', testo: '↶ torna indietro di una modifica, ↷ la rimette.' },
  { id: 'impara', titolo: 'Impara', testo: 'Il "?" spiega la vista aperta, con esempi da sentire, lezioni e il generatore di idee.' },
  { id: 'salva', titolo: 'Salva', testo: 'Tiene il beat nell’app. Toccando il nome in alto trovi tutti i beat salvati.' },
  { id: 'file', titolo: 'File', testo: 'Beat nuovo, file da scaricare o aprire, export audio in WAV. Buon divertimento!' },
]
