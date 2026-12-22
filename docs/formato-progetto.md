# Il formato del beat di Radici

Radici salva un beat in due forme:

- il **file `.json`** (menu File, "Scarica il file del progetto"), completo, che si riapre in Radici;
- il **testo per Claude** (menu File, "Manda a Claude…"), più facile da leggere e da modificare.

Tutte e due passano dallo stesso controllo (`parseProject` in `src/core/projectFile.ts`) quando tornano nell'app:

- i numeri fuori dai limiti tornano dentro;
- le note che si sovrappongono si accorciano;
- i suoni che non esistono si scartano.

## Il file `.json` (schema 7)

| Campo | Cosa contiene |
| --- | --- |
| `schemaVersion` | 7. I file dalla 1 alla 6 si aprono lo stesso e si aggiornano da soli |
| `name` | nome del beat (massimo 60 caratteri) |
| `note` | **nuovo nella 7**: le note per Claude (massimo 1000 caratteri). L'app non le usa: viaggiano col beat |
| `bpm`, `swing` | velocità (60-160) e swing (0-100) |
| `key` | tonalità: `root` (`C` … `B`, con `C#`, `Eb`, `F#`, `Ab`, `Bb`) e `scale` (`minore`, `maggiore`, `araba`) |
| `kit` | il kit di partenza del pattern aperto (serve a "Ripristina") |
| `bars` | giro di basso, accordi e melodia: 1, 2 o 4 battute |
| `drums.tracks` | 8 tracce (`kick snare rimshot clap closedHat openHat shaker perc`), ognuna con `steps` (16 valori, 0 vuoto, 1 piano, 2 medio, 3 forte) e `rolls` (16 valori, 1-4 colpi nello step) |
| `bass`, `lead` | `notes`: `pitch` ("A2"), `start` (step da 0), `length` (step), `velocity` (1-3), `glide` |
| `chords` | `slots` (2 per battuta, nome inglese come "Am" o `null`) e `rhythm` (id del ritmo) |
| `sampler` | `sound` (id del suono nel magazzino dell'app), `sampleName`, `sampleSeconds`, `chops` (inizio dei pezzi in secondi), `pads` (8 o 16 righe come quelle della batteria) |
| ogni traccia | `sound` (id del suono), `settings` (manopole: vedi sotto), `volume` (0-1), `mute`, `solo` |
| `mix` | `reverb` (`sala`/`molla`), `echoTime` (`4n`, `8n.`, `8n`, `8t`), `echoRepeats` e `compress` (0-100), `volume` (0-1) |
| `pattern` | il pattern aperto (`A`-`D`): le tracce qui sopra sono il suo contenuto |
| `patterns` | gli altri pattern, con `kit`, `bars`, `drums`, `bass`, `chords`, `lead`, `sampler` (senza volume, mute e solo) |
| `song` | la canzone: i pattern in fila (massimo 32) |
| `samples` | solo nel file scaricato, se il sampler ha un suono: l'audio in base64 |

**Manopole** (`settings`):

| Manopola | Valori | Normale |
| --- | --- | --- |
| `pitch` | −12…12 semitoni | 0 |
| `length`, `tone` | 0-100 | 100 |
| `release` | 0-100 | 25 |
| `drive`, `reverb`, `echo`, `attack`, `resonance` | 0-100 | 0 |
| `pan` | −100…100 | 0 |
| `low`, `mid`, `high` | −12…12 dB | 0 |
| `filter` | `lowpass` o `highpass` | `lowpass` |
| `reverse` | sì o no | no |

## Il testo per Claude

Il testo comincia con alcune righe con `#`, che spiegano il formato a Claude (Radici le salta). Poi ci sono righe `chiave: valore`:

```
nome: Sole di Lecce
note per claude: ritornello più carico nel pattern B
bpm: 90
swing: 20
tonalità: A minore
canzone: A A B B
volumi: kick 80, snare 80, …, basso 80, accordi 70, melodia 80, sampler 80
mix: riverbero sala, eco 8n., ripetizioni 37, compressore 0, volume 100

== Pattern A ==
kit: roots
giro: 2
kick: X . . . | . . . . | X . . . | . . . .
closedHat: x . x . | x . x . | x . x . | x3 . x .
note basso: 1 A2 4, 5 A2 2 piano, 9 C3 4 glide
accordi: Am Am | Dm E
ritmo accordi: skank
note melodia: nessuna
pad 1: X . . . | . . . . | . . . . | . . . .
suono kick: 808-kick-lunga, intonazione -2
suono snare: 808-snare-secca, tono 70, riverbero 30
suono sampler: normale
```

**Batteria e pad**: 16 step. `X` forte, `x` medio, `o` piano, `.` vuoto; `X3` = raffica di 3 colpi. Le `|` servono solo a leggere.

**Note**: "passo nota durata". Il passo parte da 1, la nota è in inglese con l'ottava, la durata è in step. Dopo si può scrivere `piano` o `medio`, e `glide`. `nessuna` = traccia vuota.

**Accordi**: 2 per battuta, `|` tra le battute, `-` per una casella vuota.

**Suoni**: l'id del suono, poi solo le manopole diverse dal normale. I nomi delle manopole sono: `intonazione lunghezza tono spinta riverbero eco attacco rilascio risonanza pan bassi medi alti`, più `passa-alto` e `al contrario`. Il sampler non ha l'id: è un audio.

**Regole dell'import** ("Importa da Claude"):

- Una riga presente sostituisce quella parte, una riga assente la lascia com'è.
- Le righe prima di `== Pattern X ==` valgono per il pattern aperto.
- `nome` e `note per claude` non si importano: restano quelli del beat.
- Le chiacchiere intorno, le righe con `#` o `//`, i blocchi di codice e gli elenchi puntati vengono saltati. Le righe sbagliate finiscono in un elenco di avvisi.
- Il giro si applica prima del resto, copiando le battute come fa l'app.
- La tonalità cambia senza spostare le note.
- Un testo che comincia con `{` si legge come il file `.json`, e sostituisce tutto il beat (tranne nome e note).

## Il connettore per Claude (Fase 8)

Il centralino è un Cloudflare Worker (cartella `server/`). Claude ci entra come **connettore personalizzato** all'indirizzo `https://radici.eneapalumbo2.workers.dev/mcp`, con il login OAuth: consenso, poi GitHub. È ammesso solo l'account GitHub con il numero scritto in `UTENTE_GITHUB_ID`, e l'accesso torna solo a claude.ai o claude.com.

Gli strumenti MCP:

| Strumento | Ingresso | Cosa fa |
| --- | --- | --- |
| `elenca_beat` | niente | I beat online: nome, id, data, se c'è una proposta in attesa. |
| `leggi_beat` | `beat` (nome, anche solo una parte, o id) | Il beat nel testo a griglie qui sopra, con la legenda. Se c'è una proposta in attesa, dice cosa cambia. |
| `modifica_beat` | `beat`, `testo`, `spiegazione` | Legge `testo` con le regole dell'import sopra la proposta in attesa (o sopra il beat) e salva il risultato come **proposta**. Il beat non cambia. Risponde con cosa cambia e le righe saltate. |

Le richieste della specifica (`cambia_bpm`, `aggiungi_note`, `modifica_pattern`) sono righe di `modifica_beat`: `bpm: 95`, `note basso: …`, `== Pattern B ==`.

La proposta compare nell'app come striscia sotto la barra in alto ("Claude ha preparato una versione di …"). L'utente la sente e sceglie: **Usa questa versione** (come Importa: versione "Prima di Claude", poi "Da Claude"), **Non la voglio**, o **Apri come beat nuovo** se il beat non è su quel telefono.

L'API dell'app (`/api/…`, token `Bearer` ottenuto con il codice di collegamento):

| Richiesta | Cosa fa |
| --- | --- |
| `POST /api/collega` | Codice (10 minuti, una volta sola), segreto e indirizzo della pagina di accesso. |
| `POST /api/collega/attesa` | `{codice, segreto}` → `{pronto: false}` o `{pronto: true, token, utente}`. |
| `GET /api/beat` | `[{id, aggiornato}]` |
| `PUT /api/beat/:id` | `{progetto, aggiornato}`: il progetto passa da `parseProject`; massimo 1 MB; uno più vecchio non copre uno più nuovo. |
| `DELETE /api/beat/:id` | Toglie il beat e la sua proposta. |
| `GET /api/proposte` | `[{beatId, nome, progetto, spiegazione, baseAggiornato, creata}]` |
| `DELETE /api/proposte/:id` | Toglie la proposta (dopo Usa o Non la voglio). |
| `DELETE /api/sessione` | Scollega questo telefono. |

Il suono del sampler non va online: Claude vede solo i colpi dei pad.
