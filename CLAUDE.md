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
- Salvataggio futuro: IndexedDB (Fase 3). Nessun account, nessun server.

### Struttura
```
src/core/    logica pura: project.ts (schema v1 e funzioni che lo modificano), playback.ts (whoPlays, mute/solo, raffiche)
src/audio/   engine.ts (avvio audio, iPhone), drumKit.ts (canali, campioni, synth), beatPlayer.ts (scheduler, play/stop)
src/state/   useBeat.ts: store Zustand (progetto, groove, stato audio, playhead). Ogni modifica passa da edit(fn) con una funzione di src/core
src/ui/      componenti e stile (tokens.css = colori, app.css = layout, tamburello.css = tasto Play)
src/data/    sounds.ts (suoni e nomi delle tracce), grooves.ts (groove pronti scritti come testo '3...2...')
public/      icon.svg, campioni 808 in public/samples/tr808/ (con CREDITI.txt)
docs/        prompt originale, piano e documentazione
```

### Come funziona il suono (Fase 1)
- Il tamburello è il tasto Play: al primo tocco sblocca l'audio, carica i 12 campioni (`Tone.loaded()`) e avvia il Transport.
- `beatPlayer.ts`: `scheduleRepeat(onStep, '16n')`; a ogni sedicesimo legge il progetto **attuale** dallo store, chiede a `whoPlays` chi suona e programma i colpi all'orario `time` di Tone. Le raffiche dividono lo step in parti uguali. La luce dello step passa da `getDraw()`.
- Swing: `transport.swing = swing / 100` con `swingSubdivision = '16n'` (50% = sensazione a terzina). Tone ritarda i sedicesimi dispari di 2/3 × swing, quindi le raffiche usano la durata vera dello step (`stepLength` in `playback.ts`), non il sedicesimo pieno.
- Mix: un `Tone.Channel` per traccia e un `Limiter(-1)` finale. Il mute e il solo li decide `isAudible` in `src/core`; volume e mute vanno in **un solo valore** (`volume.value = audible ? gainToDb(v) : -Infinity`): il `.mute` di Tone scambia il volume 0 per "muto" e lo riporta a tutto volume.
- Caricamento: un'attesa (`onload`/`onerror`) per ogni campione. `Tone.loaded()` non va bene: aspetta solo il primo download e non vede gli altri che falliscono.
- `play()` ha il blocco `starting`: due tocchi veloci su Play non devono creare due motori.
- Forza → volume: piano 0.35, medio 0.65, forte 1. L'hi-hat chiuso taglia l'aperto (`releaseAll`).

## Comandi
- `npm run dev`: app in sviluppo su http://localhost:5173/radici/
- `npm test`: test della logica (Vitest)
- `npm run e2e`: build, poi test nel browser su 3 profili: `computer`, `iphone-safari` (WebKit), `iphone-chrome` (schermo iPhone con motore Chrome)
- `npm run build`: build di produzione in `dist/`

## Design ("notte di festa nel Salento")
- Colori (`src/ui/tokens.css`): mare di notte `#0e1b2c` (sfondo), fondale `#16283d`, pietra leccese `#ead9b5` (testo), luminaria `#ffb627` (acceso), peperoncino `#e8442e` (**mute**), ulivo `#79b45c` (**solo**). Rosso, oro e verde reggae solo con una funzione precisa.
- Elemento forte: il **tamburello** della pizzica, con i sonagli che si accendono come le luminarie. È lo stesso motivo dell'icona.
- Pulsanti di almeno 44 px. Sui pulsanti la selezione del testo e il menu "Copia" sono disattivati, così la pressione lunga resta libera.

## Decisioni prese con l'utente
- Nome **Radici**. Cartella `C:\Users\eneap\progetti\radici`, fuori da OneDrive.
- Griglia su iPhone in verticale: **due pagine da 8 step** (tasto 1-8 / 9-16, la pagina segue il suono). In orizzontale e sul computer, tutti e 16.
- Batteria: campioni TR-808 di Michael Fischer (1994, "absolutely free") da `smpldsnds/drum-machines`, in formato `.m4a`. Bongo e darbuka sintetizzati.
- Trap rolls con la "raffica" per step (1-4 colpi), scelta tenendo premuto lo step insieme alla dinamica.
- Su iPhone in verticale il nome della traccia sta **sopra** la riga: con 8 step da 44 px non c'è spazio a lato. Volume, suono, M e S stanno nella vista **Mixer** (tasto Griglia/Mixer); da 1340 px in su griglia e mixer sono affiancati.
- All'avvio c'è il groove **Boom bap** (90 BPM, il default della specifica). Cambiare groove dopo aver modificato il beat chiede conferma (in Fase 1 non c'è salvataggio).
- Il tasto **Segui** fa andare la pagina dietro allo step che suona; scegliere una pagina a mano lo spegne. Col menu dello step aperto la pagina resta ferma.
- Oltre alla pressione lunga c'è il tasto **Scegli forza e raffica** sotto la griglia: acceso, un tocco apre il menu. Serve a chi non scopre la pressione lunga e a VoiceOver.
- Velocità e swing hanno i tasti −/+ (su iPhone un cursore si muove solo trascinando).

## Limiti e note utili
- **iPhone e modalità silenziosa**: `navigator.audioSession.type = 'playback'` (Safari, iOS 17+), in `src/audio/iosSession.ts`. Nessun test automatico può simularlo: lo prova l'utente sul telefono.
- **iOS ferma l'audio** delle web app in secondo piano o a schermo spento.
- **iPhone in orizzontale**: 8 tracce da 44 px non stanno nei 393 px di altezza, quindi la pagina scorre in verticale.
- In Fase 1 il beat non si salva: ricaricando la pagina torna il groove di partenza.
- Schermi larghi 320-360 px (iPhone SE prima serie, alcuni Android): gli step scendono a 38-43 px, sotto i 44.
- Il volume nel mixer non ha −/+: su iPhone si regola solo trascinando.
- Stop non è istantaneo: i colpi già programmati (circa 0,1 s) e le code lunghe della kick 808 finiscono di suonare.
- Contrasto: lo step spento ha un contorno `--step-bordo` (3:1 sullo sfondo); le scritte rosse usano `--peperoncino-testo`, non `--peperoncino`.
- **WebKit di Playwright su Windows non ha l'audio web** (`AudioContext` assente). Per questo esiste il profilo `iphone-chrome`, e i test audio vengono saltati su `iphone-safari`.
- **Su Windows**, fermare un `vite preview` avviato in background lascia acceso il processo `node`: controlla la porta 4173 e chiudilo.
- `npm audit`: 4 avvisi "moderati" su `glob` e `minimatch` dentro `workbox-build`. Girano solo in build sul PC e non finiscono nell'app. L'unica correzione proposta è declassare il plugin PWA, quindi per ora restano.
- Chrome avvisa "AudioContext was not allowed to start" al caricamento: è normale, perché l'audio parte al primo tocco.
- In questa installazione un hook ("Fact-Forcing Gate") chiede, prima di creare o modificare un file, chi lo usa e l'istruzione dell'utente: va soddisfatto, non aggirato.

## Stato delle fasi
- [x] **Fase 0**: progetto base, pagina "Hello beat" con il tamburello, PWA, test, pubblicata su https://enea-tech.github.io/radici/ *(da provare dall'utente su iPhone, anche in modalità silenziosa)*
- [x] **Fase 1**: drum machine a 16 step, 8 tracce, 6 groove pronti, mute/solo, forza e raffiche *(da provare dall'utente su iPhone: suono, pressione lunga, silenzioso)*
- [ ] Fase 2: basso, accordi e melodia
- [ ] Fase 3: mix, effetti, salvataggio, export WAV
- [ ] Fase 4: canzone e sampler
- [ ] Fase 5: modalità Impara
- [ ] Fase 6: collegamento con Claude
- [ ] Fase 7 (solo se richiesta): connettore MCP
