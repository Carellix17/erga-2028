# Istruzioni di lavoro per Erga

Questo file raccoglie le regole che ogni assistente deve seguire quando lavora su Erga.
Tutte le skill utilizzabili sono riunite in `.agents/skills/`; il catalogo è `.agents/skills/README.md`.

Prima di prendere decisioni di prodotto, leggere `PRODUCT.md`: è la fonte persistente e confermata su utenti, scopo, posizionamento, vincoli ed evidenze disponibili.

Prima di prendere decisioni visive, leggere `DESIGN.md`: è la fonte confermata su colori, caratteri, spaziature, forme, elevazione e movimento (con i gettoni nel frontmatter, i componenti in `.impeccable/design.json`). In caso di dubbio su un dettaglio visivo, `DESIGN.md` ha la precedenza sulle abitudini dell'assistente; `PRODUCT.md` ha la precedenza su `DESIGN.md`.

## 1. Regole operative del progetto

> **Prove pratiche ancora aperte:** vedi sezione 8 in fondo a questo file (la più importante: hook "Send Email" di Supabase Auth). Ricordale all'utente quando tocchi sicurezza, login o email.

- Il codice sorgente ufficiale è il ramo `main` del repository GitHub.
- Il backend è un progetto Supabase gestito direttamente (migrato da Lovable Cloud il 12/12/2026). **Lovable è escluso come metodo di modifica**, sia per il backend sia per il frontend: dopo la migrazione, le modifiche fatte passando da Lovable sballano gli `user_id` in tutte le tabelle, e serve poi reinserire manualmente gli ID corretti. Non proporre mai all'utente di incollare un prompt nella chat di Lovable né di chiedere lì modifiche al codice o al database. **L'unica azione consentita su Lovable è il pulsante "Publish"**: è così che l'utente pubblica il frontend dal codice di `main`. Dopo un merge in `main`, ricorda all'utente di premere "Publish" in Lovable perché le modifiche all'app diventino visibili.
- Migrazioni database ed Edge Function si applicano e si distribuiscono **direttamente**, con gli strumenti MCP di Supabase quando la sessione li ha disponibili (`mcp__Supabase__apply_migration`, `mcp__Supabase__deploy_edge_function` e simili — verificare con `mcp__Supabase__list_projects`/`list_edge_functions` prima di agire). Le Edge Function restano comunque versionate in `supabase/functions/` nel repository: dopo averle distribuite su Supabase, committare e pushare anche il sorgente aggiornato su GitHub, così i due restano allineati.
- Prima di distribuire una modifica a una Edge Function o applicare una migrazione, trattarla come un'azione che tocca un sistema condiviso in produzione: spiegare cosa sta per succedere e assicurarsi che l'utente sia d'accordo, come per ogni altra azione rischiosa.
- Spiegare sempre in italiano semplice: cosa cambia, perché cambia, cosa vede l'utente e cosa deve fare.
- Non dichiarare una modifica online finché non è stata realmente pubblicata o verificata.
- **Deploy dal terminale Ubuntu del proprietario:** ogni volta che il proprietario deve eseguire un deploy (Edge Function con la Supabase CLI, migrazioni, qualsiasi comando) dal suo terminale Ubuntu, l'assistente deve scrivergli **tutti i comandi, in ordine, da quando apre il terminale**: creazione del token Supabase (senza incollarlo in chat), `cd` nella cartella del repo (o `git clone` se manca), `git fetch` + `git checkout` del ramo giusto, controllo della CLI, inserimento del token con `read -rsp` ed `export` (così non resta nella cronologia), il ciclo di `supabase functions deploy ... --project-ref hckdunneusrjrplkftsb --use-api || break` con l'elenco esatto delle funzioni da distribuire (verificato con `grep` sul repo, non a memoria), un controllo finale con `curl`, `unset SUPABASE_ACCESS_TOKEN` e la **revoca del token**. Ogni comando in un blocco `bash` a sé, senza dare per scontato nessun passaggio.

## 2. Priorità obbligatorie

Quando due indicazioni entrano in conflitto, seguire questo ordine:

1. Sicurezza e protezione dei dati.
2. Accessibilità e funzionamento da tastiera.
3. Chiarezza del contenuto e facilità d'uso.
4. Prestazioni, soprattutto su telefono.
5. Coerenza con l'identità visiva di Erga.
6. Originalità estetica, animazioni, scroll narrativo e 3D.

Un effetto visivo non deve mai rendere l'app più difficile da usare, più lenta o meno accessibile.

## 3. Skill da applicare

### Frontend Design — sempre per lavori visivi

Leggere `.agents/skills/frontend-design/SKILL.md` quando si creano o modificano pagine, componenti o stili, insieme a `DESIGN.md` (sistema visivo confermato: colori, caratteri, spaziature, forme, movimento).

Prima di scrivere codice definire:

- lo scopo della schermata;
- chi la usa;
- il tono visivo;
- i limiti tecnici;
- l'elemento distintivo che la rende riconoscibile.

Per Erga la fonte visiva autorevole è `DESIGN.md`: canvas quasi nero #0a0a0a, card #191919, testo bianco, corpo #dadbdf; Geist per UI, titoli e corpo, Geist Mono maiuscolo color sabbia #D8CFBC per etichette e misure; pillole 9999px sui controlli, 8px su card, campi, sheet e dialog; niente ombre, bordo hairline; un solo pulsante pieno bianco (azione di account), gli altri sono outline. Il tema è solo scuro. L'oliva #565449 è solo il riempimento delle righe attive. I colori di materia restano un codice dati, schiariti per il nero. I riferimenti allo Swiss Cognitive Grid, alla v2.1 «Carta contemporanea» e al vermiglio non prevalgono su `DESIGN.md`. Conservare struttura, funzioni e contenuti reali.

### UI/UX Pro Max — ricerca strutturata prima delle modifiche ampie

La skill completa è in `.agents/skills/ui-ux-pro-max/`. Per nuove pagine, redesign o revisioni ampie, iniziare dal generatore di design system e usare poi le ricerche UX/stack pertinenti. Non sostituire automaticamente i token e il marchio esistenti con i suggerimenti generici del database.

### Scroll Experience — solo quando migliora la storia

Leggere `.agents/skills/scroll-experience/SKILL.md` per parallax, sezioni sticky, reveal o narrazioni guidate dallo scorrimento.

Regole Erga:

- lo scorrimento deve restare naturale;
- non bloccare, rallentare o sostituire lo scroll del browser;
- animare pochi momenti importanti;
- il contenuto deve rimanere disponibile anche senza animazioni;
- rispettare `prefers-reduced-motion`;
- semplificare gli effetti su telefono;
- usare prima CSS e API native; aggiungere librerie solo se portano un vantaggio misurabile.

### 3D Web Experience — solo con un beneficio reale

Leggere `.agents/skills/3d-web-experience/SKILL.md` quando viene richiesto WebGL, Three.js, React Three Fiber, Spline o un elemento tridimensionale.

Prima di introdurre il 3D chiedersi: “Aiuta davvero lo studente a capire o usare il prodotto?”. Se un'immagine, SVG o animazione 2D comunica lo stesso concetto, preferire la soluzione più semplice.

Se il 3D è giustificato:

- caricarlo dopo il contenuto essenziale;
- mostrare uno stato di caricamento;
- fornire un'alternativa statica;
- ridurre qualità e movimento sui dispositivi meno potenti;
- evitare modelli oltre 5 MB, puntando a meno di 100.000 poligoni;
- sospenderlo quando non è visibile;
- testare consumo, fluidità e usabilità su telefono.

### Impeccable — progettazione e revisione UI

La skill principale è in `.agents/skills/impeccable/SKILL.md`. Per una sessione di lavoro visivo:

- eseguire una sola volta lo script di contesto indicato dalla skill;
- usare il comando/playbook Impeccable più vicino alla richiesta (shape, critique, audit, polish, harden, adapt, animate, optimize ecc.);
- rispettare `PRODUCT.md` e `.impeccable/config.json`;
- per Erga il percorso predefinito è **code-first**;
- dopo modifiche UI, eseguire il detector meccanico di Impeccable sui file cambiati quando possibile.

### Emil Kowalski Motion Skills — animazione con uno scopo

Le skill installate da `emilkowalski/skill` sono in `.agents/skills/`. Usare soprattutto:

- `animate` per implementare movimento;
- `review-animations` per revisionare una transizione;
- `find-animation-opportunities` e `improve-animations` per audit e piani;
- `emil-design-eng` per rifinitura e comportamento dei componenti;
- `ask-sonner` quando si lavora sui toast.

Ogni animazione deve comunicare gerarchia, feedback, continuità o cambiamento di stato. Evitare movimento decorativo continuo e rispettare sempre `prefers-reduced-motion`.

### Taste Skill — solo superfici marketing

`design-taste-frontend` è in `.agents/skills/design-taste-frontend/SKILL.md`.
Usarla per landing page, pagine marketing e redesign espressivi. Non applicarne automaticamente le regole a dashboard, calendari, tabelle o flussi operativi dell'app, dove chiarezza e convenzioni del prodotto hanno precedenza.

In caso di conflitto tra una skill esterna e le regole specifiche di Erga, prevalgono nell'ordine: `PRODUCT.md`, questo `AGENTS.md`, accessibilità e codice esistente.

## 4. Requisiti minimi per il frontend

- Testo principale di almeno 16 px sul telefono.
- Contrasto minimo WCAG AA: 4,5:1 per il testo normale.
- Controlli facilmente toccabili, idealmente almeno 44 × 44 px.
- Focus visibile e ordine da tastiera coerente.
- HTML semantico e nomi accessibili per i pulsanti con sola icona.
- Nessuno scorrimento orizzontale involontario.
- Animazioni brevi e basate soprattutto su `transform` e `opacity`.
- Nessuna emoji usata come icona dell'interfaccia: usare Lucide o SVG coerenti.
- Evitare dipendenze nuove se CSS, React o le librerie già presenti bastano.

## 5. Controlli prima della consegna

Per una modifica frontend, quando possibile:

1. eseguire i test pertinenti e poi l'intera suite;
2. eseguire TypeScript e il controllo dei file modificati;
3. verificare la build di produzione;
4. controllare 375, 768, 1024 e 1440 px;
5. verificare assenza di overflow orizzontale e target troppo piccoli;
6. controllare accessibilità automatica e navigazione da tastiera;
7. spiegare in modo semplice modifiche, motivazioni, limiti e azioni richieste all'utente.

## Lesson access errors

- Preserve HTTP status in `EdgeFetchError`; lesson reads and prefetches must not retry client access errors (4xx) or throw them into the page boundary, so the reader can show its error state and "Riprova". There is no plan limit on reading lessons: every user can open every lesson of their own courses.
- Persist only successful lesson-domain queries using `shouldPersistLessonQuery`; pending promises and failed access checks must never be dehydrated into the saved query cache.

## 6. Idee rimandate (discusse, non ancora implementate)

Vedi `CLAUDE.md` → "Backlog: discussed, deliberately deferred" per il dettaglio tecnico. In sintesi: (1) leggere immagini/tabelle/grafici incorporati nei materiali caricati (PPTX/ODT/ODP, oltre a PDF/DOCX che già hanno una pipeline parziale) e (2) accettare file audio come materiale di un percorso, trascriverli con l'AI e generare le lezioni da quella trascrizione. Entrambe richieste dall'utente e volutamente rimandate: non proporle di propria iniziativa, ma non ripartire da zero nell'analisi se l'utente le richiede di nuovo — il ragionamento è già in `CLAUDE.md`.

## 7. Resoconto delle sessioni

Dal più recente. Ogni voce dice cosa è stato fatto, cosa è andato storto e cosa resta da provare. Non cancellare le voci vecchie: aggiungerne una nuova. Dettagli tecnici in `CLAUDE.md` → "Session reports".

### 29/12/2026 — Controllo dei template lato server (PR #181)

**Cosa si è fatto.** Si è cercato in tutte le Edge Function qualsiasi punto in cui un testo diventa HTML o email: motori di template, `eval`, `new Function`, `dangerouslySetInnerHTML`, sostituzioni di `{{ }}` a stringa. L'obiettivo: il contenuto scritto dall'utente non deve mai diventare codice del template né un'espressione, solo dato.

**Risultato.** Nessuna falla sfruttabile. Non c'è nessun motore di template e nessuna funzione di valutazione lato server: le email (conferma registrazione, password dimenticata, link magico, cambio email, benvenuto) usano modelli fissi in React Email, e i valori dell'utente (nome, indirizzi) entrano solo come dati che React rende innocui (`<` e `>` diventano testo). Gli oggetti dell'oggetto email sono stringhe fisse. Lato app, `DemoFlow` neutralizza `& < >` prima di mostrare il testo; `CodeRunnerWidget` esegue il codice scritto dall'utente in un Worker per scelta (è il limite già noto, non toccato).

**Cosa è stato aggiunto (difese in più)**
- Nuovo `_shared/emailSafe.ts`: la scelta del modello usa solo chiavi proprie (un tipo di email chiamato `constructor` o `__proto__` ora risulta "sconosciuto"); ai modelli arrivano solo valori semplici (testo, numeri, sì/no), mai oggetti o elenchi; i link `mailto:` sono codificati; il nome nel benvenuto è pulito da caratteri di controllo e limitato in lunghezza.
- `auth-email-hook` non ripete più nell'errore il tipo ricevuto.
- Test nuovi: `src/test/emailTemplateInjection.test.ts` (24). Frasi come `{{7*7}}`, `${7*7}`, `<%= 7*7 %>`, `<script>` restano testo e non diventano mai 49 né codice; un controllo sul sorgente vieta `eval`, `new Function`, `dangerouslySetInnerHTML` e motori di template nelle funzioni. Il pacchetto delle email non è installato nel repo, quindi nei test è sostituito da un finto equivalente (`src/test/authz/stubs/reactEmail.tsx`) che usa lo stesso meccanismo di escape di React.
- `CLAUDE.md`: nuova sezione "Server-side templates".

**Già in produzione (con l'ok esplicito del proprietario).** `auth-email-hook` v8 e `send-welcome-email` v7, tutte e due con la stessa impostazione JWT di prima. Prove dopo il deploy: senza credenziali `send-welcome-email` risponde 401; `auth-email-hook` con una chiamata non firmata risponde 500 "Server configuration error" (manca ancora `SEND_EMAIL_HOOK_SECRET`, vedi §8 voce 1); l'anteprima senza chiave risponde 401. PR #181 unita in `main`.

**Errori e limiti**
- Con gli strumenti MCP un deploy riscrive **tutti** i file della funzione: si sono ricopiate le versioni online (senza commenti) più i file nuovi o cambiati. Il file `index.ts` di `send-welcome-email` non è cambiato. Possibile errore di trascrizione, ma i controlli dopo il deploy sono andati come previsto.
- Confrontando i test con il codice vecchio, è fallito solo il controllo sul sorgente: i test che rendono le email non avrebbero da soli segnalato un ritorno al vecchio modo di scegliere il modello.
- `bun run typecheck` mostra ancora l'errore di prima in `noClientSecrets.test.ts`; `appShellDesignSystem` (font Geist) fallisce anche senza queste modifiche.
- I percorsi di successo e di errore 400 con una sessione o un segreto veri non sono stati provati online; non è stata inviata nessuna email vera.
- Nessuna modifica al frontend: su Lovable non serve premere Publish.

**Prove pratiche ancora da fare (a carico del proprietario)**
1. Impostare `SEND_EMAIL_HOOK_SECRET` (voce 1 di §8, ancora la più importante): senza, `auth-email-hook` risponde 500 e le email di registrazione/recupero password non partono.
2. Voce 9 di §8: provare il benvenuto con un nome "cattivo" nell'app vera.
3. Voce 10 di §8: se imposti `EMAIL_PREVIEW_KEY`, provare l'anteprima con tipo `constructor` (deve rispondere 400).

### 27/12/2026 — Controllo dei permessi lato server (PR #168, #169, #170)

**Cosa si è fatto.** Si sono controllate tutte le Edge Function, le funzioni SQL e gli accessi riservati, confrontando il codice con il database vero su Supabase (solo letture). Nell'app non esiste un ruolo "admin": le parti riservate sono gli endpoint con chiave segreta, le funzioni SQL solo per il server e l'azione interna di `extract-pdf`.

**Il problema più grave.** Sul database vero mancavano le protezioni scritte nelle migrazioni (dopo il passaggio da Lovable lo schema era stato ricostruito). Un utente normale poteva cancellare il proprio profilo e reinserirlo con `is_beta_tester=true`, diventando Pro e saltando il limite di 10 corsi a settimana, con una semplice chiamata diretta all'API, senza passare dall'interfaccia. Altri problemi: le impostazioni Pro del piano erano bloccate solo nell'interfaccia; l'utente non loggato aveva tutti i permessi sulle tabelle, fermato solo dalle regole di riga; una funzione era richiamabile da chiunque; `config.toml` non dichiarava due funzioni senza JWT; la demo pubblica lasciava passare se il controllo del limite falliva; le chiavi di anteprima email si confrontavano in modo non sicuro.

**Cosa è stato cambiato**
- PR #168: migrazione di sicurezza, confronto sicuro dei segreti, demo che si ferma se il controllo fallisce (risponde 503), `config.toml` corretto, controllo delle password trapelate anche nella registrazione dalla demo e nel cambio password. Test nuovi: 19 sul database (PGlite), 56 sulle funzioni, 7 sulle password.
- PR #169: `web-search` e `wiki-image` scaricano immagini solo da `upload.wikimedia.org` e si fermano a 4 MB. Nessun SSRF era sfruttabile da un utente: sono difese in più.
- PR #170: il filtro anti-logo della galleria scartava sempre tutte le immagini perché guardava l'URL intero; ora guarda il nome del file. I corsi da ricerca web possono avere fino a 3 immagini.

**Già in produzione (ogni volta con l'ok esplicito del proprietario).** La migrazione e queste Edge Function: `preview-transactional-email` v4, `generate-lessons-demo` v5, `wiki-image` v7, `web-search` v7, `auth-email-hook` v4. Dopo ogni deploy si è provato che rispondessero come previsto. Il codice su `main` e quello online coincidono per la parte toccata.

**Errori, limiti e come sono stati superati**
- `bun install` non funzionava nel container (blocco di rete su un mirror) → usato `npm ci` e ripristinato `bun.lock`. Da controllare: `bun.lock` è indietro rispetto a `package.json` (manca `motion`) e la CI usa bun con lockfile bloccato.
- Alcuni test sono falliti per errori nei test stessi (ruolo `service_role` senza `BYPASSRLS`, una definizione doppia, un URL con "wiki" nel test). Corretti i test, mai indebolito il codice. Proprio così si è scoperto il bug del filtro della galleria.
- Una chiave scritta a mano in un comando ha dato un falso 401: da ora si copiano le chiavi con lo strumento, non a mano.
- Il processo si è riavviato a metà di un deploy: si è riletto lo stato online e si è ripreso.
- Con gli strumenti MCP un deploy riscrive **tutti** i file della funzione: si parte dalla versione online, si cambia solo il necessario, si copia il resto tale e quale e poi si prova la funzione. Per `web-search` alcuni file condivisi sono stati copiati da un'altra funzione senza un confronto completo (controllata solo la dimensione).
- Un test della suite (`appShellDesignSystem`, font Geist) e 6 errori di lint su `_shared/wikipedia.ts` falliscono anche senza le modifiche di questa sessione.
- La protezione "Leaked password protection" di Supabase è solo per il piano Pro (il progetto è Free): sostituita dal controllo nel browser su HaveIBeenPwned. Chi chiama direttamente l'API lo salta, e se il servizio non risponde non blocca nessuno.
- Dagli strumenti non si possono leggere le impostazioni di Auth né i segreti delle funzioni: lo stato dell'hook "Send Email" è **sconosciuto**.
- Alcune funzioni rispondono 500 e non 401 a chi usa la sola chiave anonima: è un comportamento di prima, l'accesso resta negato.

**Prove pratiche ancora da fare**
1. Dashboard Supabase → Authentication → Auth Hooks → **Send Email**: è attivo e punta a `auth-email-hook`? Se sì, serve il segreto `SEND_EMAIL_HOOK_SECRET` in Edge Functions → Secrets (il valore è nel pannello dell'hook, inizia con `v1,whsec_`). Oggi manca: una chiamata senza firma risponde 500. Se l'hook è attivo e il segreto manca, tutte le email di registrazione e di password dimenticata falliscono. Prova: premere "Password dimenticata?" con una email vera e chiedere a Claude di leggere i log. Il segreto non va mai scritto in chat né nel repo.
2. `EMAIL_PREVIEW_KEY` non è impostata: l'anteprima nega tutti (corretto), ma nessuno può usarla.
3. Prove nell'app pubblicata: registrazione e accesso; salvataggio del profilo (se compare `permission denied for column` va corretta la lista delle colonne); impostazioni del piano da utente Free (i campi Pro restano ai valori standard) e da Pro (si salvano); registrazione dalla demo e cambio password con `password123` (deve essere rifiutata) e con una password robusta (deve funzionare); corso da ricerca web su un argomento ricco di foto (fino a 3 immagini) e immagine richiesta in chat.
4. Un tentativo reale di scalata a Pro con un utente di prova (cancella e reinserisci il profilo con `is_beta_tester=true`): finora controllati solo il catalogo e il test in memoria.
5. Il ramo 503 della demo non è mai stato provato online (una generazione vera consuma crediti AI).
6. Gli utenti che erano già Pro devono restare Pro e poter salvare i campi Pro del piano.

**Da fare / suggerimenti**
- Il database online è stato ricostruito: sono stati confrontati con le migrazioni solo gli oggetti toccati. Altre protezioni delle migrazioni potrebbero mancare: conviene un confronto sistematico.
- Le scritture dirette sulle tabelle controllano solo `user_id`, non i riferimenti ad altri record; le Edge Function lo compensano, il database no.
- Se compaiono immagini sbagliate nei corsi, restringere il filtro in `_shared/wikimediaThumb.ts` o abbassare `MAX_IMAGES`.
- Regola di lavoro: ogni nuova Edge Function deve chiamare `validateAuth` o essere dichiarata nell'elenco di `src/test/authz/privilegedSurface.test.ts`; ogni nuovo privilegio (Pro, contatori) va protetto dal database, non solo dall'interfaccia.

## 8. Prove pratiche in sospeso

Elenco unico delle verifiche che solo il proprietario può fare (dashboard, app pubblicata, email vere). Aggiornato il 29/12/2026. **Regola per ogni assistente: all'inizio di una sessione che tocca sicurezza, autenticazione o email, ricorda all'utente le voci ancora aperte; quando una voce è fatta, segnala l'esito qui (data e risultato) senza cancellarla.** Non scrivere mai segreti in chat o nel repo.

### Checklist del proprietario (cosa tocca a te, aggiornata il 29/12/2026)

Sintesi operativa della tabella sotto (i numeri rimandano alle sue voci). Sono solo le prove che **non può fare l'assistente**: servono un account, la dashboard o l'app pubblicata. Quando ne fai una, scrivi all'assistente "fatto <voce>" (con l'esito): la segna qui e nella tabella, senza cancellarla.

**Priorità alta**
- [ ] **Voce 1 — Hook "Send Email"** (Dashboard Supabase → Authentication → Auth Hooks): è attivo? Se sì, deve esistere il segreto `SEND_EMAIL_HOOK_SECRET` (Edge Functions → Secrets). Se manca, registrazione e recupero password non mandano email.

**Dopo il Publish del 29/12, nell'app pubblicata, da utente loggato** (apri la console del browser, F12 → Console, e guarda se compaiono errori `Content Security Policy` oltre a quello già noto dello script del badge Lovable — voce 12):
- [ ] Registrazione e accesso (3a).
- [ ] Salvare il profilo e cambiare l'avatar (3b, 11, 12).
- [ ] Aprire una lezione e i grafici delle statistiche (11, 12).
- [ ] Scrivere in chat con l'AI, anche con un'immagine (11).
- [ ] **Dopo il deploy del 30/12 (PR #197, `withCors` rifiuta GET/HEAD e Origin non ammesse su 23 funzioni):** stesso giro da loggato, con la console aperta; se una chiamata fallisce con 403 `Origin not allowed` o 405, copia l'origine mostrata nella scheda Rete e dimmela (voce 11; rimandato dal proprietario).
- [ ] Caricare un file; creare un percorso da ricerca web su un argomento con molte foto (fino a 3 immagini) e **controllare le miniature nel selettore Wikipedia**; eliminare un percorso (3e, 3g, 11).
- [ ] **Demo** da non loggato (finestra anonima): scorrere le slide e controllare che il **grassetto** compaia; password debole `password123` rifiutata, password robusta accettata (3d, 12).
- [ ] Impostazioni del piano da utente Free (campi Pro fermi) e da Pro (si salvano); gli utenti già Pro restano Pro (3c, 6).

**Una tantum / avanzate**
- [x] **Sessioni (31/12) — deploy fatto:** migrazione `is_auth_session_active` applicata al live (solo `service_role` può eseguirla, verificato sul catalogo) e 23 funzioni che importano `_shared/auth.ts` ridistribuite dal proprietario con la CLI; token revocato. Non ho verificato dall'esterno la versione live di ciascuna funzione.
- [ ] **Sessioni (31/12) — prove pratiche del proprietario (da fare in futuro):** (a) da loggato su due dispositivi con lo stesso utente: esci da uno e controlla che sull'altro la prima azione che chiama il server (aprire una lezione) chieda di nuovo il login entro ~15 s; (b) cambia password da un dispositivo e controlla che gli altri escano; (c) accedi con un secondo account nello stesso browser e controlla che le lezioni scaricate del primo non compaiano; (d) smoke test generale da loggato (profilo, lezione, chat, upload, eliminazione corso), perché ora ogni richiesta passa dal controllo di sessione; (e) Publish su Lovable dopo il merge, altrimenti la parte client (chiusura sessione precedente, pulizia cache) non è online. Vedi CLAUDE.md, report 2026-12-31.
- [ ] **Token di sessione (31/12, parte 2):** (a) ~~ridistribuire `upload-pdf`~~ **fatto il 31/12** dal proprietario (esito riferito, non verificato dall'assistente; token revocato); (b) dashboard Supabase → Authentication → Sessions/JWT: controllare scadenza dell'access token (consigliato ≤ 1 h), rotazione del refresh token con rilevamento del riuso (deve essere attiva), e, se il piano lo consente, inattività e durata massima della sessione; (c) da un terminale: `curl -sI https://erga-learning.app | grep -i strict-transport-security` e dire all'assistente cosa risponde (se manca, attivare HSTS dal dominio/host); (d) da loggato: reset password con il link dell'email, controllare che dopo il cambio nell'indirizzo non resti `?code=`; (e) decidere se passare a flusso PKCE (vedi rischi accettati in CLAUDE.md, report 2026-12-31 (2)).
- [x] **Verifica JWT (31/12, parte 3) — deploy fatto** dal proprietario a gradini (`get-lessons` → altre 22 → `mcp`), token revocato, PR #205 unita; esito riferito, non verificato dall'assistente.
- [ ] **Verifica JWT — prove che restano a te:** (a) nei log di qualche funzione (Supabase → Edge Functions → Logs) cerca `JWT rejected:`: se compare per utenti normali, mandami il codice; (b) da loggato rifai una passata (lezione, chat, profilo, upload, eliminazione corso) per essere sicuri che nessuna funzione risponda 401; (c) dal dashboard Supabase (Auth → JWT Keys) controlla che sia attiva solo la chiave ES256 e, quando vuoi, revoca il segreto legacy HS256 per poter togliere il fallback.
- [ ] Voce 4 — scalata a Pro con un utente di prova via PostgREST (devono fallire tutti i tentativi). Puoi chiedere all'assistente di guidarti.
- [ ] Voce 9 — registrare un account con nome `{{7*7}} <b>x</b>` e controllare l'email di benvenuto (richiede la voce 1 risolta).
- [ ] Voce 7 — controllare che il workflow `frontend.yml` su GitHub sia verde (`bun.lock` indietro rispetto a `package.json`).

**Opzionali / bassa priorità**
- [ ] Voci 2 e 10 — impostare `EMAIL_PREVIEW_KEY` solo se ti serve l'anteprima delle email.

**Non tocca a te** (l'assistente può farle su richiesta): voce 8 (confronto catalogo database online e migrazioni, in sola lettura) e voce 5 (ramo 503 della demo, consuma crediti AI: va deciso).

**Già fatte o decise**: Publish dopo le PR #193 e #195 (30/12); deploy delle 23 funzioni `withCors` e token CLI revocato (30/12, PR #197); voce 13 token CLI revocato (29/12); voce 3f percorso creato e rinominato (27/12); badge "Made with Lovable" mantenuto sul piano free (29/12); Publish eseguito dopo le PR #183-#188.

| # | Prova | Stato |
|---|---|---|
| 1 | **Hook "Send Email"** — Dashboard Supabase → Authentication → Auth Hooks: è attivo e punta a `auth-email-hook`? Se sì, in Edge Functions → Secrets deve esistere `SEND_EMAIL_HOOK_SECRET` (valore nel pannello dell'hook, inizia con `v1,whsec_`). Oggi il segreto manca (una chiamata senza firma risponde 500): se l'hook è attivo, **registrazione, recupero password e link magico falliscono**. Se è spento, Supabase usa il suo servizio predefinito (limiti molto bassi). Prova: premere "Password dimenticata?" con una email vera, poi chiedere a Claude di leggere i log `auth_logs` e `function_edge_logs` di `auth-email-hook`. Stato del 27/12: nei log delle ultime 24 ore nessun invio e nessuna chiamata al hook; 14 utenti, ultima registrazione il 29/10; non si può dedurre nulla, non lo vede neppure l'MCP. | **APERTA** (priorità alta) |
| 2 | `EMAIL_PREVIEW_KEY` non impostata: l'anteprima delle email nega tutti (corretto), ma nessuno può usarla. Impostarla solo se serve l'anteprima. | aperta, bassa priorità |
| 3a | Registrazione e accesso nell'app pubblicata. | aperta |
| 3b | Salvataggio del profilo (se compare `permission denied for column`, correggere la lista delle colonne in `20261227090000`). | aperta |
| 3c | Impostazioni del piano da utente **Free** (i campi Pro restano ai valori standard) e da **Pro** (si salvano). | aperta |
| 3d | Registrazione dalla demo e cambio password con `password123` (deve essere rifiutata) e con una password robusta (deve funzionare). | aperta |
| 3e | Corso da ricerca web su un argomento ricco di foto (fino a 3 immagini) e immagine richiesta in chat. | aperta |
| 3f | Dopo le migrazioni `20261227120000`/`130000`/`140000`: creare un percorso e rinominarlo. | **FATTA il 27/12/2026**: nessun errore. La copertina non esiste più (hook rimosso, PR #173). |
| 3g | Dopo le stesse migrazioni: caricare un file e creare un percorso da ricerca web (scrivono le Edge Function con la service role, non dovrebbero risentirne) ed **eliminare un percorso** (il DELETE resta al client). | aperta |
| 4 | Tentativo reale di scalata a Pro con un utente di prova via PostgREST (cancella e reinserisci il profilo con `is_beta_tester=true`; poi `UPDATE subscriptions`, `INSERT` in `study_contexts` con `is_demo=true`): devono fallire tutti. Finora controllati solo il catalogo e i test in memoria. | aperta |
| 5 | Il ramo 503 della demo (controllo del limite che fallisce) non è mai stato provato online; una generazione vera consuma crediti AI. | aperta |
| 6 | Gli utenti già Pro (`is_beta_tester=true` o abbonamento attivo) restano Pro e possono salvare i campi Pro del piano. | aperta |
| 7 | CI: `bun install --frozen-lockfile` fallisce perché `bun.lock` è indietro rispetto a `package.json` (manca `motion`). Controllare che il workflow `frontend.yml` sia verde. | aperta |
| 8 | Confronto sistematico tra il catalogo del database online e `supabase/migrations/` (altre protezioni, es. `20260524*`, `20260703*`, potrebbero mancare). Si può chiedere a Claude di farlo in sola lettura. **Fatto il 02/01/2027 (sola lettura):** nessuna protezione dichiarata dai file locali risulta assente online (unico oggetto mancante: indice `ai_usage_fn_created_idx`); ma il registro online ha 16 voci contro 69 file, 9 migrazioni online non hanno SQL nel repo e la catena non si ricostruisce su un DB vuoto. Dettagli e proposta di fonte unica di verità in `docs/audit-backend-2027-01-02/stato-backend.md`; la proposta (baseline dal DB vivo) è **da decidere** col collega. | documento prodotto, decisione aperta |
| 9 | **Benvenuto con nome "cattivo"** (dopo PR #181) — registrare un account di prova con nome `{{7*7}} <b>x</b>` (e la stessa registrazione con un nome normale) e controllare l'email di benvenuto: il nome deve comparire come testo letterale, mai come 49 né in grassetto. Richiede che l'invio email funzioni (vedi voce 1 per le email di Auth; il benvenuto passa da `send-welcome-email` con Resend). Non provato online: il deploy è stato verificato solo senza credenziali (401). | aperta |
| 10 | **Anteprima email** — solo se imposti `EMAIL_PREVIEW_KEY` (voce 2): chiamare `auth-email-hook/preview` con tipo `constructor` deve rispondere 400 "Unknown email type", e con `signup` deve restituire l'HTML. | aperta, bassa priorità |
| 11 | **Smoke test dopo il deploy del `nosniff`** (23 funzioni, 29/12/2026): nell'app pubblicata salvare il profilo, aprire una lezione, scrivere in chat, caricare un file. Aggiungere la **demo** (scorrere le slide: il grassetto ora è reso da React) e il **selettore Wikipedia** (le miniature) dopo la PR #188. Se qualcosa si rompe, guardare i log della funzione. | aperta |
| 12 | **CSP dopo il Publish** (PR #183/#184/#185): Publish eseguito il 29/12/2026 (e di nuovo dopo la PR #188, stesso esito sulle pagine pubbliche). Verificato da Claude con Chromium sulle pagine pubbliche (`/`, `/login`, `/registrati`, 404, `/app`→login): la `<meta>` CSP è nell'HTML pubblicato, nessuna richiesta bloccata o fallita (font, immagini, Supabase), nessun payload eseguito. **Unica violazione**: `script-src-elem` blocca lo script inline del badge "Made with Lovable" che l'hosting inietta (riga ~292 dell'HTML pubblicato, hash `sha256-rMtRCeJ4Yk5jpztC+/jaFtDclFbMT/8S0iypUz9686Q=`): è solo il codice del pulsante "chiudi badge", non dell'app. **Decisione del proprietario (29/12/2026): badge mantenuto** (piano free di Lovable; nasconderlo richiede un piano a pagamento), errore di console innocuo. Aggiungere l'hash alla CSP è sconsigliato: cambia a ogni modifica di Lovable. Restano da provare **da utente loggato** le schermate interne (profilo, lezione, chat, grafici, avatar). L'host non applica `public/_headers` (nessuna CSP né `frame-ancestors` negli header; manda HSTS, referrer-policy e nosniff suoi): vale solo la `<meta>`. | parziale: pagine pubbliche ok, schermate con login aperte |
| 13 | **Revocare il token Supabase** creato per la CLI (Dashboard → Account → Access Tokens). | **FATTA il 29/12/2026**: token revocato dal proprietario. |

Dopo ogni merge che cambia il frontend ricorda di premere "Publish" su Lovable.

