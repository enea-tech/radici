// Le schede dei generi: da dove vengono, come si riconoscono, che batteria e che strumenti usano.
// Solo nomi di artisti da andare ad ascoltare: nessuna melodia o testo preso dai brani.
import type { Key } from '../../core/music'
import { genere, type Esempio } from './esempi'

export interface Genere {
  id: string
  titolo: string
  daDove: string
  comeSiRiconosce: string
  batteria: string
  bpm: string
  ascolta: string
  /** lo stile del generatore di idee: "Usalo nel mio beat" */
  stile: string
  esempio: Esempio
  nota?: string
}

const es = (stile: string, key: Key, nome: string): Esempio => ({ id: `genere-${stile}`, nome, crea: () => genere(stile, key) })

export const GENERI: Genere[] = [
  {
    id: 'roots',
    titolo: 'Reggae roots',
    daDove: 'Giamaica, fine anni ’60: nasce dallo ska e dal rocksteady. Canta le radici, la libertà, la giustizia e l’orgoglio di chi viene da lontano.',
    comeSiRiconosce: 'È lento e dondola. Gli accordi stanno in levare (lo skank della chitarra, il bubble dell’organo) e il basso, profondo e cantabile, è il protagonista.',
    batteria: 'One drop: il primo battito resta vuoto, kick e rimshot cadono insieme sul terzo. Hi-hat leggero, un po’ di swing.',
    bpm: '65-85 BPM',
    ascolta: 'Bob Marley & The Wailers, Burning Spear, Culture, Steel Pulse; in Italia Africa Unite.',
    stile: 'roots',
    esempio: es('roots', { root: 'A', scale: 'minore' }, 'Senti un esempio roots'),
  },
  {
    id: 'dub',
    titolo: 'Dub',
    daDove: 'Giamaica, primi anni ’70. Negli studi di registrazione tecnici come King Tubby e Lee "Scratch" Perry toglievano la voce e "suonavano" il mixer.',
    comeSiRiconosce: 'Basso e batteria davanti a tutto; gli altri strumenti entrano ed escono; eco che si ripete, riverbero a molla, sirene, filtri che si aprono e si chiudono.',
    batteria: 'Steppers (kick su tutti i battiti, come una marcia) o one drop. Rimshot e snare spesso con tanta eco.',
    bpm: '70-85 BPM',
    ascolta: 'King Tubby, Lee "Scratch" Perry, Scientist, Augustus Pablo; il dub mediterraneo degli Almamegretta.',
    stile: 'steppers',
    esempio: es('steppers', { root: 'E', scale: 'minore' }, 'Senti un esempio steppers'),
    nota: 'Gli effetti dub si suonano a mano nella vista Dub, mentre il beat gira.',
  },
  {
    id: 'dancehall',
    titolo: 'Dancehall e raggamuffin salentino',
    daDove: 'La dancehall nasce in Giamaica tra fine anni ’70 e anni ’80, nelle feste coi sound system. Negli anni ’90 il Salento la fa sua: Sud Sound System canta in dialetto su ritmi reggae e dancehall, e ci mescola la pizzica. È il raggamuffin italiano.',
    comeSiRiconosce: 'Più veloce del reggae, ritmi spesso elettronici (i "riddim"). Il cantante "toasta": parla-canta a tempo, come un rapper sul reggae.',
    batteria: 'Kick col passo 3+3+2 (tre step, tre step, due step), clap secco sul secondo e sul quarto battito.',
    bpm: '90-100 BPM',
    ascolta: 'Sud Sound System, Brusco, Babaman, Shaggy, Sean Paul.',
    stile: 'dancehall',
    esempio: es('dancehall', { root: 'G', scale: 'minore' }, 'Senti un esempio dancehall'),
  },
  {
    id: 'reggaeton',
    titolo: 'Reggaeton',
    daDove: 'Panama e Porto Rico, anni ’90: reggae in spagnolo e dancehall giamaicana si incontrano. Il suo ritmo si chiama "dembow", dal titolo di un brano dancehall di quegli anni.',
    comeSiRiconosce: 'Kick su ogni battito e la snare che risponde: "bum-ch-bum-chick". Bassi profondi, piano o synth, ritornelli da cantare tutti insieme.',
    batteria: 'Dembow: kick su tutti e quattro i battiti, snare col passo 3+3+2.',
    bpm: '90-105 BPM',
    ascolta: 'Daddy Yankee, J Balvin, Bad Bunny, Karol G.',
    stile: 'reggaeton',
    esempio: es('reggaeton', { root: 'C', scale: 'minore' }, 'Senti un esempio reggaeton'),
  },
  {
    id: 'rap',
    titolo: 'Rap (boom bap)',
    daDove: 'New York, anni ’70 e ’80: l’hip hop nasce nelle feste di quartiere, coi dischi suonati a ritmo. "Boom bap" imita il suono di kick (boom) e snare (bap). In Italia arriva negli anni ’90.',
    comeSiRiconosce: 'Kick e snare pesanti, un po’ sporchi come presi da un disco, lo swing che fa ciondolare la testa, campioni di jazz e soul.',
    batteria: 'Snare sul secondo e sul quarto battito, kick libera intorno; hi-hat con swing.',
    bpm: '85-95 BPM',
    ascolta: 'Sangue Misto, Colle der Fomento, Fabri Fibra; negli Stati Uniti A Tribe Called Quest, Nas.',
    stile: 'boom-bap',
    esempio: es('boom-bap', { root: 'D', scale: 'minore' }, 'Senti un esempio boom bap'),
  },
  {
    id: 'trap',
    titolo: 'Trap',
    daDove: 'Atlanta (sud degli Stati Uniti), primi anni 2000. In Italia esplode dal 2015 circa, e si mescola con l’elettronica e con i sapori di chi arriva da altri paesi.',
    comeSiRiconosce: 'Veloce ma con la sensazione "dimezzata": la snare cade solo sul terzo battito. Hi-hat che corrono e fanno le raffiche, kick 808 lunga che scivola come un basso.',
    batteria: 'Snare o clap sul terzo battito, kick spezzata, hi-hat a ottavi o sedicesimi con raffiche da 2-4 colpi.',
    bpm: '130-150 BPM',
    ascolta: 'Sfera Ebbasta, Ghali, Vegas Jones, Sayf.',
    stile: 'trap',
    esempio: es('trap', { root: 'F', scale: 'minore' }, 'Senti un esempio trap'),
  },
  {
    id: 'mediterraneo',
    titolo: 'Mediterraneo: pizzica, taranta e sapori arabi',
    daDove: 'La pizzica è la musica popolare del Salento, col tamburello a cornice protagonista; un tempo si ballava per "curare" il morso della taranta. Dall’altra riva del mare arrivano le scale arabe e la darbuka.',
    comeSiRiconosce: 'La scala araba (hijaz) ha la seconda nota attaccata alla nota di casa: è quel sapore che senti subito. Tamburello che corre, darbuka che risponde.',
    batteria: 'Ritmi arabi come maqsum, baladi e saidi: kick = doum (colpo basso), percussione = tek (colpo secco). La pizzica vera è "in tre": in 16 step ci si avvicina con lo swing alto.',
    bpm: '90-110 BPM (la pizzica corre molto di più)',
    ascolta: 'Officina Zoè, Canzoniere Grecanico Salentino, Khaled, Rachid Taha; Ghali e Sud Sound System li mescolano al rap e al reggae.',
    stile: 'mediterraneo',
    esempio: es('mediterraneo', { root: 'D', scale: 'araba' }, 'Senti un esempio mediterraneo'),
    nota: 'Per il sapore arabo scegli la scala araba (hijaz) in Tonalità, nella vista Accordi: "Usalo nel mio beat" usa la tonalità del tuo beat.',
  },
  {
    id: 'latino',
    titolo: 'Latino: cumbia, salsa e clave',
    daDove: 'America Latina e Caraibi: la cumbia dalla Colombia, il son e la salsa da Cuba e da New York. Ritmi africani, spagnoli e indigeni mescolati insieme.',
    comeSiRiconosce: 'La clave: cinque colpi (tre, poi due) che fanno da orologio per tutti. Sopra, conga, maracas, piano e fiati.',
    batteria: 'Claves con la clave 3-2 o 2-3, conga in levare, maracas su tutti i sedicesimi.',
    bpm: '90-100 BPM la cumbia (la salsa va oltre i 160)',
    ascolta: 'Celia Cruz, Buena Vista Social Club, Carlos Vives, Los Ángeles Azules.',
    stile: 'latino',
    esempio: es('latino', { root: 'A', scale: 'minore' }, 'Senti un esempio latino'),
  },
]
