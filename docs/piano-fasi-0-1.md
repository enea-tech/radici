# Radici: piano di Fase 0 e Fase 1

## Contesto
Vuoi una web app installabile su iPhone per creare beat nel tuo stile (reggae e dancehall salentino, reggaeton, rap e trap italiano, sapori mediterranei e arabi) che ti insegni anche la musica. Il file `prompt-app-beat.md` divide il lavoro in fasi. Questo piano copre solo la **Fase 0** (preparazione e primo deploy) e la **Fase 1** (drum machine). Le fasi successive le pianifichiamo una alla volta.

**Decisioni prese con te:**
- Nome: **Radici**. Indirizzo finale: `https://<tuo-utente>.github.io/radici/`
- Cartella: **C:\Users\eneap\progetti\radici**, fuori da OneDrive (la cartella vecchia resta com'è)
- GitHub: l'account ce l'hai già; il nome utente te lo chiedo al momento della pubblicazione
- iPhone in verticale: **due pagine da 8 step**; in orizzontale e sul computer, tutti e 16

**Cosa ho verificato prima di scrivere il piano:**
- Sul PC ci sono Node 24, npm 11 e git. Manca `gh` (lo strumento GitHub da terminale), ma non serve: la pubblicazione passa da git e dal sito di GitHub.
- Versioni attuali, tutte compatibili tra loro: Tone.js 15.1, Vite 8, React 19, Zustand 5, vite-plugin-pwa 2, Vitest 5, Playwright 1.66.
- Tone.js 15 (da Context7): si usa `Tone.getTransport()` e `Tone.getDraw()`. I vecchi `Tone.Transport` e `Tone.Draw` sono deprecati, cioè ancora funzionanti ma destinati a sparire. Lo swing si regola con `transport.swing` e `swingSubdivision`.
- Suoni 808 (`smpldsnds/drum-machines`): campioni registrati da Michael Fischer nel 1994 da una TR-808 vera, dichiarati gratuiti ("ABSOLUTELY FREE!"). Il repository li definisce di pubblico dominio, ma non contiene un file di licenza. Ci sono kick, snare, rimshot, clap, hi-hat chiuso e aperto, maracas (lo shaker) e conga bassa, media e alta, in formato `.m4a`, che funziona su iPhone, Chrome e Firefox.
- La skill tonejs l'ho letta: è innocua. Come chiedevi, la parte sui suoni d'interfaccia non la applico ai beat.

---

## Fase 0: preparazione

### 0.1 Spostare il progetto
1. Creo `C:\Users\eneap\progetti\radici` e ci copio `.claude\` (impostazioni e skill tonejs), `.mcp.json` e `skills-lock.json`. Copio e basta, non cancello niente.
2. Sposto questa chat nella nuova cartella con lo strumento "cambia cartella" dell'app: si continua qui, senza aprire niente di nuovo.
3. Controllo con `claude plugin list` che i plugin di progetto vengano ancora visti. Se mancano, ti chiedo l'OK e rilancio gli stessi comandi di installazione. Context7 probabilmente ti chiederà di nuovo l'approvazione, perché l'app la ricorda per cartella.

### 0.2 Scheletro dell'app
- Creo il progetto con il modello ufficiale **Vite + React + TypeScript** (`create-vite`, modello `react-ts`).
- **Librerie, ognuna con il suo motivo:**
  - `tone`: il motore audio. Fa da centralina: sintetizzatori, campioni ed effetti, tutti a tempo.
  - `zustand`: tiene lo stato dell'app (il beat attuale) in un posto solo. È piccolissima.
  - `vite-plugin-pwa`: crea il "service worker" (un piccolo programma che salva l'app sul telefono per usarla offline) e il file che permette di installarla sulla Home.
  - `@vite-pwa/assets-generator` (solo sviluppo): da un unico disegno crea tutte le misure di icona che chiedono iPhone e Android.
  - `vitest` (solo sviluppo): test automatici della logica.
  - `@playwright/test` (solo sviluppo): test nel browser vero, anche in modalità iPhone. Servono i browser di prova, circa 250 MB da scaricare una volta sola (`npx playwright install chromium webkit`).
  - Font: se il design ne richiede uno particolare, te lo dico prima. Andrebbe incluso nell'app, così funziona offline e non dipende da Google.
  - **Niente altro**: niente librerie per la grafica, per le pagine o per la validazione. Bastano il CSS e TypeScript.
- **Struttura delle cartelle**, con i dati del beat separati dalla grafica come chiede la sezione 5:
  ```
  src/
    core/      logica pura del beat: schema JSON, funzioni setStep, setBpm... (testate)
    audio/     motore Tone.js: avvio, suoni, scheduler
    state/     store Zustand (fa da ponte tra core, audio e grafica)
    ui/        componenti React e stile
    data/      groove pronti, elenco suoni, crediti
  public/samples/tr808/   i campioni 808 (con il file dei crediti)
  tests/e2e/   test Playwright
  docs/        documentazione (es. formato-progetto.md, più avanti)
  ```
- `git init`, `.gitignore` (esclude `node_modules` e `dist`), primo commit.

### 0.3 Pagina "Hello beat"
- Una pagina scura, con i primi colori dell'app, e un pulsante grande "Suona". Al primo tocco l'audio si sblocca (è una regola dei browser) e suona una nota.
- Scrivo subito il **modulo di avvio audio** `src/audio/engine.ts`, che servirà a tutte le fasi:
  - `Tone.start()` al primo tocco;
  - su iPhone imposta `navigator.audioSession.type = "playback"`. È il modo ufficiale di Safari per far suonare l'audio **anche con l'interruttore silenzioso attivo** (vedi i limiti più sotto);
  - quando torni nell'app dopo averla lasciata, riaccende l'audio se iOS l'ha sospeso.

### 0.4 PWA (installabile e offline)
- Manifest con nome "Radici", tema scuro, icona disegnata da me (un sole sul mare, in stile app), `apple-touch-icon` e i tag che servono a iOS per aprirla a schermo intero.
- Il service worker salva l'app al primo avvio; da lì funziona anche senza internet.

### 0.5 Test e controlli
- `npm test` (Vitest) con un primo test, `npm run e2e` (Playwright) con due "dispositivi": **computer (Chromium)** e **iPhone 15 (WebKit, il motore di Safari)**.
- I test girano sulla versione di produzione (`vite build` + `vite preview`), cioè la stessa che andrà online.

### 0.6 Pubblicazione su GitHub Pages
1. Preparo `.github/workflows/deploy.yml`, preso dalla guida ufficiale di Vite e con in più i test prima della build: se un test fallisce, non pubblica. In `vite.config.ts` imposto `base: '/radici/'`.
2. **Qui mi fermo e ti guido, passo passo:**
   - su github.com crei un repository **pubblico**, vuoto, chiamato `radici`;
   - **privacy**: in un repository pubblico ogni commit mostra nome ed email di chi l'ha fatto. Ti spiego come prendere l'email anonima che offre GitHub (`...@users.noreply.github.com`) e la imposto solo per questo progetto. Il nome che risulta adesso è il tuo nome e cognome: se preferisci un nickname, lo cambiamo;
   - faccio il `push`. Si apre una finestra di login GitHub nel browser e il login lo fai tu;
   - in Settings → Pages → Source scegli **GitHub Actions**.
3. Quando la pubblicazione è finita, controllo il sito online con Playwright.

### 0.7 Chiusura della fase
- `CLAUDE.md` con le regole (italiano semplice, zero costi, niente `setTimeout` per l'audio, niente melodie o campioni copiati, nessun file cancellato senza chiedere), le scelte tecniche, i comandi, le decisioni prese e lo stato delle fasi.
- Commit: "Fase 0: progetto base, PWA e deploy su GitHub Pages".
- **Come lo provi tu**: apri il link da Safari sull'iPhone, tocca "Suona", poi Condividi → "Aggiungi alla schermata Home". Riprovalo con l'interruttore silenzioso attivo e dimmi se suona.

---

## Fase 1: drum machine

### 1.1 Il beat come dati (`src/core/`)
- **Schema del progetto, versione 1**: un oggetto JSON semplice che più avanti potrai dare a Claude:
  ```json
  {
    "schemaVersion": 1,
    "name": "Il mio beat",
    "bpm": 90,
    "swing": 0,
    "drums": {
      "steps": 16,
      "tracks": [
        { "id": "kick", "sound": "808-kick-corta", "volume": 0.8, "mute": false, "solo": false,
          "steps": [3,0,0,0, 0,0,0,0, 3,0,0,0, 0,0,0,0],
          "rolls": [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1] }
      ]
    }
  }
  ```
  `steps`: 0 = vuoto, 1 = piano, 2 = medio, 3 = forte. `rolls`: quanti colpi a raffica in quello step (1-4).
- **Funzioni semplici**, ognuna con il suo test: `createProject`, `toggleStep`, `setVelocity`, `setRoll`, `setBpm` (limitato a 60-160), `setSwing` (0-100), `setTrackVolume`, `toggleMute`, `toggleSolo`, `setTrackSound`, `applyGroove`. Non modificano mai il progetto vecchio: ne restituiscono uno nuovo. Più avanti questo renderà facili "Annulla" e lo storico delle versioni.
- `whoPlays(project, step)`: decide quali tracce suonano in quello step, con che forza e con quante raffiche, tenendo conto di mute e solo. È il "quadro elettrico" del sequencer: va testato a fondo.

### 1.2 I suoni (`src/audio/`)
- **Campioni 808**: li scarico una volta da `raw.githubusercontent.com/smpldsnds/drum-machines` (solo i file `.m4a`, un totale stimato sotto 1 MB), li salvo in `public/samples/tr808/` con un file dei crediti e li metto nel repository. Così l'app non dipende da siti esterni.
  - Varianti scelte usando le manopole della 808 vera: kick **corta** (reggae, boom bap), **media** e **lunga "boom"** (trap); snare **secca** e **piena**; hi-hat aperto **corto** e **lungo**; rimshot, clap, hi-hat chiuso, maracas, conga bassa, media e alta.
- **Percussione** (traccia 8), a scelta: **Conga** (campione 808), **Bongo** e **Darbuka**, sintetizzati con Tone.js: membrana accordata più un colpetto di rumore per il "tek" della darbuka.
- **Ogni traccia** passa da un `Tone.Channel`, che ha già volume, mute e solo integrati (lo verifico su Context7 prima di usarlo). In Fase 3 lo stesso canale servirà per pan e mandate effetti.
- **Ogni colpo** è una sorgente "usa e getta" con il volume dato dalla dinamica. L'**hi-hat chiuso taglia quello aperto**, come sulla 808 vera.
- I campioni si caricano **al primo tocco su Play** (compare "carico i suoni…"), poi restano salvati dal service worker e funzionano offline.

### 1.3 Il tempo: lo scheduler
- `getTransport().scheduleRepeat(callback, "16n")`. A ogni sedicesimo legge il beat **attuale** dallo store, così le modifiche si sentono subito mentre suona, e programma i colpi all'orario esatto (`time`) che Tone gli passa. Niente `setInterval` o `setTimeout`.
- **Lookahead**: Tone programma i suoni circa 0,1 secondi in anticipo. È come un buffer di sicurezza su una linea: niente scatti o buchi nell'audio.
- **Raffiche (trap rolls)**: uno step con raffica 3 suona 3 colpi ravvicinati dentro quel sedicesimo.
- **Swing** (0-100%): applicato ai sedicesimi con lo swing nativo di Tone.
- **Step illuminato**: `getDraw().schedule()` accende la luce nel momento in cui il suono esce davvero, non quando viene programmato.
- `dispose()` di tutti i nodi audio quando non servono più.

### 1.4 Groove pronti (`src/data/grooves.ts`)
Ogni groove ha i suoi suoni, BPM e swing, e una riga che spiega da dove viene, utile poi per la modalità Impara. I nomi richiamano i tuoi temi.

| Groove | Stile | BPM | Cosa lo caratterizza |
|---|---|---|---|
| One drop | reggae | 75 | niente kick sull'1: kick e rimshot insieme sul 3° tempo |
| Steppers | reggae | 80 | kick su tutti e 4 i tempi, "marcia" |
| Dancehall | dancehall | 96 | kick spezzata 3+3+2, clap secco |
| Dembow | reggaeton | 95 | il classico "bum-ch-bum-chick" |
| Boom bap | rap | 90 | swing marcato, snare su 2 e 4 |
| Trap | trap | 140 | snare solo sul 3° tempo (sensazione dimezzata), hi-hat a raffica |

I ritmi li scrivo io partendo dalle regole di ogni genere: non copio nessun brano.

### 1.5 L'interfaccia (`src/ui/`)
Per lo stile uso il plugin **frontend-design**.
- **Barra di trasporto**: Play/Stop grande, BPM (cursore più i tasti −/+), swing, scelta del groove.
- **Griglia**: 8 tracce × 16 step. Ogni riga ha il nome della traccia (un tocco apre volume e scelta del suono) e i tasti **M** (mute) e **S** (solo).
  - **Tocco breve**: acceso o spento (si accende a "forte").
  - **Tenendo premuto** (mezzo secondo, oppure tasto destro col mouse): un piccolo menu con **Forte / Medio / Piano** e **Raffica 1× 2× 3× 4×**. La dinamica si vede dalla luminosità del pulsante.
  - Lo step che suona si illumina; ogni battito (gruppo di 4 step) ha uno sfondo leggermente diverso, così ti orienti.
- **iPhone in verticale**: due pagine da 8 step con il tasto **1-8 / 9-16**; durante il play la pagina segue il suono, a meno che tu non la blocchi. **In orizzontale e sul computer**: tutti e 16.
- Pulsanti di **almeno 44 px**, etichette per i lettori di schermo, buon contrasto, tutto usabile anche da tastiera.
- **Tema**: scuro, notte sul mare, con accenti caldi (giallo sole, arancio, terracotta) e un tocco di rosso, oro e verde reggae usato con misura.
- Pagina **Crediti**: campioni 808 di Michael Fischer (1994) presi da `smpldsnds/drum-machines`, Tone.js (licenza MIT).

### 1.6 Limiti che ti dico chiaramente
- **Modalità silenziosa su iPhone**: `audioSession = "playback"` è il metodo ufficiale di Safari (iOS 17 e successivi), ma in alcune versioni di iOS ha avuto dei bug. In più **nessun test automatico può simulare l'interruttore silenzioso**: lo devi provare tu sul telefono. Se non funziona, te lo dico e valutiamo insieme, senza trucchi nascosti.
- **Schermo spento o app in secondo piano**: iOS ferma l'audio delle web app. Il beat suona solo con l'app aperta davanti.
- **In Fase 1 niente salvataggio**: se ricarichi la pagina, il beat torna al groove di partenza. Il salvataggio vero (IndexedDB) arriva in Fase 3.

### 1.7 Chiusura della fase
- Revisione del codice con un subagent (`voltagent-qa-sec:code-reviewer`) e controllo accessibilità. Correggo quello che trovano.
- `CLAUDE.md` aggiornato, commit "Fase 1: drum machine a 16 step con groove pronti", deploy automatico.
- **Come lo provi tu** (te lo riscrivo passo passo a fine fase): apri l'app, scegli "One drop", premi Play, accendi e spegni qualche step, tieni premuto per cambiare la forza, prova mute e solo, gira lo swing, poi prova "Trap" e ascolta le raffiche.

---

## Verifica (alla fine di ogni fase)
1. `npm run build`: nessun errore di TypeScript né di build.
2. `npm test` (Vitest): tutti verdi. In Fase 1 copre `core/` (ogni funzione), `whoPlays` (mute, solo, dinamiche, raffiche), i groove (16 step, BPM nel range, suoni esistenti) e il calcolo dei tempi delle raffiche.
3. `npm run e2e` (Playwright, computer + iPhone 15): la pagina si carica, il primo tocco avvia l'audio (contesto audio "running"), un tocco su uno step lo accende, tenere premuto cambia la dinamica, scegliere un groove cambia i BPM, durante il play lo step illuminato avanza, nessun pulsante sotto i 44 px, pagine 1-8 / 9-16 in verticale e 16 step in orizzontale.
4. Controllo visivo con il plugin Playwright (screenshot computer, iPhone verticale e orizzontale) e nessun errore nella console del browser.
5. Commit con un messaggio chiaro, push e controllo del sito online.
6. Prova tua sull'iPhone vero, soprattutto audio e modalità silenziosa.
