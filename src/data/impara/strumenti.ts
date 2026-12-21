// Le schede degli strumenti della modalità Impara: cos'è, che ruolo ha nel beat, come si usa nei tuoi generi.
import type { ChannelId, TrackId } from '../../core/project'
import { ESEMPI_STRUMENTI, type Esempio, type Vista } from './esempi'

export interface Scheda {
  id: string
  titolo: string
  cosE: string
  ruolo: string
  generi: string
  esempio?: Esempio
  vista?: Vista
}

export const STRUMENTI: Scheda[] = [
  {
    id: 'batteria',
    titolo: 'Batteria',
    cosE: 'Un insieme di tamburi e piatti, suonati da una persona sola. In Radici ogni tamburo ha la sua riga nella griglia: kick, snare, rimshot, clap, due hi-hat, shaker e una percussione.',
    ruolo: 'È il motore del beat: decide il passo e dove si balla. Come il quadro elettrico di una casa, tiene il tempo per tutti gli altri strumenti.',
    generi: 'Il genere si riconosce subito dalla batteria: one drop e steppers nel reggae, 3+3+2 nella dancehall, dembow nel reggaeton, boom bap nel rap, hi-hat a raffica nella trap. Il groove pronto in alto ne carica uno.',
    esempio: ESEMPI_STRUMENTI.batteria,
    vista: 'batteria',
  },
  {
    id: 'kick',
    titolo: 'Kick (cassa)',
    cosE: 'Il tamburo più grande e più basso, suonato col piede. Fa "bum".',
    ruolo: 'Segna i battiti forti e dà la spinta al petto. Con il basso è la parte che si sente di più nelle casse grandi.',
    generi: 'Nel one drop salta il primo battito e cade sul terzo; nello steppers e nel reggaeton batte tutti e quattro i battiti; nella trap la kick 808 lunga fa anche da basso. Nella scheda Suono, Intonazione e Lunghezza la cambiano tanto.',
    esempio: ESEMPI_STRUMENTI.kick,
    vista: 'batteria',
  },
  {
    id: 'snare',
    titolo: 'Snare, clap e rimshot',
    cosE: 'La snare (rullante) è il tamburo con le cordiere che fa "cha"; il clap è un battito di mani; il rimshot è il colpo sul bordo del tamburo, secco come un legnetto.',
    ruolo: 'Risponde alla kick: di solito sul secondo e sul quarto battito. Kick e snare insieme sono il "botta e risposta" del beat.',
    generi: 'Nel reggae roots c’è il rimshot sul terzo battito, con l’eco. La dancehall usa il clap secco, il reggaeton la snare corta che risponde subito alla kick. Nella trap la snare arriva solo sul terzo battito: per questo sembra a metà velocità.',
    esempio: ESEMPI_STRUMENTI.snare,
    vista: 'batteria',
  },
  {
    id: 'hihat',
    titolo: 'Hi-hat',
    cosE: 'Due piatti uno sull’altro. Chiusi fanno "ts" corto, aperti "tsss" lungo. Quando si chiude, l’hi-hat chiuso taglia quello aperto, proprio come nella batteria vera.',
    ruolo: 'Riempie lo spazio tra un battito e l’altro: è il ticchettio che fa correre il beat. Alternare colpi forti e piano lo fa respirare.',
    generi: 'Nel reggae l’hi-hat sta spesso in levare, tra i battiti. Nella trap corre veloce e fa le raffiche (tieni premuto uno step e scegli 2, 3 o 4 colpi). Con lo swing, gli hi-hat a sedicesimi ciondolano come nel rap.',
    esempio: ESEMPI_STRUMENTI.hihat,
    vista: 'batteria',
  },
  {
    id: 'percussioni',
    titolo: 'Percussioni',
    cosE: 'Shaker e maracas (sonagli), conga e bongo (tamburi suonati con le mani), darbuka (il tamburo a calice del mondo arabo), tamburello della pizzica, claves (due legnetti), cowbell (campanaccio).',
    ruolo: 'Danno colore e il sapore di un luogo: lo stesso beat con il tamburello sa di Salento, con la darbuka di Nord Africa, con conga e claves di America Latina.',
    generi: 'Il kit Mediterraneo mette tamburello, darbuka e claves; il kit Latino claves, maracas e conga. Nella darbuka il colpo basso al centro si chiama doum, quello secco sul bordo tek.',
    esempio: ESEMPI_STRUMENTI.percussioni,
    vista: 'batteria',
  },
  {
    id: 'basso',
    titolo: 'Basso',
    cosE: 'Lo strumento con le note più basse. In Radici: basso reggae (rotondo), 808 (profondo, col glide) e basso elettrico vero.',
    ruolo: 'Fa da ponte tra batteria e accordi: suona il ritmo come un tamburo e le note come uno strumento. È la corrente di fondo che tiene acceso tutto.',
    generi: 'Nel reggae il basso è il protagonista, profondo e cantabile. Nella trap l’808 scivola da una nota all’altra (glide). "Basso dagli accordi" scrive una linea che segue gli accordi, nello stile che scegli.',
    esempio: ESEMPI_STRUMENTI.basso,
    vista: 'basso',
  },
  {
    id: 'accordi',
    titolo: 'Accordi: chitarra, organo, piano',
    cosE: 'Un accordo sono tre note suonate insieme. La chitarra skank fa colpi corti, l’organo bubble due colpi veloci, il piano elettrico note morbide e lunghe.',
    ruolo: 'Danno l’armonia, cioè il "colore" del beat: allegro con gli accordi maggiori, malinconico con i minori.',
    generi: 'Nel reggae gli accordi stanno in levare: lo skank della chitarra sul 2 e sul 4, il bubble dell’organo prima di ogni battito. Nella trap e nel rap accordi lunghi e scuri. I giri pronti nella vista Accordi sono già nello stile.',
    esempio: ESEMPI_STRUMENTI.accordi,
    vista: 'accordi',
  },
  {
    id: 'melodia',
    titolo: 'Melodia (synth lead)',
    cosE: 'Una nota alla volta che canta sopra il beat. Il synth lead è un suono elettronico brillante, col glide.',
    ruolo: 'È la parte che resta in testa: il ritornello che fischietti. Lascia spazio alla voce, se poi ci canti sopra.',
    generi: 'Nel reggae e nella dancehall melodie brevi che si ripetono (riff). Con la scala araba la melodia prende subito il sapore mediterraneo. Con la Tastiera la suoni e la registri.',
    esempio: ESEMPI_STRUMENTI.melodia,
    vista: 'melodia',
  },
  {
    id: 'fiati',
    titolo: 'Fiati: tromba, sax, trombone',
    cosE: 'Strumenti in cui si soffia. La tromba è squillante, il sax caldo, il trombone basso e morbido.',
    ruolo: 'Fanno gli stacchi: frasi brevi tra una parte e l’altra, che fanno alzare la testa.',
    generi: 'Nel reggae, nello ska e nella musica latina i fiati suonano spesso insieme, in coro. Li trovi nella vista Melodia, nella scelta del suono (la prima volta si scaricano da internet).',
    esempio: ESEMPI_STRUMENTI.fiati,
    vista: 'melodia',
  },
  {
    id: 'sampler',
    titolo: 'Sampler',
    cosE: 'Una macchina che prende un tuo suono (un file o la voce dal microfono) e lo taglia in pezzi, uno per pad.',
    ruolo: 'Ti fa suonare quello che vuoi come uno strumento: una frase, un battito di mani, un suono di strada.',
    generi: 'Il rap è nato così: pezzi di dischi suonati a ritmo. Usa solo suoni tuoi o che puoi usare: niente pezzi di canzoni di altri.',
    vista: 'sampler',
  },
  {
    id: 'dub',
    titolo: 'Effetti dub',
    cosE: 'Eco (il suono che si ripete), riverbero a molla (una molla di metallo che vibra), sirena, filtro da girare a mano.',
    ruolo: 'Trasformano il beat mentre suona: l’eco lancia un colpo lontano, il filtro toglie i bassi o gli alti come un rubinetto.',
    generi: 'Nel dub giamaicano il tecnico suonava il mixer come uno strumento. Nella vista Dub fai lo stesso, e con Registra il mix salvi l’esibizione.',
    esempio: ESEMPI_STRUMENTI.dub,
    vista: 'dub',
  },
  {
    id: 'mixer',
    titolo: 'Mixer',
    cosE: 'Il tavolo dove arrivano tutte le tracce: per ognuna volume, mute (M), solo (S) e la scheda Suono con le manopole.',
    ruolo: 'Mette ogni strumento al suo posto, come i salvavita di un quadro: ogni linea col suo interruttore. L’EQ (bassi, medi, alti) fa spazio: se basso e kick si coprono, togli un po’ di bassi a uno dei due.',
    generi: 'Nel reggae basso e batteria stanno davanti a tutto; nella trap la kick 808 e gli hi-hat. Il kit cambia suoni e manopole della batteria in un colpo.',
    vista: 'mixer',
  },
]

export const findScheda = (id: string) => STRUMENTI.find((s) => s.id === id)

/** Il "?" di ogni vista apre la scheda del suo strumento */
export const SCHEDA_DELLA_VISTA: Record<Vista, string> = {
  batteria: 'batteria',
  basso: 'basso',
  accordi: 'accordi',
  melodia: 'melodia',
  sampler: 'sampler',
  mixer: 'mixer',
  dub: 'dub',
}

const SCHEDA_DELLA_TRACCIA: Record<TrackId, string> = {
  kick: 'kick',
  snare: 'snare',
  rimshot: 'snare',
  clap: 'snare',
  closedHat: 'hihat',
  openHat: 'hihat',
  shaker: 'percussioni',
  perc: 'percussioni',
}

/** La scheda dello strumento di una traccia, per il "?" della scheda Suono */
export function schedaDelCanale(id: ChannelId, sound: string): string {
  if (id === 'sampler') return 'sampler'
  if (id === 'bass') return 'basso'
  if (id === 'chords') return 'accordi'
  if (id === 'lead') return ['tromba', 'sax', 'trombone'].includes(sound) ? 'fiati' : 'melodia'
  return SCHEDA_DELLA_TRACCIA[id]
}
