# Radici: istruzioni per Claude

Web app installabile (PWA) per creare beat nello stile dell'utente: reggae e dancehall (anche salentino), reggaeton, rap e trap italiano, sapori mediterranei, latini e arabi. Deve anche insegnare la musica mentre la si usa.
- La specifica completa, con tutte le fasi, è in [docs/prompt-originale.md](docs/prompt-originale.md): rileggila prima di iniziare una fase nuova.
- Il piano approvato per le Fasi 0 e 1 è in [docs/piano-fasi-0-1.md](docs/piano-fasi-0-1.md).

## Chi è l'utente
- Elettricista, **principiante assoluto**: non programma e non conosce la teoria musicale.
- Parlagli sempre in **italiano semplice**. Ogni termine tecnico (codice o musica) va spiegato in una riga; aiutano i paragoni con l'elettricità (segnali, circuiti, cavi).
- Usa l'app soprattutto su **iPhone**, anche dal computer.
- Vuole un lavoro fatto bene, **una fase alla volta**.

## Regole fisse
- **Zero costi ricorrenti**: niente servizi a pagamento, chiavi API o abbonamenti.
- Tempo audio solo con `Tone.getTransport()` e lo scheduling di Tone: **mai** `setInterval` o `setTimeout` per l'audio.
- Per Tone.js, React e Vite consulta **Context7**, non la memoria.
- Skill `tonejs`: la sezione "Sound Design Principles" vale per i suoni d'interfaccia, **non per i beat**: i bassi profondi servono.
- Ogni libreria nuova va motivata in una riga all'utente prima di aggiungerla.
- Se qualcosa non si può fare bene su iPhone, va detto chiaramente, senza aggirarlo di nascosto.
- Non cancellare file e non cambiare decisioni già prese senza chiedere.
- Solo suoni legali: niente campioni o melodie presi da canzoni esistenti. Le fonti vanno nella pagina Crediti.
- Commenti nel codice in italiano, brevi, solo dove servono.
- Fine di ogni fase: build senza errori, `npm test` e `npm run e2e` verdi, controllo visivo (computer e iPhone), commit chiaro, aggiornamento di questo file, istruzioni passo passo per provarla.

## Scelte tecniche
- **Vite 8 + React 19 + TypeScript 7** (modello ufficiale `create-vite` react-ts, lint con `oxlint`).
- **Tone.js 15**: si usano `getTransport()`, `getDraw()` e `getContext()`. `Tone.Transport` e `Tone.Draw` sono deprecati.
- **Zustand 5** per lo stato (da Fase 1).
- **vite-plugin-pwa 2** (`registerType: 'autoUpdate'`). Icone generate da `public/icon.svg` tramite `pwa-assets.config.ts`. Il service worker mette in cache anche i `.m4a`.
- **Font**: Shrikhand (`@fontsource/shrikhand`, licenza OFL), incluso nell'app, per nome e titoli. Per il resto il carattere di sistema.
- **Hosting**: GitHub Pages, repository pubblico `enea-tech/radici`, con `base: '/radici/'` in `vite.config.ts`. Pubblicazione automatica con `.github/workflows/deploy.yml` (test, poi build, poi pubblicazione): basta un `git push`.
- **GitHub**: sul PC ci sono due account salvati (`enea-tech` ed `eneapalumbo3-dot`). Il remote è `https://enea-tech@github.com/enea-tech/radici.git`, così git usa sempre `enea-tech`. I commit di questo progetto escono a nome `enea-tech` con l'email anonima `129226350+enea-tech@users.noreply.github.com` (config locale del repository): non usare l'email personale.
- **Test**: Vitest per la logica (`src/**/*.test.ts`). Playwright per il browser (`tests/e2e/*.e2e.ts`), sempre su una build nuova.
- Salvataggio: IndexedDB nel browser (beat salvati e lavoro in corso) e file `.json` da scaricare e riaprire. Nessun account per usare l'app.
- **Centralino** (Fase 8, cartella `server/`): Cloudflare Worker gratuito con `@cloudflare/workers-oauth-provider` (login di Claude), `agents` + `@modelcontextprotocol/server` (MCP), `zod`, database **D1** e KV `OAUTH_KV`. Si pubblica **dal PC** con `npx wrangler deploy` (cartella `server`), non con GitHub Actions: nessuna chiave Cloudflare su GitHub. Il segreto di GitHub sta solo in Cloudflare (`wrangler secret put`). Indirizzo: **https://radici.eneapalumbo2.workers.dev** (account Cloudflare dell'utente; app OAuth "Radici" su GitHub `enea-tech` con ritorno `/callback`). Gli id di D1 e KV sono scritti in `wrangler.jsonc`.

### Struttura
```
src/core/    logica pura: project.ts (schema v7, tracce, sampler, manopole con EQ, mix, kit e funzioni che li modificano), projectFile.ts (controlla i file aperti, migra v1-v6 → v7),
             song.ts (pattern A-D, canzone a blocchi, blockAt, patternView), chop.ts (tagli del sampler: parti uguali e sui colpi), history.ts (Annulla/Ripeti),
             music.ts (note ↔ MIDI, nomi Do Re Mi, scale, accordi della scala), parts.ts (note di basso e melodia, accordi, giro, tonalità, giri pronti, basso dagli accordi),
             playback.ts (whoPlays, mute/solo, raffiche, stepStart, nota e accordo di ogni step), record.ts (registrazione agganciata ai sedicesimi, messaggi MIDI),
             soundMath.ts (manopole → secondi, hertz, mandate; eco, compressore, filtro a mano, salvavita, VU), wav.ts,
             idee.ts (generatore di idee a regole: dadi con seme, scheletro + ornamenti, catene di accordi, basso, melodia),
             claudeText.ts (il beat come testo a griglie per Claude e ritorno), differenze.ts (cosa cambia tra due versioni, in italiano). Il centralino usa gli stessi file
src/audio/   engine.ts (avvio audio, iPhone), sampleBank.ts (campioni della batteria e degli strumenti, decodificati una volta), strip.ts (catena per traccia con EQ,
             riverbero ed eco condivisi, master, comandi dub, VU), dub.ts (anello d'eco, molla, sirena, colpo di molla), drumKit.ts (voci della batteria), instruments.ts (basso, accordi e melodia: synth o Sampler, voce del beat e voce dal vivo),
             band.ts (tutto insieme, playStep), beatPlayer.ts (scheduler, play/stop, Prova, tastiera e registrazione, gesti dub, Registra il mix, blocco durante l'export),
             midi.ts (tastiera MIDI), exportWav.ts (Tone.Offline, anche la canzone intera), sampler.ts (suoni del sampler e colpi dei pad),
             sampleInput.ts (apri un file audio o registra col microfono)
src/online/  online.ts: Radici online (indirizzo del centralino, token in localStorage, manda e togli i beat, sincronizza, proposte, store useOnline)
src/storage/ db.ts (IndexedDB: beat salvati, lavoro in corso, suoni del sampler e versioni), files.ts (scarica, condividi, apri file; il .json porta dentro i suoni del sampler)
src/state/   useBeat.ts: store Zustand (progetto, groove, beat salvato, modifiche non salvate, audio, playhead, storia, canzone) e salvataggio automatico.
             Ogni modifica passa da edit(fn, gruppo?) con una funzione di src/core
src/ui/      componenti e stile (tokens.css = colori, app.css = layout, tamburello.css = tasto Play). FileBar (barra in alto e finestre
             dei file), SoundSheet (scheda Suono), Manopola, Mixer, StepGrid, StepMenu, Sheet (finestra che sale dal basso),
             PianoRoll (viste Basso e Melodia), Tastiera (tastiera da suonare e tastiera MIDI), Accordi (vista Accordi), TonalitaField (tonalità, scala, giro),
             Dub (vista Dub: filtro a mano, pad, eco, riverbero, master, VU, Registra il mix), PatternBar (A-D, Canzone, Annulla/Ripeti),
             Canzone (finestra dell'arrangiamento), Sampler (vista Sampler: suono, forma d'onda, tagli, pad, griglia),
             Impara (finestra con Strumenti, Generi, Lezioni, Idee, Guida), Idee (generatore), Tour (giro guidato), Suggerimento (fumetto del mouse),
             Claude (finestre Manda a Claude e Importa da Claude, CosaCambia), Versioni (versioni del beat), Online (Radici online, striscia e finestra della proposta)
src/data/    sounds.ts (23 suoni di batteria, 10 strumenti, nomi delle tracce), kits.ts (7 kit per genere), grooves.ts (groove pronti come testo '3...2...'),
             parts.ts (ritmi degli accordi, giri pronti in gradi '1 1 4 4', linee di basso come testo 'R--.R.5.'), stili.ts (8 stili del generatore),
             impara/ (esempi.ts: ricette degli esempi da sentire; strumenti.ts, generi.ts, lezioni.ts, guida.ts: testi di Impara e tappe del giro guidato)
public/      icon.svg, campioni 808 in public/samples/tr808/, basso elettrico, chitarra, tromba, sax e trombone in public/samples/strumenti/ (ognuno con CREDITI.txt)
docs/        prompt originale, piano, formato-progetto.md (campi del .json, testo per Claude, strumenti MCP e API del centralino)
server/      il centralino su Cloudflare: src/index.ts (OAuthProvider, /mcp, /api, pagine), accesso.ts (consenso, GitHub, pagina di collegamento),
             collega.ts (codice di collegamento e token dell'app), api.ts (API dell'app, CORS), magazzino.ts (D1), strumenti.ts (i 3 strumenti MCP e il server),
             centralino.test.ts, migrations/ (tabelle D1), wrangler.jsonc
```

### Come funziona il suono
- Il tamburello è il tasto Play: al primo tocco sblocca l'audio, prepara la batteria e avvia il Transport.
- `sampleBank.ts`: scarica e decodifica i campioni una volta sola (in parallelo, ognuno con il suo errore) e taglia il silenzio in coda. Bongo, darbuka e tamburello sono sintetizzati con `Tone.Offline`, **uno alla volta**: due `Tone.Offline` insieme si rubano il contesto audio globale.
- Ogni colpo è un `ToneBufferSource` nuovo (intonazione = `playbackRate`, attacco e rilascio = fade, lunghezza = durata). Va sempre impostato `onended`: solo così Tone libera la voce.
- Catena per traccia: filtro → spinta (`WaveShaper`, collegato solo se serve) → EQ (scaffale basso 200 Hz, campana 1 kHz, scaffale alto 4 kHz; a 0 dB è piatto) → `Channel` (volume, pan) → bus asciutto. Dal canale partono due mandate (`Gain` collegati a mano) verso il riverbero e l'eco condivisi. Le mandate `send`/`receive` di Tone non si usano: hanno un elenco unico per tutti i contesti e nell'export si rompono.
- **Lo stesso codice** (`createDrumKit` e `playStep`) suona dal vivo e nell'export: il WAV suona come l'app. L'export usa `stepStart` (swing compreso) e aggiunge 2 s di coda; durante il calcolo il Play è bloccato.
- `beatPlayer.ts`: `scheduleRepeat(onStep, '16n')`; a ogni sedicesimo legge il progetto **attuale** dallo store, chiede a `whoPlays` chi suona e programma i colpi all'orario `time` di Tone. Le raffiche dividono lo step in parti uguali. La luce dello step passa da `getDraw()`.
- Swing: `transport.swing = swing / 100` con `swingSubdivision = '16n'` (50% = sensazione a terzina). Tone ritarda i sedicesimi dispari di 2/3 × swing, quindi le raffiche usano la durata vera dello step (`stepLength` in `playback.ts`), non il sedicesimo pieno.
- Mix: un `Tone.Channel` per traccia e un `Limiter(-1)` finale. Il mute e il solo li decide `isAudible` in `src/core`; volume e mute vanno in **un solo valore** (`volume.value = audible ? gainToDb(v) : -Infinity`): il `.mute` di Tone scambia il volume 0 per "muto" e lo riporta a tutto volume.
- Caricamento: un'attesa (`onload`/`onerror`) per ogni campione. `Tone.loaded()` non va bene: aspetta solo il primo download e non vede gli altri che falliscono.
- `play()` ha il blocco `starting`: due tocchi veloci su Play non devono creare due motori.
- Forza → volume: piano 0.35, medio 0.65, forte 1. L'hi-hat chiuso taglia le voci dell'aperto che stanno suonando.
- **Basso e accordi** (Fase 3A): `band.ts` mette insieme batteria, basso e accordi sulla stessa catena di `strip.ts` (stesse manopole, stesso mute/solo). Il contatore dello scheduler arriva a 64 step (4 battute): la batteria usa `step % 16`, basso e accordi `step % (battute × 16)`. Il `playhead` dello store è la posizione nel giro: chi disegna la batteria usa `playhead % 16`.
- Strumenti (`instruments.ts`): basso reggae e 808 = `MonoSynth`; piano elettrico = `PolySynth(FMSynth)`; organo = `PolySynth(Synth)` a registri; basso elettrico e chitarra = `Sampler` con buffer già decodificati. I nodi creati dopo (cambio di suono, campioni arrivati tardi) ricevono il `context` del mixer, così non finiscono nel contesto dell'export.
- **Glide**: il `portamento` del `MonoSynth` si imposta nota per nota subito prima di suonarla. Tone scivola solo se la nota prima sta ancora suonando: per questo le note col glide devono essere attaccate alla precedente.
- I campioni degli strumenti si scaricano **solo quando scegli quel suono** (`loadInstrument`), poi il service worker li tiene (`runtimeCaching` CacheFirst in `vite.config.ts`; non sono nel precache). L'export li carica prima di partire.
- **Melodia** (Fase 3B): terza traccia a note (`lead`), stesso piano roll e stesse funzioni del basso con il parametro `track` (`'bass' | 'lead'`); portate in `NOTE_RANGE`, la melodia parte due ottave sopra (`trackBase`). Suoni: Synth lead (`MonoSynth` a dente di sega, glide), tromba, sax, trombone.
- **Voce dal vivo**: ogni strumento ha due voci sullo stesso circuito. Quella del beat la usa solo lo scheduler; tastiera, MIDI e Prova usano l'altra, così una nota a mano non cancella le note già programmate. Sulla voce dal vivo ogni nota parte almeno 2 ms dopo la precedente (`liveTime`): Tone rifiuta due partenze nello stesso istante.
- **Registrare**: `noteOn` segna dove eravamo nel beat (`transport.getTicksAtTime(immediate − ritardo d'uscita)`, in sedicesimi), `noteOff` scrive la nota con `quantizeNote` (inizio al sedicesimo più vicino, durata tenuta, almeno 1) e `recordNote` (toglie le note che copre). Le note dal vivo partono con `triggerAttack`/`triggerRelease` all'istante: niente timer. Con lo swing il tempo sentito torna sulla griglia dritta (`unswing`). Stop, app in secondo piano e tastiera MIDI staccata lasciano i tasti tenuti (`releaseHeld`).
- **Master** (Fase 4): bus asciutto + ritorni di riverbero ed eco → filtro a mano (passa-basso e passa-alto in fila, al centro aperti) → `Compressor` → volume generale → `Limiter(-1)` → **salvavita** (`WaveShaper` con `softClip`: dritto fino a 0,9, sopra arrotonda, non arriva mai a 1) → uscita. Dal salvavita partono il VU (`Meter` a 2 canali, picco) e il registratore.
- Le manopole in dB si muovono con `linearRampTo` (`moveDb`): `rampTo` sui decibel è esponenziale. Attenzione: ogni rampa che parte da 0 passa da 0,0000001 (`setRampPoint`), e la soglia del compressore (massimo 0 dB) lo rifiuta: per questo resta a −0,1.
- **Eco**: anello fatto in casa (ritardo → passa-alto 150 Hz → passa-basso 3 kHz → ritorno, al massimo 0,95), tempo da BPM e divisione (`echoSeconds`). **Molla**: due anelli corti (33 e 41 ms) con 6 filtri passa-tutto ciascuno, sinistra e destra. La mandata Riverbero delle tracce va a Sala (`Tone.Reverb`) o Molla con un deviatore di due guadagni.
- **Filtri dentro gli anelli** (eco e molla): `Tone.BiquadFilter` con Q −3,01 dB (Butterworth, senza gobba), così un giro non esce mai più forte di come è entrato. Il browser legge il Q di passa-basso e passa-alto **in dB**: il Q 1 di `Tone.Filter` dà una gobba di +2 dB, che con ritorno 0,85 (molla) o 0,8 e più (eco da 85 ripetizioni) faceva crescere un fischio all'infinito. `Tone.Filter` non accetta Q sotto 0. Il test e2e "molla ed eco si spengono da sole" lo controlla.
- **Gesti dub** (`beatPlayer.ts`, solo dal vivo): lancio d'eco = guadagno dal bus asciutto all'eco (rampa 5 ms); sirena = `Oscillator` + `LFO` nuovi a ogni pressione, che si eliminano da soli a `onstop`; colpo di molla = 40 ms di rumore nella molla; filtro a mano dallo store (`handFilter`), anche a beat fermo. Il dito alzato aspetta almeno 20 ms dalla pressione, così un tocco brevissimo si sente.
- **Registra il mix**: `Tone.Recorder` attaccato all'uscita; massimo 10 minuti e 2 s di coda contati con `context.setTimeout` di Tone; poi `decodeAudioData` del file del browser (webm o m4a) e `encodeWav`. Stop durante la registrazione la chiude; durante la coda ('prepara') Play non parte; mentre registra, l'export non parte.
- **MIDI** (`midi.ts`): `requestMIDIAccess` al tocco di "Collega tastiera MIDI", ascolta anche le tastiere attaccate dopo; le note vanno alla traccia della vista aperta (`setMidiTarget`) e fuori portata salgono o scendono d'ottava (`fitToTrack`).
- **Pattern** (Fase 5): il pattern aperto sta nelle tracce del progetto, come prima (così tutte le funzioni di `src/core` restano uguali); gli altri in `project.patterns`. `extractPattern`/`applyPattern` scambiano tutto tranne volume, mute e solo (globali, come BPM, swing, tonalità e mix). `patternView(project, id)` dà il progetto "come se" fosse aperto quel pattern (memoria per identità del progetto).
- **Canzone**: il contatore dello scheduler non ricomincia più da solo; in modalità canzone `blockAt(project, step − songStart)` dice blocco e step dentro il blocco, e `playStep` suona `patternView` di quel blocco. Al cambio di blocco `band.update(vista, 0.005, time)`: le manopole partono all'orario del blocco (`rampTo`/`linearRampTo` con `startTime`); un cambio di strumento elimina la voce vecchia dopo 4 s (`context.setTimeout` di Tone). `setSongMode` a beat acceso parte dalla battuta dopo.
- **Export della canzone** (`renderSong`): ogni pattern usato si calcola **una volta** con `Tone.Offline` (giro + 2 s di coda), poi le copie si sommano ai loro orari (le code continuano sotto il blocco dopo) e alla fine passa il salvavita (`softClip`). Massimo 6 minuti.
- **Sampler**: un `ToneBufferSource` per colpo con `start(time, inizio del pezzo, durata − fade)` e fade lineare, così il pezzo non sconfina nel successivo. Intonazione = `playbackRate`, al contrario = copia rovesciata. I byte del suono stanno nel magazzino `campioni` (IndexedDB, versione 2) e si decodificano una volta (`loadSample`); il progetto tiene solo l'id. Il `.json` scaricato li porta in base64 (`samples`) e aprendolo tornano nel magazzino.
- **Microfono** (`sampleInput.ts`): `getUserMedia` senza filtri del telefono + `MediaRecorder`; mentre registra `audioSession.type = 'play-and-record'`, poi di nuovo `'playback'`. Massimo 60 s contati con `context.setTimeout` di Tone.
- **Esempi di Impara** (Fase 6): `playExample(id, progetto)` mette il progetto dell'esempio nella variabile `example` di `beatPlayer.ts`; `heard()`, `onStep` e `applyProject` (BPM e swing) usano lui al posto del beat. Stesso motore, nessun circuito nuovo; il beat, le modifiche non salvate e Annulla non cambiano. Lo store ha `esempio` (id che suona o null). Un esempio nuovo prende il posto di quello che suona senza ripartire; `stopExample`, Stop e la chiusura di Impara lo fermano. Niente esempi durante l'export o Registra il mix.
- **Annulla/Ripeti** (`history.ts`): `edit(fn, gruppo)` ricorda il progetto prima della modifica (massimo 100); modifiche con lo stesso gruppo entro 1 s (una manopola girata) sono un passo solo. Cambiare pattern aperto non è un passo; nuovo beat e apri beat svuotano la storia.
- **Claude** (Fase 7): `projectToClaudeText` scrive il beat come testo (righe `chiave: valore`, `== Pattern X ==`, griglie `X x o .`), con una legenda di righe `#` per Claude. `parseClaudeText` legge solo i blocchi di codice se ci sono (altrimenti tutto), normalizza gli accenti (NFC), salta le righe che non capisce e le elenca; una riga assente lascia quella parte com'è; alla fine passa tutto da `parseProject`. Nome e nota restano quelli dell'utente.
- **Versioni** (Fase 7): magazzino `versioni` (IndexedDB versione 3, indice per beat). `addVersion` lavora in **una transazione** (non aggiunge una copia uguale all'ultima, tiene le 50 più recenti). Salva e Salva con nome la aggiungono; se non si scrive, il beat resta salvato. `importVersion` scrive "Prima di Claude" **prima** di cambiare il beat (se fallisce, Claude non entra), poi `edit()` (Annulla) e Salva "Da Claude". "Senti" usa `playExample` come gli esempi di Impara.

- **Radici online** (Fase 8): il centralino riceve i beat **salvati** (`mandaBeat` dopo Salva, Salva con nome, Rinomina, Duplica; `togliBeat` dopo Elimina, con una lista `radici-online-togli` da riprovare). Niente blocca il salvataggio nell'app: `sincronizza()` all'avvio e a ogni `visibilitychange` manda i beat più nuovi, ritenta le eliminazioni e legge le proposte. Sul server un salvataggio più vecchio non copre uno più nuovo.
- **Collegare l'app**: sull'iPhone l'app sulla Home e Safari hanno memorie separate, quindi niente login diretto: l'app chiede un **codice** (`POST /api/collega`, 10 minuti, una volta sola) e tiene un segreto; la pagina `/collega` mostra il codice da confrontare e manda a GitHub; l'app chiede ogni 2 s (`/api/collega/attesa`, timer dell'interfaccia) e riceve il token. Il token e il segreto si salvano sul server **solo come SHA-256**. Pagina e ritorno da GitHub sono legati al browser con cookie `__Host-` (SameSite=Lax).
- **Login di Claude**: consenso (`beginConsent`/`approveConsent`), poi GitHub (`beginUpstream`/`finishUpstream`, PKCE); un solo indirizzo di ritorno `/callback`, lo `state` che comincia con `app.` è il collegamento dell'app. Si confronta il **numero** dell'account GitHub (`UTENTE_GITHUB_ID`), non il nome. Il token di GitHub non si tiene. L'accesso torna **solo a claude.ai o claude.com** (`soloClaude`): chiunque può registrare un'app di nome "Claude".
- **Proposte**: `modifica_beat` legge il testo con `parseClaudeText` sopra la proposta in attesa (le chiamate si sommano) e la salva in `proposte`; il beat online non cambia. Nell'app la proposta passa da `parseProject`, la striscia sta sotto la barra in alto, e "Usa questa versione" fa come Importa (`importVersion`), poi `DELETE` della proposta.

## Comandi
- `npm run dev`: app in sviluppo su http://localhost:5173/radici/
- `npm test`: test della logica (Vitest)
- `npm run e2e`: build, poi test nel browser su 3 profili: `computer`, `iphone-safari` (WebKit), `iphone-chrome` (schermo iPhone con motore Chrome)
- `npm run build`: build di produzione in `dist/`
- `npm run lint`: oxlint e controllo dei tipi del centralino (`tsc -p server`)
- Centralino (dalla cartella `server`): `npx wrangler dev --var MCP_RESOURCE:http://localhost:8787/mcp` in locale (D1 e KV simulati; prima `npx wrangler d1 migrations apply radici-db --local`; il login con GitHub in locale non va, il segreto sta solo su Cloudflare), `npx wrangler deploy` per pubblicare, `npx wrangler d1 migrations apply radici-db --remote` per le tabelle online

## Design ("notte di festa nel Salento")
- Colori (`src/ui/tokens.css`): mare di notte `#0e1b2c` (sfondo), fondale `#16283d`, pietra leccese `#ead9b5` (testo), luminaria `#ffb627` (acceso), peperoncino `#e8442e` (**mute**), ulivo `#79b45c` (**solo**). Rosso, oro e verde reggae solo con una funzione precisa.
- Elemento forte: il **tamburello** della pizzica, con i sonagli che si accendono come le luminarie. È lo stesso motivo dell'icona.
- Pulsanti di almeno 44 px. Sui pulsanti la selezione del testo e il menu "Copia" sono disattivati, così la pressione lunga resta libera.

## Decisioni prese con l'utente
- Nome **Radici**. Cartella `C:\Users\eneap\progetti\radici`, fuori da OneDrive.
- Griglia su iPhone in verticale: **due pagine da 8 step** (tasto 1-8 / 9-16, la pagina segue il suono). In orizzontale e sul computer, tutti e 16.
- Batteria: campioni TR-808 di Michael Fischer (1994, "absolutely free") da `smpldsnds/drum-machines`, in formato `.m4a` (20 file). Bongo, darbuka e tamburello sintetizzati.
- Trap rolls con la "raffica" per step (1-4 colpi), scelta tenendo premuto lo step insieme alla dinamica.
- Su iPhone in verticale il nome della traccia sta **sopra** la riga: con 8 step da 44 px non c'è spazio a lato. Volume, suono, M e S stanno nella vista **Mixer**; da 1340 px in su griglia e mixer sono affiancati.
- La prima volta parte il groove **Boom bap** (90 BPM, il default della specifica). Dopo, all'avvio torna **l'ultimo lavoro in corso** (salvato da solo dopo 0,4 s e quando l'app va in secondo piano), anche se non era salvato con un nome.
- Cambiare groove, aprire un altro beat o un file chiede conferma **solo se ci sono modifiche non salvate**.
- Il tasto **Segui** fa andare la pagina dietro allo step che suona; scegliere una pagina a mano lo spegne. Col menu dello step aperto la pagina resta ferma.
- Oltre alla pressione lunga c'è il tasto **Scegli forza e raffica** sotto la griglia: acceso, un tocco apre il menu. Serve a chi non scopre la pressione lunga e a VoiceOver.
- Velocità e swing hanno i tasti −/+ (su iPhone un cursore si muove solo trascinando).
- **Ordine delle fasi cambiato** (Fase 2): l'utente ha chiesto prima il salvataggio con nome e i suoni personalizzabili, presi da FL Studio (completezza) e GarageBand (facilità). Il tutorial (uso, strumenti, sonorità dei generi) arriva alla fine di tutte le fasi, anche dentro l'app.
- Salvataggio: tasto **Salva** (la prima volta chiede il nome; Ctrl/Cmd+S sul computer), **I miei beat** toccando il nome in alto (apri, rinomina, duplica, scarica, elimina con conferma), menu **File** (nuovo, salva con nome, scarica/apri il file `.json`, esporta audio).
- Export solo **WAV** (16 bit stereo), 1/2/4/8 battute più 2 s di coda. In due passi (crea, poi salva/condividi) perché iPhone vuole un tocco fresco per aprire Condividi. Sul computer Chrome/Edge fanno scegliere cartella e nome.
- **Scheda Suono** per ogni traccia (dal mixer, dal menu dello step, dal nome della traccia da 1000 px): qualsiasi suono su qualsiasi traccia, 7 manopole semplici (Volume, Intonazione, Lunghezza, Tono, Spinta, Riverbero, Eco) e **Avanzate** (Attacco, Rilascio, Risonanza, Pan, filtro passa-basso/alto, Al contrario). Prova, Ripristina (torna al kit), doppio tocco su una manopola = valore di partenza.
- **Kit** per genere (Roots, Dancehall, Dembow, Boom bap, Trap 808, Mediterraneo): suoni e manopole di tutte le tracce. Ogni groove porta il suo kit; dal mixer si cambia solo il kit, e se hai cambiato i suoni a mano chiede conferma.
- **Fase 3 divisa in due**: 3A (basso, accordi in levare, blocco scala, giri pronti, basso dagli accordi) e 3B (melodia con synth e fiati, tastiera da suonare e **registrare**, MIDI sul computer). La 3B parte dopo che l'utente ha provato la 3A sull'iPhone.
- Note e accordi si mostrano in **Do Re Mi** ("Lam", "Re", "Si°"); nel file `.json` restano in inglese ("A2", "Am").
- Viste **Batteria · Basso · Accordi · Mixer**. Tonalità (12 note) e scala (minore, maggiore, araba/hijaz) valgono per basso e accordi: cambiare la nota di casa sposta tutto, cambiare la scala porta le note "stonate" sulla più vicina.
- **Giro** di 1, 2 o 4 battute per basso e accordi (la batteria resta 1 battuta e si ripete). Allungando si copia; accorciando chiede conferma solo se si perde qualcosa.
- Basso: piano roll monofonico (una nota nuova accorcia la precedente), durata delle note nuove 1/2/4/8 step, pressione lunga o tasto **Scegli forza e glide** per il menu della nota. **Basso dagli accordi** con 6 linee (one drop, steppers, dancehall, reggaeton, trap 808 con glide, boom bap): chiede prima se il basso ha già note.
- Accordi: 2 caselle per battuta, i 7 accordi della scala (toccandoli si sentono), 5 ritmi (skank, skank in levare, bubble, lungo, dembow) e 12 giri pronti filtrati per scala; un giro pronto chiede prima se ci sono accordi.
- **Fase 3B**: vista **Melodia** (5 viste: Batteria · Basso · Accordi · Melodia · Mixer), una nota alla volta come il basso, senza "Basso dagli accordi". Tasto **Tastiera** in Basso e Melodia: resta attaccata in fondo allo schermo; con Blocco scala 2 file da 7 note della scala (nota di casa in oro), senza un pianoforte di un'ottava dal Do più vicino; Ottava −/+.
- **Registra** (pallino rosso, l'unico rosso fuori dal mute): fa partire il beat se è fermo, ogni giro aggiunge note, una nota suonata sopra un'altra la sostituisce; si spegne con un tocco o con Stop.
- Tastiera MIDI solo sul computer (Chrome/Edge), nella traccia della vista aperta; su iPhone una riga spiega perché non c'è.
- **Fase 4**: sesta vista **Dub** (su iPhone i 6 tasti delle viste sono larghi circa 57 px). Gli effetti suonati a mano finiscono nel file con **Registra il mix** (registra l'esibizione, WAV). Il filtro a mano **resta dove lo lasci** (doppio tocco o "Al centro" lo spengono). Il riverbero comune si sceglie **Sala o Molla**, più il tasto **Colpo di molla**. Sirena in 3 tipi: Classica, Sale, Laser.
- Nel beat (schema v5, `mix`) si salvano EQ, tempo e ripetizioni dell'eco, Sala/Molla, compressione e volume generale; filtro a mano, lanci, sirena e molla no. Groove e kit non toccano il mix.
- **Fase 5 tutta insieme**. Ogni pattern (A-D) ha **note e suoni** suoi: batteria, basso, accordi, melodia, sampler, giro, kit e manopole. Uguali per tutta la canzone: BPM, swing, tonalità, nome, mix del Dub, volume/mute/solo. Un pattern nuovo parte vuoto con i suoni di A; "Copia il pattern aperto in…" e "Svuota" stanno nella finestra Canzone. Un groove cambia batteria, kit e BPM del pattern aperto.
- Riga sotto il tamburello: `A B C D` (accesa = quella che modifichi, puntino = quella che suona) e **Canzone**. **↶ ↷** stanno a destra delle pagine 1-8/9-16 (sull'iPhone nella riga dei pattern non c'era posto); sul computer anche Ctrl/Cmd+Z e Ctrl/Cmd+Maiuscolo+Z (o Ctrl+Y).
- **Finestra Canzone**: "Suona la canzone", blocchi in fila (tocco → Prima, Dopo, Togli; massimo 32; l'ultimo non si toglie), Aggiungi A-D, durata. Con Segui acceso il pattern aperto segue quello che suona; toccare una lettera spegne Segui. Registra (tastiera) spegne "Suona la canzone".
- **Vista Sampler** (7 viste: su iPhone due file da 4 + 3): Apri un file… o Registra col microfono (massimo 60 s), forma d'onda con i tagli, 8 o 16 pezzi, Parti uguali o Sui colpi, pad da 72 px (un tocco suona e sceglie), inizio del pezzo con −/+ di 10 ms, griglia con una riga per pad. Il sampler ha la sua riga nel Mixer e la sua scheda Suono (senza scelta del suono).
- Export: "Tutta la canzone" accanto a 1/2/4/8 battute (scelto da solo se la canzone ha più di un blocco).
- **Fase 6**: niente vista nuova. Il tasto **"?"** (accanto a ↶ ↷, e nel Mixer, nella scheda Suono, nella finestra Canzone) apre **Impara** sulla scheda giusta. 5 sezioni: Strumenti (12 schede con Senti e Portami lì), Generi (8 schede con Senti un esempio e Usalo nel mio beat, che chiede conferma se il pattern ha note), Lezioni (6, con la domanda "quale senti?" e "Provalo nel tuo beat"), Idee, Guida (8 capitoli con Portami lì e "Fai il giro guidato").
- Gli **esempi** suonano al posto del beat senza toccarlo; chiudendo Impara si torna al beat, fermo.
- **Idee**: 8 stili (gli stessi dei generi; Dub = Steppers), parti a scelta, scrive nel pattern aperto con `edit()` e fa partire il beat; "Un'altra idea", un solo "Annulla", "Usa velocità e swing del genere" a parte. Usa la tonalità del beat. Kit nuovo **Latino** (claves, conga).
- **Giro guidato**: invito la prima volta (`localStorage` `radici-tour` = `visto`), 12 tappe sui tasti con `data-tour` (11 da 700 px in su: niente Segui). Il riquadro va dalla parte opposta al tasto.
- **Fumetti** (solo mouse o Tab): attributo `data-aiuto` sul comando o sul gruppo; compaiono dopo 0,5 s.
- **Fase 7**: Claude risponde con il **testo a griglie** (l'app accetta anche il JSON); una **versione a ogni Salva e a ogni import**; Claude può cambiare anche **manopole e mix**. Nel menu File: **Manda a Claude…** (Note per Claude salvate nel beat, anteprima, Copia il testo, Condividi…, Scarica anche il file .json), **Importa da Claude…** (Incolla, Apri un file .json o .txt, Controlla → cosa cambia e righe saltate, Senti prima, Usa questa versione; se il beat non ha nome lo chiede lì), **Versioni del beat…** (Senti, Torna a questa con conferma se ci sono modifiche non salvate). Guida: capitolo "Lavorare con Claude". Eliminare un beat elimina le sue versioni.

- **Fase 8**: Cloudflare (gratis), accesso con GitHub, ammesso solo `enea-tech`. **Tutti i beat salvati** vanno online da soli dopo il collegamento (il suono del sampler no). Le modifiche di Claude arrivano come **proposta da controllare**, mai sul beat direttamente. Uno strumento `modifica_beat` con il testo a griglie al posto di `cambia_bpm`/`aggiungi_note`/`modifica_pattern`. Nel menu File: **Radici online…** (Collega, indirizzo per Claude con Copia e i passi per claude.ai, Scollega).

## Limiti e note utili
- **iPhone e modalità silenziosa**: `navigator.audioSession.type = 'playback'` (Safari, iOS 17+), in `src/audio/iosSession.ts`. Nessun test automatico può simularlo: lo prova l'utente sul telefono.
- **iOS ferma l'audio** delle web app in secondo piano o a schermo spento.
- **iPhone in orizzontale**: 8 tracce da 44 px non stanno nei 393 px di altezza, quindi la pagina scorre in verticale.
- **Safari non installato**: se il sito non si apre per 7 giorni, iOS può cancellare i beat salvati nell'app. Con Radici installata sulla Home non succede; conviene comunque scaricare ogni tanto il file del beat. L'app chiede al browser di tenere i dati (`navigator.storage.persist`).
- Su iPhone i file passano sempre dal pannello **Condividi**: la cartella si sceglie lì.
- Il WAV pesa circa 10 MB al minuto. Niente MP3: servirebbe una libreria da valutare per licenza.
- I suoni sintetizzati e le manopole dei kit sono progettati con regole di sintesi, **senza ascolto**: vanno giudicati a orecchio dall'utente.
- Il limiter di Tone non ferma del tutto i colpi più rapidi: dalla Fase 4 li arrotonda il salvavita in fondo al master, quindi il WAV non arriva mai al massimo. Con EQ e compressione al massimo il suono si "schiaccia" un po', ma non gracchia.
- **Registra il mix** usa il registratore del browser (Safari da iOS 14.5): va provato sul telefono vero. Lo schermo deve restare acceso (in secondo piano iOS ferma l'audio). Il file passa da un formato compresso prima di diventare WAV: qualità da buon m4a.
- Molla, sirena, eco "a nastro" e compressore sono progettati con le regole della sintesi, **senza ascolto**: li giudica l'utente. Il VU segna il picco, non la media. Con 3 filtri EQ per 11 tracce l'export è un po' più lento (3 export di fila nei test: circa 17 s).
- Pad Lancio d'eco e Sirena con VoiceOver: se il doppio tocco arriva solo come click fanno da interruttore (un tocco accende, uno spegne); se iOS manda anche il dito giù e su, il suono parte e si ferma subito, come la tastiera. Non è provato su un iPhone vero.
- Il VU e il cronometro di Registra il mix si ridisegnano con `requestAnimationFrame` solo con la vista Dub aperta: con la finestra nascosta non si muovono (l'audio sì).
- Nei test Playwright il selettore di file di Chrome e il pannello Condividi sono finestre del sistema: i test li spengono e usano il download normale. Ogni test apre l'app con `apri(page)`, che aspetta `.app`: l'app si disegna solo dopo aver letto il lavoro in corso.
- **VoiceOver e manopole**: la manopola è un `role="slider"` (frecce col passo dei −/+, Canc = valore di partenza). Lo scorrimento su/giù di VoiceOver non è provato su un iPhone vero; in alternativa c'è il cursore della scheda Suono.
- "Salva e scarica il file": su iPhone Condividi si apre dopo il salvataggio nell'app; se iOS lo blocca, il beat è comunque salvato e si scarica da I miei beat.
- **Basso elettrico e chitarra** funzionano offline solo dopo averli scelti una volta con internet (circa 3 MB in tutto).
- Basso reggae, 808, piano elettrico, organo, ritmi degli accordi, giri pronti e linee di basso sono scritti con le regole dei generi, **senza ascolto**: li giudica l'utente.
- **Web MIDI non esiste su iPhone** (nessun browser): la tastiera MIDI funziona solo sul computer con Chrome o Edge.
- Su iPhone l'audio si accende solo quando il dito si **alza**: se nessuno ha ancora toccato Play o Registra, il primo tasto della tastiera accende l'audio e si sente dal secondo.
- La compensazione del ritardo (`baseLatency` + `outputLatency`) e il tempo del dito si giudicano solo sul telefono vero. Tromba, sax e trombone (3,2 MB) offline solo dopo averli scelti una volta; il trombone arriva al Re4, più in alto si "stira".
- La tastiera sullo schermo non segue VoiceOver come un pianoforte: col doppio tocco di VoiceOver la nota parte e si ferma subito.
- Piano roll su iPhone: la colonna dei nomi è stretta (1,5 rem) perché 8 caselle da 44 px stiano in 393 px; sotto i 393 px (iPhone SE, mini) le caselle scendono a circa 42 px.
- Il lavoro in corso si scrive 0,4 s dopo l'ultima modifica (o quando l'app va in secondo piano): ricaricare la pagina prima di quel momento ritrova la versione precedente. I beat salvati con nome no, si scrivono subito.
- Durante l'export il Play non parte, e l'export non parte mentre il Play si sta avviando (Tone usa un solo contesto audio alla volta).
- Schermi larghi 320-360 px (iPhone SE prima serie, alcuni Android): gli step scendono a 38-43 px, sotto i 44.
- Il volume nel mixer non ha −/+: per la precisione c'è la manopola Volume nella scheda Suono, con i suoi −/+.
- Stop non è istantaneo: i colpi già programmati (circa 0,1 s) e le code lunghe della kick 808 finiscono di suonare.
- Contrasto: lo step spento ha un contorno `--step-bordo` (3:1 sullo sfondo); le scritte rosse usano `--peperoncino-testo`, non `--peperoncino`.
- **WebKit di Playwright su Windows non ha l'audio web** (`AudioContext` assente). Per questo esiste il profilo `iphone-chrome`, e i test audio vengono saltati su `iphone-safari`.
- **Su Windows**, fermare un `vite preview` avviato in background lascia acceso il processo `node`: controlla la porta 4173 e chiudilo.
- `npm audit`: 4 avvisi "moderati" su `glob` e `minimatch` dentro `workbox-build`. Girano solo in build sul PC e non finiscono nell'app. L'unica correzione proposta è declassare il plugin PWA, quindi per ora restano.
- Chrome avvisa "AudioContext was not allowed to start" al caricamento: è normale, perché l'audio parte al primo tocco.
- **Microfono su iPhone**: Safari chiede il permesso la prima volta; mentre registra iOS può abbassare le casse o passare all'auricolare (meglio le cuffie). Non provato su un iPhone vero. Il file registrato è compresso (m4a o webm) come Registra il mix.
- Suoni del sampler: iPhone apre m4a, mp3, wav, aiff; altri formati forse no (l'app lo dice). Massimo 20 MB, si usa il primo minuto: un suono più lungo si tiene come WAV del primo minuto (all'apertura però il telefono lo decodifica tutto una volta, e un mp3 lungo pesa in memoria). Il `.json` con un suono pesa di più (circa 1 MB ogni 30 s di m4a, un terzo in più per il base64). Come i beat, senza app installata iOS può cancellarli dopo 7 giorni.
- "Sui colpi" cerca dove l'energia sale di colpo (finestre da 10 ms): va bene per voce e batteria, con musica piena meglio "Parti uguali" e ritoccare.
- Cambio di blocco dal vivo: tipo di filtro e Spinta del nuovo pattern scattano circa 0,1 s prima del blocco; nell'export è tutto preciso. Nell'export della canzone il compressore lavora pattern per pattern (differenza minima rispetto a Registra il mix). Una canzone di 6 minuti usa circa 200 MB di memoria durante l'export: su un iPhone vecchio potrebbe non farcela.
- Se iOS rifiuta Condividi perché il file (beat con suoni del sampler) ha richiesto troppo tempo, l'app passa al download normale.
- Un pattern rovinato in un file o nel magazzino torna vuoto, il resto del beat si apre. Un'altra scheda con una Radici vecchia aperta può bloccare l'aggiornamento del magazzino (versione 2): l'app lo dice invece di aspettare.
- Annulla/Ripeti non sopravvive al ricaricamento della pagina (il beat sì).
- In `playwright.config.ts` il profilo `computer` ha il microfono finto di Chrome (un suono di prova, già permesso).
- Testi, esempi, schede dei generi e regole del generatore (Fase 6) sono scritti con le regole dei generi, **senza ascolto**: li giudica l'utente. Le lezioni non segnano quali hai già fatto.
- I fumetti esistono solo col mouse o col Tab: sul telefono ci sono i "?". VoiceOver non li legge (non sono collegati al comando): le cose importanti stanno già nel nome del comando o nelle righe d'aiuto.
- Il giro guidato tiene il fuoco (`aria-modal`, il Tab torna su Avanti), ma col dito i tasti dietro restano toccabili. Con VoiceOver su un iPhone vero non è provato.
- Gli esempi si fermano chiudendo Impara: se Impara si chiude mentre l'audio si sta ancora accendendo, il beat non parte al loro posto (`playExample` lo ferma).
- Nei test Playwright `beforeEach` segna il giro come visto; solo il test del giro lo toglie.
- **Claude non sente il beat**: lavora sulle note scritte; quello che propone va giudicato a orecchio ("Senti prima"). Con "Manda a Claude" copia e incolla sono a mano; dalla Fase 8 c'è anche il connettore (Radici online).
- Su iPhone il tasto **Incolla** può mostrare il fumetto di sistema "Incolla" da toccare, o non funzionare: si tiene premuto nel riquadro. "Senti" fa sentire il pattern aperto della versione, non tutta la canzone.
- Il suono del sampler (audio) non va a Claude: lui vede solo i colpi dei pad e le manopole. Le **versioni** stanno nell'app come i beat (senza app installata iOS può cancellarle dopo 7 giorni) e non finiscono nel file `.json`. Un `.json` aperto in Importa sostituisce tutto il beat; i suoni del sampler che porta restano nel magazzino anche se non lo usi.
- Gli appunti di Windows scrivono gli a capo come `\r\n`: il test di Copia li riporta a `\n`.
- **Radici online**: con Claude **Free** c'è un solo connettore personalizzato. Claude non sente: le proposte si ascoltano con "Senti prima". Telefono e computer **non si sincronizzano**: ognuno manda i suoi beat, e un beat dell'altro arriva solo come proposta ("Apri come beat nuovo"). Rinomina non cambia la data del beat: se in quel momento manca la rete, il nome nuovo arriva online al prossimo Salva.
- Limiti gratuiti di Cloudflare (Workers 100.000 richieste al giorno, D1 5 GB, KV 1.000 scritture al giorno): oltre si ferma fino al giorno dopo, nessun addebito. `POST /api/collega` è aperto a tutti: al massimo 20 codici in corso insieme.
- Il codice di collegamento protegge solo se l'utente lo confronta: chi gli manda un link `/collega` con un altro codice potrebbe farsi collegare (la pagina lo avvisa). Le pagine di consenso e collegamento non sono provate con VoiceOver.
- Il connettore accetta solo Claude da claude.ai/claude.com (anche l'app di Claude per iPhone): programmi con un indirizzo di ritorno locale (Claude Code, l'ispettore MCP) sono rifiutati. Il token dell'app non scade: Scollega lo toglie.
- Nei test Playwright il centralino è finto (`page.route('**/api/**')`, service worker bloccato); quello vero si prova a mano dopo il deploy.
- In questa installazione un hook ("Fact-Forcing Gate") chiede, prima di creare o modificare un file, chi lo usa e l'istruzione dell'utente: va soddisfatto, non aggirato.

## Stato delle fasi
- [x] **Fase 0**: progetto base, pagina "Hello beat" con il tamburello, PWA, test, pubblicata su https://enea-tech.github.io/radici/ *(da provare dall'utente su iPhone, anche in modalità silenziosa)*
- [x] **Fase 1**: drum machine a 16 step, 8 tracce, 6 groove pronti, mute/solo, forza e raffiche *(da provare dall'utente su iPhone: suono, pressione lunga, silenzioso)*
- [x] **Fase 2**: salvataggio con nome (IndexedDB e file), lavoro in corso salvato da solo, export WAV, scheda Suono con manopole, 6 kit, 8 campioni 808 nuovi e il tamburello *(da provare dall'utente su iPhone: salva e riapri, export su WhatsApp, manopole)*
- [x] **Fase 3A**: basso (piano roll, glide), accordi in levare (skank, bubble), tonalità e scala, giro da 1/2/4 battute, giri pronti, basso dagli accordi, 2 strumenti campionati *(da provare dall'utente su iPhone: giro Roots + basso, cambio tonalità, 808 con glide, export)*
- [x] **Fase 3B**: melodia (synth lead, tromba, sax, trombone), tastiera sullo schermo da suonare e registrare, tastiera MIDI sul computer *(da provare dall'utente su iPhone: tastiera e Registra, tempo del dito, fiati)*
- [x] **Fase 4**: EQ a 3 bande per traccia, vista Dub (filtro a mano, lancio d'eco, sirena, colpo di molla, eco a tempo, Sala/Molla), master con compressore, limiter, salvavita e VU, Registra il mix in WAV *(da provare dall'utente su iPhone: dub del riddim Roots registrato e mandato su WhatsApp, EQ sul basso, Molla)*
- [x] **Fase 5**: pattern A-D con note e suoni propri, canzone a blocchi (finestra Canzone, Segui, export di tutta la canzone), sampler (file o microfono, 8/16 pezzi, pad, griglia), Annulla/Ripeti *(da provare dall'utente su iPhone: strofa e ritornello, canzone A A B B A, voce dal microfono nel sampler, export su WhatsApp)*
- [x] **Fase 6**: modalità Impara (schede di strumenti e generi con esempi, 6 lezioni con la domanda, generatore di idee), Guida a capitoli, giro guidato, fumetti col mouse *(da provare dall'utente su iPhone: giro guidato, "?" nel Basso, lezione In levare, idea Reggaeton e Annulla, Guida con Portami lì)*
- [x] **Fase 7**: collegamento con Claude (Manda a Claude col testo a griglie e la nota, Importa da Claude con le differenze e Senti prima, versioni del beat a ogni Salva e import, capitolo della Guida, `docs/formato-progetto.md`) *(da provare dall'utente su iPhone: nota, Copia, incolla in Claude, Importa, Senti prima, Usa, Versioni)*
- [x] **Fase 8**: Radici online (centralino su Cloudflare con login GitHub, i beat salvati vanno online), connettore MCP per Claude (`elenca_beat`, `leggi_beat`, `modifica_beat`), proposte da controllare nell'app *(da provare dall'utente su iPhone: Collega, connettore su claude.ai, "elenca i miei beat", una modifica, la striscia, Senti prima, Usa questa versione)*
