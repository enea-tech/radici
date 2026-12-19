# Prompt per Claude Code: app per creare beat

> **Come usarlo:** crea una cartella vuota (es. `beat-lab`), mettici dentro questo file, apri Claude Code in quella cartella e scrivi:
> **"Leggi prompt-app-beat.md e segui le istruzioni."**

---

## 1. Chi sono
- Sono un elettricista e sono un **principiante assoluto**: non so programmare e non conosco la teoria musicale, vado a orecchio.
- Parlami sempre in **italiano semplice**. Quando usi un termine tecnico (di codice o di musica) spiegalo in una riga. Se ti aiuta, usa paragoni con l'elettricità (segnali, circuiti, cavi), che conosco bene.
- Userò l'app soprattutto su **iPhone**, ma anche dal computer.
- Non ho fretta: preferisco un lavoro fatto bene, una fase alla volta.
- **Zero costi ricorrenti**: niente servizi a pagamento, niente chiavi API, niente abbonamenti.

## 2. Cosa voglio costruire
Una web app installabile (PWA) per creare beat nel **mio stile**: un mix di reggae e dancehall (anche salentino), reggaeton e rap/trap italiano, con sapori mediterranei, latini e arabi. Lo stile è descritto nella sezione 3.

L'app deve anche **insegnarmi la musica mentre la uso**: voglio capire a cosa servono batteria, basso, piano, chitarra, fiati, accordi e scale.

Nome provvisorio: **Beat Lab** (si può cambiare).

## 3. Il mio sound
Tu non puoi ascoltare i brani, quindi ti descrivo io cosa hanno in comune.

**Brani che adoro (solo come riferimento di stile):**
- **Reggae e dancehall italiano / salentino**: Sud Sound System "Le radici ca tieni"; Brusco "Sotto i raggi del sole" e "L'erba della giovinezza"; Babaman "Lei"; "La sensi che mi piace".
- **Rap e trap italiano**: Fabri Fibra "E la pula bussò"; Vegas Jones "Malibu"; Ghali "Wily Wily" e "Turbococco"; Sayf "No Boutique".
- **Reggaeton**: J Balvin & Willy William "Mi Gente".

**Cosa hanno in comune:**
- Groove che fa ballare, spesso **in levare** (accordi sul contrattempo, come nel reggae), bassi profondi e melodici, atmosfera solare e mediterranea.
- Radici diverse che si mescolano: Giamaica, Sud Italia (dialetto, pizzica e taranta), America Latina, Nord Africa e mondo arabo.
- Velocità indicative: reggae 65-85 BPM, dancehall 90-100, reggaeton 90-105, rap boom bap 85-95, trap 130-150 (con sensazione "dimezzata").

**Ritmi di batteria da avere:** one drop e steppers (reggae), riddim dancehall, dembow (reggaeton), boom bap (rap classico), trap con hi-hat a raffica (rolls).

**Strumenti e suoni:**
- Basso reggae rotondo e profondo; basso 808 con glide per la trap.
- Accordi in levare: chitarra "skank" e organo "bubble"; piano elettrico stile Rhodes.
- Fiati (tromba, sax, trombone) per stacchi e melodie.
- Percussioni: shaker, conga/bongo, darbuka, tamburello (richiamo alla pizzica).
- Effetti dub: delay con eco che si ripete, riverbero a molla, sirena dub, filtro da girare a mano.
- Scale: minore, maggiore e una scala dal sapore arabo (frigia dominante / hijaz).

**Temi e messaggi che amo** (usali per ispirare grafica, nomi dei preset e la modalità Impara): radici e orgoglio del Sud, antirazzismo e identità tra più culture, sole, mare ed estate, amore, libertà e cultura reggae, vita di strada e ironia sull'ipocrisia.

**Regola:** prendi solo lo **stile** di questi generi. Non copiare melodie, testi o campioni dei brani.

## 4. Come devi lavorare
1. **Prima di scrivere codice** entra in plan mode: leggi tutto, fammi al massimo 5 domande su ciò che non è chiaro, poi proponimi il piano a fasi e **aspetta il mio OK**.
2. Crea un file **CLAUDE.md** con regole, scelte tecniche e stato del progetto. Aggiornalo alla fine di ogni fase, così anche in una nuova sessione sai da dove ripartire.
3. Lavora **una fase alla volta**. Alla fine di ogni fase:
   - build senza errori e test automatici passati;
   - controlla l'app in un browser vero con Playwright, anche con lo schermo di un iPhone;
   - fai un commit git con un messaggio chiaro;
   - spiegami in poche righe cosa hai fatto e **come provarlo io**, passo passo.
4. Per Tone.js, React e Vite usa **Context7** (documentazione aggiornata): non andare a memoria. Nella cartella c'è anche la skill **tonejs**: la sua parte "Sound Design Principles" è pensata per i suoni di interfaccia (notifiche, click), quindi non applicarla ai beat, dove i bassi profondi servono eccome.
5. Quando serve, usa i **subagent** per revisione del codice, debug e test.
6. Non aggiungere librerie senza motivo: per ognuna dimmi in una riga perché serve.
7. Se qualcosa non si può fare bene su iPhone, **dimmelo chiaramente** invece di aggirarlo di nascosto.
8. Non cancellare file e non cambiare decisioni già prese senza chiedermelo.

## 5. Tecnologie (cambiale solo con un buon motivo, spiegandomelo)
- **Vite + React + TypeScript**
- **Tone.js** per tutto l'audio. Il tempo si gestisce con `Tone.Transport` e lo scheduling di Tone, **mai** con `setInterval` o `setTimeout`.
- Stato dell'app: una libreria leggera (es. Zustand).
- Salvataggio: **IndexedDB** in locale, nessun account e nessun server.
- **PWA** con service worker: si installa sulla Home dell'iPhone e funziona offline dopo il primo avvio.
- Hosting: **GitHub Pages** (repo pubblico) con deploy automatico tramite GitHub Actions. Guidami tu nei passaggi da fare su GitHub.
- Test: **Vitest** per la logica, **Playwright** per i controlli nel browser.
- **Architettura pronta per Claude**: tieni i dati del beat separati dalla grafica. Il progetto è un oggetto JSON con uno schema versionato e documentato, e ogni modifica passa da funzioni semplici e testate (es. `setStep`, `setBpm`, `addNote`). Servirà per collegare l'app a Claude (Fasi 6 e 7).

## 6. Suoni: solo roba legale
- **Batteria**: campioni TR-808 di pubblico dominio da `github.com/smpldsnds/drum-machines`, oppure suoni sintetizzati con Tone.js.
- **Strumenti campionati** (piano, chitarra elettrica, organo, tromba, sax, trombone): `github.com/nbrosowsky/tonejs-instruments` (licenza CC-BY 3.0, quindi serve una pagina **Crediti** nell'app).
- **Percussioni** (conga, darbuka, tamburello, shaker): sintetizzate con Tone.js oppure da campioni con licenza CC0 (es. Freesound filtrando per CC0), sempre con la fonte nei Crediti.
- **Synth generati con Tone.js**: basso reggae, 808 con glide, piano elettrico stile Rhodes (FM), lead, sirena dub.
- **Mai** campioni presi da canzoni esistenti. Posso però importare suoni miei.
- Carica i campioni solo quando servono, per non rallentare l'avvio su iPhone.

## 7. Funzioni, divise in fasi

### Fase 0: preparazione
- Progetto vuoto funzionante, struttura delle cartelle, CLAUDE.md.
- Primo deploy su GitHub Pages di una pagina "Hello beat" con un pulsante che suona una nota.

### Fase 1: drum machine (il cuore)
- Play/Stop, **BPM** (60-160, default 90), **swing** (0-100%).
- Step sequencer a **16 step** con queste tracce: kick, snare, rimshot, clap, hi-hat chiuso, hi-hat aperto, shaker, percussione (conga / bongo / darbuka a scelta).
- Tocco = attiva/disattiva lo step; tenendo premuto scelgo la dinamica (forte / medio / piano).
- Volume, mute e solo per ogni traccia.
- **Groove pronti** per gli stili della sezione 3 (almeno: one drop, dancehall, dembow, trap), con il BPM giusto per ognuno.
- Lo step che sta suonando si illumina.
- Comoda col dito su iPhone (pulsanti di almeno 44 px) e col mouse sul computer.
- L'audio parte al primo tocco (regola dei browser) e, se possibile, suona anche con l'iPhone in modalità silenziosa.

### Fase 2: basso, accordi e melodia
- Tracce melodiche: **Basso** (reggae oppure 808 con glide), **Accordi** (piano elettrico, organo, chitarra), **Lead** (synth o fiati).
- **Piano roll** semplice (note per tempo), lunghezza 1-4 battute.
- **Blocco scala**: scelgo tonalità e scala (minore, maggiore, araba) e la griglia mostra solo le note che "stanno bene", così non sbaglio.
- **Accordi in levare automatici**: scelgo gli accordi e l'app li suona da sola sul contrattempo (chitarra skank) o con il ritmo "bubble" dell'organo.
- Pulsanti di **accordi pronti** e alcune **progressioni preset** per ogni stile.
- Tastiera virtuale suonabile; sul computer, supporto per una tastiera MIDI (Web MIDI) se disponibile.

### Fase 3: mix, effetti, salvataggio, export
- **Mixer**: volume, pan, mute/solo, mandata a riverbero e delay, EQ a 3 bande per traccia.
- **Effetti dub**: delay con eco regolabile dal vivo, riverbero a molla, sirena dub, filtro passa-basso / passa-alto da girare a mano.
- **Master** con compressore e limiter, per un suono pieno senza distorcere; VU meter.
- **Salva / apri progetti** (IndexedDB) ed esporta/importa il progetto come file di backup.
- **Esporta il beat in WAV** con render offline (non registrando in tempo reale) e condivisione da iPhone (Web Share API).

### Fase 4: canzone e sampler
- Pattern **A/B/C/D** e **arrangiamento**: metto i pattern in fila per fare intro, strofa, ritornello.
- **Sampler**: importo un mio file audio, lo taglio in pezzi (chop) e li suono su 8-16 pad.
- **Annulla / Ripeti**.

### Fase 5: modalità Impara
- Una scheda per ogni strumento: cos'è, che ruolo ha nel beat, come si usa nei miei generi.
- **Schede sui generi** che ascolto: reggae, dancehall e raggamuffin salentino, reggaeton, rap e trap italiano, influenze arabe e latine. Da dove vengono, come si riconoscono, che batteria e che strumenti usano.
- Mini lezioni interattive da 2 minuti: BPM, swing, battute, cosa vuol dire "in levare", scale, come nasce un accordo.
- **Generatore di idee**: crea a caso un groove o una progressione che però suoni bene, nello stile che scelgo (basato su regole musicali, niente IA a pagamento).

### Fase 6: collegamento con Claude (revisione e lavoro a quattro mani)
Claude non può ascoltare file audio, ma può leggere il progetto nota per nota. Quindi:
- **Formato progetto leggibile**: il beat si salva come JSON chiaro (nomi semplici, note scritte come "C4", step come griglie) con il numero di versione dello schema. Documentalo in `docs/formato-progetto.md`, così posso darlo a Claude.
- **Pulsante "Manda a Claude"**: esporta il file .json e copia negli appunti un riassunto in testo (BPM, scala, accordi, griglie tipo `kick: x . . . x . . .`), pronto da incollare in chat. Deve funzionare anche da iPhone (copia negli appunti e Web Share API).
- **Campo "Note per Claude"** nel progetto: scrivo cosa voglio (es. "ritornello più carico") e la nota viaggia dentro il file.
- **Pulsante "Importa da Claude"**: incollo il testo o il JSON che mi dà Claude, oppure apro il file. L'app controlla che sia valido, mi mostra cosa cambia rispetto alla mia versione e lo salva come **nuova versione**, senza toccare l'originale.
- **Storico versioni** del beat, per tornare indietro quando voglio.

### Fase 7 (facoltativa: parti solo quando te lo chiedo): connettore MCP
- Un server MCP remoto con strumenti come `leggi_beat`, `modifica_pattern`, `cambia_bpm`, `aggiungi_note`, così Claude lavora sui miei beat direttamente dalla chat, anche da iPhone.
- Richiede che i progetti siano salvati online e protetti da login. Prima di scrivere codice proponimi l'opzione gratuita più semplice e sicura, con pro e contro.

## 8. Design
- Ispirato al Sud e al Mediterraneo: sole, mare, colori caldi, un tocco di cultura reggae. Tema scuro di default, pulito e leggibile. Usa il plugin **frontend-design**.
- Mobile-first: comoda su iPhone in verticale e in orizzontale; sul computer sfrutta lo spazio in più.

## 9. Qualità (vale sempre)
- Niente click, scatti o ritardi nell'audio (usa il lookahead di Tone.js).
- Libera la memoria (`dispose`) dei nodi audio che non usi più.
- Test per sequencer, scale, accordi e salvataggio.
- Accessibilità di base: buon contrasto, etichette sui pulsanti.
- Commenti nel codice in italiano, brevi, solo dove servono.

## 10. Per ora NON fare
- Account, cloud, pagamenti, funzioni social (il salvataggio online arriva solo con la Fase 7, se te la chiedo).
- Funzioni AI che richiedono chiavi API o abbonamenti.

## 11. Da dove partire
Leggi tutto, fammi le tue domande, poi mostrami il piano dettagliato di **Fase 0 e Fase 1**. Non scrivere codice finché non ti dico "ok".
