// Le mini lezioni: poche schermate brevi, esempi da sentire, una domanda "quale senti?" e una prova nel tuo beat.
import { applyProgression, setBars, setScale } from '../../core/parts'
import { setBpm, setSwing, type Project } from '../../core/project'
import { PROGRESSIONS } from '../parts'
import { accordiIn, accordoCheNasce, aVelocita, conSwing, giroDi, scala, type Esempio, type Vista } from './esempi'

export interface Schermata {
  testo: string[]
  esempi?: Esempio[]
}

/** Una prova nel beat dell'utente: cambia qualcosa (si annulla con ↶) o apre una vista */
export interface Prova {
  nome: string
  fai?: (p: Project) => Project
  vista?: Vista
}

export interface Lezione {
  id: string
  titolo: string
  sottotitolo: string
  schermate: Schermata[]
  /** l'app suona una delle scelte a caso: il nome della scelta è la risposta giusta */
  domanda: { testo: string; scelte: Esempio[] }
  prove: Prova[]
}

const nome = (e: Esempio, n: string): Esempio => ({ ...e, nome: n })

/** Accordi in levare anche in un beat che non ha ancora accordi: prima un giro della sua scala */
function skank(p: Project): Project {
  const conAccordi = p.chords.slots.some(Boolean) ? p : applyProgression(p, PROGRESSIONS.find((g) => g.scales.includes(p.key.scale))!)
  return { ...conAccordi, chords: { ...conAccordi.chords, rhythm: 'skank' } }
}

export const LEZIONI: Lezione[] = [
  {
    id: 'bpm',
    titolo: 'Velocità: i BPM',
    sottotitolo: 'Quanto corre il beat',
    schermate: [
      {
        testo: [
          'BPM vuol dire battiti al minuto: quante volte in un minuto batteresti il piede.',
          'È come la frequenza della corrente: 50 hertz sono 50 cicli al secondo, 90 BPM sono 90 battiti al minuto.',
        ],
      },
      {
        testo: ['Lo stesso beat cambia carattere con la velocità. Senti la stessa batteria a 70, 95 e 140 BPM.'],
        esempi: [aVelocita(70), aVelocita(95), aVelocita(140)],
      },
      {
        testo: [
          'Ogni genere ha la sua velocità: reggae 65-85, dancehall e reggaeton 90-105, rap 85-95, trap 130-150.',
          'La trap però sembra lenta: la snare arriva una volta sola per battuta, e il corpo la sente a metà velocità.',
        ],
      },
      { testo: ['In Radici la velocità la cambi in alto, con − e +. Vale per tutta la canzone, tutti i pattern insieme.'] },
    ],
    domanda: { testo: 'Lento o veloce?', scelte: [nome(aVelocita(70), 'Lento'), nome(aVelocita(140), 'Veloce')] },
    prove: [
      { nome: '75 BPM (reggae)', fai: (p) => setBpm(p, 75) },
      { nome: '95 BPM (reggaeton)', fai: (p) => setBpm(p, 95) },
      { nome: '140 BPM (trap)', fai: (p) => setBpm(p, 140) },
    ],
  },
  {
    id: 'swing',
    titolo: 'Lo swing',
    sottotitolo: 'Quando il ritmo dondola',
    schermate: [
      {
        testo: [
          'Una battuta ha 16 caselle, 4 per ogni battito: sono i sedicesimi.',
          'Dritto vuol dire tutte uguali, come i denti di un pettine.',
        ],
      },
      {
        testo: [
          'Con lo swing la seconda casella di ogni coppia arriva un po’ in ritardo: lungo-corto, lungo-corto.',
          'Il ritmo dondola, come chi cammina ciondolando.',
        ],
        esempi: [conSwing(0, 'Dritto'), conSwing(60, 'Con swing')],
      },
      {
        testo: ['Il rap boom bap usa tanto swing (50% e oltre), il reggae roots un po’; reggaeton, dancehall e trap quasi niente: sono dritti.'],
      },
      {
        testo: [
          'Lo swing si sente sugli hi-hat veloci, quelli su tutte le caselle.',
          'Se gli hi-hat battono solo sui battiti, lo swing non cambia niente: sposta solo le caselle in mezzo.',
        ],
      },
    ],
    domanda: { testo: 'Dritto o col dondolo?', scelte: [conSwing(0, 'Dritto'), conSwing(60, 'Col dondolo')] },
    prove: [
      { nome: 'Swing al 50%', fai: (p) => setSwing(p, 50) },
      { nome: 'Togli lo swing', fai: (p) => setSwing(p, 0) },
    ],
  },
  {
    id: 'battute',
    titolo: 'Battute e giro',
    sottotitolo: 'Contare fino a 4 e ricominciare',
    schermate: [
      {
        testo: [
          'Una battuta sono 4 battiti: conta 1, 2, 3, 4 e ricomincia.',
          'In Radici una battuta è una riga di 16 step; i battiti cadono sugli step 1, 5, 9 e 13. Conta con la luce qui sotto.',
        ],
        esempi: [nome(giroDi(1), 'Conta con la kick')],
      },
      {
        testo: [
          'La batteria dura una battuta e si ripete. Basso, accordi e melodia possono durare 1, 2 o 4 battute.',
          'Il pezzo che si ripete si chiama giro (in inglese "loop").',
        ],
      },
      {
        testo: ['Un giro da 4 battute racconta una piccola storia: 4 accordi, poi si torna a capo. Senti la differenza.'],
        esempi: [giroDi(1), giroDi(4)],
      },
      { testo: ['Nelle canzoni i giri si mettono in fila: strofa, ritornello. In Radici lo fai con i pattern A-D e la finestra Canzone.'] },
    ],
    domanda: { testo: 'Quante battute ha il giro?', scelte: [nome(giroDi(1), '1 battuta'), nome(giroDi(4), '4 battute')] },
    prove: [
      { nome: 'Giro da 2 battute', fai: (p) => setBars(p, 2) },
      { nome: 'Giro da 4 battute', fai: (p) => setBars(p, 4) },
    ],
  },
  {
    id: 'levare',
    titolo: 'In levare',
    sottotitolo: 'Il segreto del reggae',
    schermate: [
      {
        testo: [
          'Il battere sono i battiti dove scende il piede: 1, 2, 3, 4.',
          'Il levare è il momento in mezzo, quando il piede si alza.',
        ],
      },
      {
        testo: [
          'Nel reggae gli accordi suonano in levare: il piede scende con la kick, la chitarra risponde quando sale.',
          'È questo che fa dondolare.',
        ],
        esempi: [accordiIn('battere'), accordiIn('levare')],
      },
      {
        testo: [
          'Lo skank della chitarra suona sul 2 e sul 4; lo skank in levare su ogni "e" tra i battiti; il bubble dell’organo fa due colpi veloci prima di ogni battito.',
          'Li scegli nella vista Accordi, alla voce Ritmo.',
        ],
      },
      { testo: ['Prova a battere le mani in levare mentre suona un one drop: se ti viene naturale, sei già dentro il reggae.'] },
    ],
    domanda: { testo: 'Battere o levare?', scelte: [accordiIn('battere'), accordiIn('levare')] },
    prove: [
      { nome: 'Accordi in levare (skank)', fai: skank },
      { nome: 'Apri la vista Accordi', vista: 'accordi' },
    ],
  },
  {
    id: 'scale',
    titolo: 'Le scale',
    sottotitolo: 'Le 7 note che non stonano',
    schermate: [
      {
        testo: [
          'Una scala è una scelta di 7 note tra le 12 che esistono.',
          'Come scegliere 7 fili da una matassa di 12: suonando solo quelli, niente stona.',
        ],
      },
      {
        testo: [
          'La nota di casa è da dove parti e dove torni: dà il nome alla tonalità (La minore, Do maggiore…).',
          'Nella tastiera di Radici la nota di casa è dorata.',
        ],
      },
      {
        testo: ['La minore suona malinconica, la maggiore solare, la araba (hijaz) sa di Mediterraneo: la sua seconda nota è attaccata a quella di casa.'],
        esempi: [scala('minore', 'Minore'), scala('maggiore', 'Maggiore'), scala('araba', 'Araba')],
      },
      {
        testo: [
          'Reggae, rap e trap usano soprattutto la minore; la maggiore va per i pezzi d’amore e d’estate; la araba per il sapore del Sud e del Nord Africa.',
          'Con Blocco scala acceso, basso e melodia ti fanno vedere solo le note giuste.',
        ],
      },
    ],
    domanda: { testo: 'Che scala è?', scelte: [scala('minore', 'Minore'), scala('maggiore', 'Maggiore'), scala('araba', 'Araba')] },
    prove: [
      { nome: 'Scala minore', fai: (p) => setScale(p, 'minore') },
      { nome: 'Scala maggiore', fai: (p) => setScale(p, 'maggiore') },
      { nome: 'Scala araba', fai: (p) => setScale(p, 'araba') },
    ],
  },
  {
    id: 'accordo',
    titolo: 'Come nasce un accordo',
    sottotitolo: 'Tre note che fanno un colore',
    schermate: [
      {
        testo: [
          'Un accordo sono 3 note insieme, prese dalla scala saltandone una: la nota di base, la terza e la quinta.',
          'Come tre lampadine sulla stessa linea: insieme fanno una luce più piena.',
        ],
      },
      {
        testo: ['Senti l’accordo che nasce: la nota di base, poi la terza, poi la quinta, poi tutte insieme.'],
        esempi: [accordoCheNasce('Am', 'La minore'), accordoCheNasce('A', 'La maggiore')],
      },
      {
        testo: [
          'È la terza che decide il colore.',
          'A 3 semitoni dalla base l’accordo è minore, malinconico; un semitono più su (4) è maggiore, allegro.',
        ],
      },
      { testo: ['Ogni scala ha 7 accordi, uno per nota. Nella vista Accordi li trovi già pronti: toccali per sentirli e mettili nelle caselle.'] },
    ],
    domanda: {
      testo: 'Allegro o malinconico?',
      scelte: [accordoCheNasce('A', 'Allegro (maggiore)'), accordoCheNasce('Am', 'Malinconico (minore)')],
    },
    prove: [{ nome: 'Apri la vista Accordi', vista: 'accordi' }],
  },
]
