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
src/core/    logica pura del beat (schema JSON versionato, funzioni testate)
src/audio/   motore Tone.js (engine.ts: avvio audio e iPhone; iosSession.ts)
src/state/   store Zustand
src/ui/      componenti e stile (tokens.css = colori e misure)
src/data/    groove pronti, suoni, crediti
public/      icon.svg, campioni in public/samples/
docs/        prompt originale, piano e documentazione
```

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

## Limiti e note utili
- **iPhone e modalità silenziosa**: `navigator.audioSession.type = 'playback'` (Safari, iOS 17+), in `src/audio/iosSession.ts`. Nessun test automatico può simularlo: lo prova l'utente sul telefono.
- **iOS ferma l'audio** delle web app in secondo piano o a schermo spento.
- **WebKit di Playwright su Windows non ha l'audio web** (`AudioContext` assente). Per questo esiste il profilo `iphone-chrome`, e i test audio vengono saltati su `iphone-safari`.
- **Su Windows**, fermare un `vite preview` avviato in background lascia acceso il processo `node`: controlla la porta 4173 e chiudilo.
- `npm audit`: 4 avvisi "moderati" su `glob` e `minimatch` dentro `workbox-build`. Girano solo in build sul PC e non finiscono nell'app. L'unica correzione proposta è declassare il plugin PWA, quindi per ora restano.
- Chrome avvisa "AudioContext was not allowed to start" al caricamento: è normale, perché l'audio parte al primo tocco.
- In questa installazione un hook ("Fact-Forcing Gate") chiede, prima di creare o modificare un file, chi lo usa e l'istruzione dell'utente: va soddisfatto, non aggirato.

## Stato delle fasi
- [x] **Fase 0**: progetto base, pagina "Hello beat" con il tamburello, PWA, test, pubblicata su https://enea-tech.github.io/radici/ *(da provare dall'utente su iPhone, anche in modalità silenziosa)*
- [ ] **Fase 1**: drum machine a 16 step (piano approvato in `docs/piano-fasi-0-1.md`)
- [ ] Fase 2: basso, accordi e melodia
- [ ] Fase 3: mix, effetti, salvataggio, export WAV
- [ ] Fase 4: canzone e sampler
- [ ] Fase 5: modalità Impara
- [ ] Fase 6: collegamento con Claude
- [ ] Fase 7 (solo se richiesta): connettore MCP
