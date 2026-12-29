# Erga — Audit Fase 1 e piano Fase 2

**Data operativa:** 29 dicembre 2026, UTC<br>
**Repository:** `Carellix17/erga-2028`<br>
**Commit analizzato:** `9a208585b3c7d03fa125a2c5e9fcaba0a4fed4e5`<br>
**Branch di lavoro:** `arena/fbae819c-erga-2028`<br>
**Natura del documento:** audit statico del codice, controlli in sola lettura su GitHub e Supabase e lettura delle pagine pubbliche. Non è una certificazione della versione online, una prova di sicurezza online o una consulenza legale.

> **Esito sintetico:** Fase 1 non autorizza una beta pubblica con dati reali. Il repository contiene basi utili, ma restano aperti i controlli sull’identità del backend, sulla CI, sulla privacy e sui minori, sulla cancellazione, sui backup, sulla qualità dell’intelligenza artificiale e sulla verifica della versione online. La data di riferimento è il **29 dicembre 2026**; le note del 19 e del 27 dicembre non sono usate come date operative.

## 1. Perimetro, metodi e limiti delle prove

### 1.1 Attività svolte

- Lettura mirata dell’interfaccia, Edge Functions, migrazioni SQL, workflow CI, documentazione di prodotto e pagine legali.
- Controlli in sola lettura su GitHub: esecuzioni, job, annotazioni, commit e pull request.
- Controlli in sola lettura su Supabase tramite il connettore disponibile.
- Lettura delle pagine pubbliche `https://erga-learning.app`, `/privacy`, `/termini`, `/login`, `/registrati` e `/app`.
- Scansione statica di 68 migrazioni Supabase e 7 migrazioni Drizzle. La scansione testuale ha trovato 31 tabelle distinte con `CREATE TABLE`, 35 istruzioni `ENABLE ROW LEVEL SECURITY` e 143 istruzioni `CREATE POLICY`. `rate_limits` e `demo_rate_limits` non hanno una regola individuata da questa scansione. **I conteggi descrivono i file del repository, non il database online.**
- Confronto dei file di dipendenze e dei principali percorsi AI, privacy, storage e pagamenti.

### 1.2 Attività non svolte

- Nessuna distribuizione, migrazione, scrittura sul database, accesso a dati utente reali o contatto con fornitori e terzi.
- Nessun test autenticato sulla versione online e nessun test con account reale.
- Nessun test locale eseguito: `bun` e `node_modules` sono assenti. Non sono state installate dipendenze durante questo audit di sola lettura. Quindi **zero test sono stati eseguiti in questa sessione** e lo storico “~1007 test” non è verificato.
- I log dettagliati dei job GitHub non sono stati leggibili attraverso le interfacce provate; la ricostruzione dei guasti usa job, annotazioni e modifiche dei commit, non un log completo.
- Le risposte Supabase `INACTIVE`, 403, 400 e 544 non dimostrano pausa, eliminazione o indisponibilità definitiva di un progetto.

### 1.3 Significato degli stati

| Stato | Significato |
|---|---|
| **CONFERMATO STATICO** | Fatto osservabile nel codice o nei file del commit; non implica che sia distribuito. |
| **OSSERVATO REMOTO** | Fatto letto da GitHub o dal connettore Supabase in questa sessione. |
| **PARZIALE** | Esiste una base, ma manca una parte della prova o del controllo. |
| **DA VERIFICARE** | Serve accesso alla dashboard, una prova online o un documento del proprietario. |
| **BLOCCO** | Impedisce una consegna affidabile o richiede una decisione prima della beta. |
| **NON VERIFICATO** | Non sono disponibili prove sufficienti nel perimetro. |

## 2. Audit A–H

### A — Prodotto e inventario delle funzioni

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| CONFERMATO STATICO | In `src/App.tsx` e nei componenti sono presenti Home, Piano, Studio, Core, Pratica, Chat e Focus; esempi verificati nei file dei componenti. | La presenza nel repository non prova che le funzioni siano pubblicate o utilizzabili. | Eseguire prove di funzionamento con account di prova prima di dichiarare le funzioni “online”. |
| PARZIALE | Caricamento di PDF, documenti e foto e flusso `upload-pdf` → `extract-pdf`/`vision.ts` sono presenti; limiti ed errori sono gestiti nel codice. | OCR, formati, dimensioni e distribuzione delle funzioni non sono verificati online. | Provare PDF, DOCX, PPTX, ODT, TXT/MD e foto, inclusi file illeggibili e nuovi tentativi. |
| CONFERMATO STATICO | `web-search` usa le API di Wikipedia e un ripiego AI basato sulla conoscenza interna; non è una ricerca web generale. | La dichiarazione pubblica “ricerca web” può suggerire fonti più ampie di quelle effettivamente consultate. | Precisare “ricerca Wikipedia + generazione AI con ripiego” nelle pagine e nell’inserimento iniziale. |
| CONFERMATO STATICO | `PianoView` usa `buildPlan` locale in `src/lib/planner/schedule.ts`; `generate-plan` esiste, non legge `cognitive_profiles` e non risulta chiamato dal client. | Il posizionamento “piano personalizzato dal profilo cognitivo” non corrisponde necessariamente al flusso attuale; esiste codice potenzialmente inutilizzato. | Valerio deve scegliere il flusso di riferimento e documentare dove il profilo cognitivo entra nel piano. |
| BLOCCO | La scansione statica trova `text-to-speech` in `InterrogazioneView`, ma la cartella non esiste in `supabase/functions`; anche `customer-portal` e `get-paddle-price` sono chiamati senza una cartella equivalente. | L’interrogazione vocale potrebbe non funzionare; l’acquisto dormiente non è pronto all’uso. | Ripristinare le funzioni, rimuoverle o disattivare esplicitamente le interfacce; non lasciare chiamate a funzioni inesistenti. |
| PARZIALE | Demo e generazione hanno validazione JSON, nuovi tentativi e controllo del contenuto minimo nel codice. | Non esiste una prova online della qualità delle lezioni o della demo dopo le ultime distribuzioni. | Verificare demo, generazione e recupero dagli errori con account di prova. |

### B — Frontend, accessibilità e esperienza d’uso

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| PARZIALE | `AGENTS.md` e `DESIGN.md` definiscono contrasto AA, aree touch, focus da tastiera e preferenza di movimento ridotto. | Le regole non equivalgono a un audit attuale; in questa sessione non sono presenti prove fisiche complete. | Eseguire controlli automatici e manuali a 375, 768, 1024 e 1440 px, con zoom e tastiera. |
| BLOCCO | `src/main.tsx` importa `@fontsource/geist/latin-400.css` e `geist-mono/latin-400.css`; `src/test/appShellDesignSystem.test.ts:135-136` attende ancora `@fontsource/geist/400.css` e `geist-mono/400.css`. | Un test di design system resta incoerente e può mantenere il CI rosso anche dopo la correzione dei file di lock. | Allineare test e importazioni senza indebolire il controllo; rieseguire l’intera suite. |
| PARZIALE | È presente una CSP `<meta>` e la registrazione PWA è protetta negli anteprima; `AGENTS.md` documenta che l’host non applica `public/_headers`. | Le schermate interne con accesso e gli header HTTP non sono verificati in questa sessione. | Verificare CSP, console, font, immagini, Supabase e badge Lovable da un utente autenticato. |
| DA VERIFICARE | Il codice contiene breakpoint e componenti responsive, ma non una validazione fisica completa su telefono e tablet. | Scorrimento laterale involontario, aree troppo piccole o problemi di zoom possono emergere solo nell’uso reale. | Prova su dispositivo fisico o emulazione documentata, con movimento normale e ridotto. |
| DA VERIFICARE | Restano dipendenze `@lovable.dev/*`, plugin Vite e rotte/anteprima Lovable; `AGENTS.md` esclude Lovable come metodo di modifica e consente solo Publish. | “Lovable non si usa più” non descrive completamente l’architettura; documenti vecchi possono indurre azioni sbagliate. | Fare un inventario e una decisione esplicita su dipendenze, documentazione e pubblicazione. |

### C — Backend, dati e sicurezza

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| PARZIALE | Le migrazioni contengono RLS, regole e permessi; la scansione statica non è un inventario online. | Il database online può differire dalle migrazioni; il connettore attuale non permette di verificarlo. | Confrontare catalogo online, regole, permessi, RPC, storage e funzioni con il repository, in sola lettura. |
| PARZIALE | `20261227090000`, `20261227120000`, `20261227130000`, `20261227140000` e `20261228090000` documentano irrigidimenti e revoca dei permessi. | L’efficacia online e la presenza di permessi residui non sono provate. | Verificare la tabella dei permessi e fare tentativi reali con due utenti di prova. |
| PARZIALE | `src/test/authz/` contiene test di proprietà, iniezione, SSRF e superfici privilegiate; i test non sono stati eseguiti qui. | Test in memoria non sostituiscono RLS, PostgREST o storage online. | Eseguire la suite e poi prove tra utenti su un ambiente autorizzato, con account usa-e-getta. |
| CONFERMATO STATICO | `_shared/rateLimit.ts` e alcune chiamate consentono l’operazione quando il controllo fallisce; nuovi tentativi e fornitori alternativi possono moltiplicare le richieste. | Abuso, latenza e costi possono aumentare quando il controllo fallisce. | Definire dove è accettabile procedere in assenza di controllo, dove serve bloccare e un limite globale. |
| DA VERIFICARE | In `delete-context`, `removeFile` verifica che `filePath` sia dentro `file_path` del contesto, ma non chiama `isOwnStoragePath` sul file; il test esistente copre un percorso non elencato, non un contesto con `file_path` non valido. | Se un permesso online o una riga storica consente un `file_path` arbitrario, un utente potrebbe indirizzare la rimozione verso storage altrui. Non è una vulnerabilità online provata. | Aggiungere la verifica del prefisso UUID sul server, validare tutti i percorsi e testare un contesto creato con il percorso dell’altra vittima. |
| PARZIALE | `secret-scan` è risultato `success` nell’esecuzione GitHub corrente; il controllo del pacchetto non è stato eseguito localmente perché manca la build. | Una scansione della cronologia non copre automaticamente ogni artefatto futuro. | Rieseguire Gitleaks e `check-bundle-secrets.mjs` dopo una build verde. |

### D — Flusso AI e qualità didattica

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| CONFERMATO STATICO | `_shared/ai.ts` descrive la catena Gemini → OpenAI → Groq → gateway Lovable; Mistral è opzionale solo con `ERGA_AI_PROVIDER=mistral` e chiave; OpenRouter usa DeepSeek in alcuni flussi; vision non include Mistral. | La privacy pubblica presenta Mistral come fornitore principale; configurazione online e distribuzione non sono provate. | Creare una matrice funzione/fornitore/modello/regione e verificare i segreti senza stamparli. |
| CONFERMATO STATICO | `chat/index.ts` legge `nickname`/`first_name`, istituto e livelli e li inserisce nelle istruzioni; `generate-lessons` inserisce istituto, livelli e punteggi cognitivi; `cognitive.ts` include anche il nome nell’intestazione. | La frase pubblica “non inviamo il tuo nome … né altri dati che ti identificano” è troppo assoluta per i fornitori non coperti dal filtro di anonimizzazione Mistral. | Minimizzare le istruzioni, documentare i dati inviati a ogni fornitore e correggere la privacy dopo verifica. |
| PARZIALE | `generate-lessons` usa `fetchCognitiveProfile` e `buildCognitivePromptAddon`; validazione JSON e soglia minima di 120 caratteri sono presenti. | Punteggi autodichiarati non validati possono produrre istruzioni rigide o contenuti poco adatti; non è misurata la comprensione. | Definire una griglia di valutazione didattica, un campione e revisione umana dei contenuti. |
| PARZIALE | Esistono nuovi tentativi, fornitori alternativi e validazione robusta; `generate-plan` non usa il profilo cognitivo. | Più chiamate possono aumentare costo e latenza; la qualità didattica non è dedotta dalla validazione. | Misurare nuovi tentativi per funzione, costo per lezione e tasso di errore; aggiungere idempotenza dove necessario. |
| NON VERIFICATO | Non è stata trovata una valutazione indipendente delle lezioni, delle risposte del tutor o della sicurezza dei contenuti per minori. | Errori fattuali, plagio, contenuti inadatti o personalizzazione dannosa possono passare inosservati. | Creare criteri di accettazione, campione anonimo e soglia di blocco prima della beta. |

### E — Costi, piani e sostenibilità

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| CONFERMATO STATICO | `src/lib/paymentsAvailability.ts` imposta `PAYMENTS_ENABLED=false`; la UI nasconde acquisto Pro, mentre `Terms.tsx` descrive Pro 4,99 €/mese con Paddle. | Offerte e termini possono essere letti come un servizio a pagamento attivo non ancora pronto. | Allineare termini, pagina iniziale e UI allo stato reale oppure completare e testare i pagamenti. |
| NON VERIFICATO | Non sono disponibili costi AI reali, token per fornitore, nuovi tentativi, storage, email o ricavi nel perimetro. | Non è possibile dimostrare che 4,99 € o la beta siano sostenibili. | Costruire un report mensile per fornitore/funzione con costi effettivi e scenario di uso intensivo. |
| CONFERMATO STATICO | `generate-lessons` passa `userId` a OpenRouter; `openrouter.ts` lo registra in `ai_usage.user_id`; `aiUsage.ts` scrive UUID quando presente. La migrazione dei contatori anonimi dice invece che il componente di registrazione deve scrivere `NULL`. | Contraddizione diretta con la privacy che dichiara contatori senza ID; possibile collegamento con account. | Separare la telemetria operativa dai contatori anonimi, rimuovere UUID dai contatori e testare le righe generate. |
| CONFERMATO STATICO | La migrazione `20261119150000` aggiunge `feature`, `segmento`, `piano_nome`, `estimated_cost_eur`; nella scansione statica l’unico componente che scrive è `aiUsage.ts`, che non scrive questi campi. | Le dichiarazioni su costo/piano e gli aggregati anonimi potrebbero essere incompleti o vuoti; la presenza online dei dati non è provata. | Implementare la scrittura e i test oppure correggere la documentazione; verificare gli aggregati online. |
| CONFERMATO STATICO | Non è stato trovato un budget mensile AI o un interruttore globale nella scansione statica. | Un picco di nuovi tentativi o fornitori alternativi può superare il budget senza intervento. | Definire budget, avvisi, limite per utente e disattivazione controllabile dei fornitori. |
| DA VERIFICARE | Le migrazioni dei contatori programmano pulizia solo se `pg_cron` è presente e richiedono verifiche operative. | La conservazione di 90 giorni e i totali settimanali non sono dimostrati online. | Verificare `cron.job`, esecuzioni, conservazione e aggregati; documentare il ripiego manuale. |

### F — Privacy, aspetti legali e minori

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| DA VERIFICARE | `Privacy.tsx` dichiara Mistral principale, server UE, nessun dato identificante, addestramento disattivato e DPA; il codice non prova contratto, regione o configurazioni online. | Dichiarazioni legali/privacy non verificate; servizio UE non garantisce da solo tutto il trattamento, storage o piano di controllo. | Acquisire DPA e modulo Order Form, regioni, subfornitori, trasferimenti, esclusione dall’addestramento e ZDR se richiesta; far revisionare le dichiarazioni. |
| BLOCCO | `SettingsAccount` invita a scrivere per cancellare; non è stata trovata una funzione completa di cancellazione account. `delete-context` con `action=delete` elimina righe ma non i file storage; solo `removeFile` chiama storage.remove. | La promessa “tutti i dati entro 30 giorni” non è supportata da un flusso completo nel repository; possibili file residui. | Implementare o documentare con evidenza un processo completo: autenticazione, righe, chat, storage, nuovi tentativi, audit e backup. |
| BLOCCO | `Terms.tsx` prevede consenso genitore se necessario; la scansione non trova raccolta del consenso parentale in registrazione e inserimento iniziale. `user_age_checks` esiste con campi `parent_ack`, ma non è usato dal codice applicativo trovato. | Il flusso dichiarato non è implementato/verificabile; dati età/consenso possono essere incoerenti. | Definire età obiettivo e base giuridica con revisione professionale; implementare il consenso oppure restringere l’accesso. |
| CONFERMATO STATICO | `Privacy.tsx` elenca “Lovable Cloud”; `AGENTS.md` dice che il backend è Supabase diretto dopo la migrazione; `PRODUCT.md` contiene ancora una frase su Lovable Cloud. | Documenti e operatività possono contraddirsi e produrre istruzioni obsolete. | Unificare la fonte di verità e aggiornare privacy, termini e documenti di prodotto. |
| NON VERIFICATO | Non è stato confermato un fornitore di misurazione nel codice statico; la privacy parla di cookie tecnici. | Dichiarazioni su cookie/misurazione possono differire dal traffico online. | Audit delle richieste di rete, memoria locale e cookie sul sito pubblicato. |
| DA VERIFICARE | I diritti e la cancellazione passano da email; non è provata una procedura con scadenza, verifica identità e registrazione delle richieste. | Le richieste possono non essere evase in modo verificabile. | Preparare una procedura con verifica identità, scadenza, log non sensibile e prova di una richiesta di prova. |

### G — CI/CD, distribuzione e operatività

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| BLOCCO | Esecuzione Frontend `52560612984` del 29/12/2026: `validate` fallito a `Install locked dependencies`; TypeScript, Vitest e build saltati; `secret-scan` con esito `success`. | Non esiste un riferimento verde di build/test sul commit corrente. | Correggere i file di lock e i test, poi rieseguire il workflow completo. |
| BLOCCO | Ultima esecuzione su main verde trovata: `50776943277` del 21/12; prima successiva esecuzione su main con esito `failure`: `51115734324` del 22/12, con install e TypeScript riusciti e Vitest fallito per font; commit `9805eaea` ha cambiato gli import. | Il rosso non ha un’unica causa: c’è anche un test font non allineato ancora nel HEAD. | Allineare `appShellDesignSystem.test.ts` e verificare tutti i test, non solo il primo errore. |
| BLOCCO | Commit `adce0721` del 23/12 ha aggiunto `motion` a `package.json` e `package-lock.json`; nel HEAD `package.json` richiede `^15.0.3`, mentre la radice di `bun.lock` non contiene `motion`. | `bun install --frozen-lockfile` è il blocco più coerente con l’esecuzione corrente; il messaggio esatto non è disponibile. | Rigenerare i file di lock con Bun 1.3.14, scegliere un gestore canonico e verificare anche `bun.lockb` e gli URL del registro. |
| BLOCCO | Supabase mostra due progetti `INACTIVE`; un terzo ref locale è negato con 403; query dei metadati fallite. | Non è possibile stabilire quale progetto sia produzione né verificare schema, RLS, storage o distribuzione. | Il proprietario deve identificare il ref e fornire accesso in sola lettura autorizzato; non dedurre lo stato dai soli errori. |
| DA VERIFICARE | Il repository contiene metadati `supabase/.temp/linked-project.json` e `cli-latest` tracciati, con mappatura non corrispondente al connettore. | Possibile confusione tra progetti/organizzazioni e igiene dei file generati. | Chiarire la mappatura e rimuovere/ignorare i metadati locali dopo approvazione, senza cancellare dati online. |
| NON VERIFICATO | Non è stato trovato un flusso completo di backup e ripristino; `pg_cron` compare solo per pulizia. | Perdita dati o incapacità di ripristinare in caso di incidente. | Verificare PITR e backup, fare un ripristino di prova e documentare RTO/RPO. |
| OSSERVATO REMOTO | PR #152 `design/materia` è aperta, non bozza, `CONFLICTING`, 90 file, +2626/−1214; PR #190 è già unita al repository. | Il rilascio e la revisione possono essere bloccate da un ramo obsoleto. | Valutazione: riallineamento, chiusura o archiviazione con decisione del proprietario. |
| NON VERIFICATO | La distribuzione online e l’allineamento sorgente/online non sono verificati in questa sessione. | Modifiche locali non equivalgono a funzioni pubblicate. | Seguire la procedura di distribuzione approvata e verificare ogni funzione dopo la distribuzione. |

### H — Metriche, gestione e rilascio

| Stato | Prova | Rischio | Azione richiesta |
|---|---|---|---|
| NON VERIFICATO | Circa 100k righe e “~1007 test” compaiono solo come dichiarazioni storiche nel contesto; nessuna prova nuova è stata recuperata. | Metriche non verificate possono essere usate per decisioni o comunicazioni errate. | Fornire query/test datati o eliminare i numeri dalle dichiarazioni pubbliche. |
| NON VERIFICATO | Società/titolare, partita IVA, accordi scolastici e ruoli del trattamento non sono documentati nel perimetro. | Base commerciale e legale non è verificabile. | Il proprietario deve fornire documenti ufficiali; non inventarli. |
| CONFERMATO STATICO | `PRODUCT.md`, `AGENTS.md`, `CLAUDE.md` e documenti legali non sono sempre coerenti su backend, prezzi e stato delle funzioni. | Decisioni operate su informazioni contraddittorie. | Nominare una fonte di verità e data/responsabile di revisione per ogni documento. |
| OSSERVATO REMOTO | PR #152 aperta/conflittuale; zero segnalazioni aperte al controllo precedente; PR #190 è già unita al repository il 29/12. | Lavoro in corso e stato del repository non formano un elenco unico delle attività. | Consolidare segnalazioni, PR e checklist in un unico registro con stato e responsabile. |
| NON VERIFICATO | Non sono definiti in questa sessione indicatori di beta: attivazione, completamento, accuratezza, errori, supporto, costo e conservazione. | Non esiste un criterio misurabile di avvio. | Definire indicatori, soglia, campione e revisione settimanale prima della prova pilota. |
| CONFERMATO STATICO | Documenti storici come `docs/lovable-rimozione-verifica-eta.md` contengono istruzioni Lovable e una migrazione di eliminazione dell’età; `AGENTS.md` ora vieta Lovable come metodo di modifica. | Un operatore può eseguire un’azione obsoleta e distruttiva. | Archiviare o marcare i documenti come superati e vietare esecuzione senza nuova approvazione. |

## 3. Top 10 blocchi per la beta

| # | Blocco | Perché conta | Evidenza di chiusura richiesta |
|---|---|---|---|
| 1 | Identità e accesso al backend online | Senza il progetto di produzione non si possono verificare schema, RLS, storage, funzioni o distribuzione. | Indicazione del proprietario e accesso di sola lettura, con matrice online/repository. |
| 2 | CI Frontend rossa | File di lock non coerenti e test font non coerenti impediscono un riferimento affidabile. | Installazione con file di lock bloccati, typecheck, Vitest, build e controllo dei segreti completato. |
| 3 | Privacy AI e contatori | Istruzioni con profilo, UUID in `ai_usage` e dichiarazioni Mistral/UE/anonimo non coerenti. | Matrice fornitore/dati/regioni, componente anonimo testato e documenti corretti. |
| 4 | Cancellazione account e file | Il flusso completo non è nel repository e `delete` non rimuove storage. | Prova completa su account di prova senza residui o evidenza del processo manuale approvato. |
| 5 | Minori e consenso parentale | I termini prevedono il consenso parentale, ma la registrazione e l’inserimento iniziale non lo implementano; la tabella delle informazioni sull’età non risulta usata. | Regola approvata, flusso testato o restrizione del pubblico. |
| 6 | Storage/RLS e percorso tra utenti | RLS online non verificato e `removeFile` manca una difesa lato server sul prefisso del file. | Confronto del catalogo, test tra utenti e `isOwnStoragePath` con test di regressione. |
| 7 | Backup, conservazione e attività pianificate | Nessun ripristino dimostrato; pulizia AI e limitazione delle richieste non verificate online. | Prove di backup e ripristino, attività pianificate attive e verifica della conservazione. |
| 8 | Funzioni e qualità AI | Funzioni mancanti, pianificatore disconnesso e qualità didattica non misurata. | Inventario delle funzioni chiuso e protocollo sulla qualità con risultati. |
| 9 | Pagamenti, ente e termini | Pagamenti disattivati ma Pro/Paddle nei documenti; ente/IVA non verificati. | Documenti coerenti e evidenza legale/commerciale. |
| 10 | Gestione del rilascio | PR conflictuale, documenti Lovable obsoleti e metriche storiche non provate. | Elenco unico delle attività, documenti aggiornati e criterio di rilascio firmato dai responsabili. |

## 4. Domande per i responsabili — massimo 10

Le domande sono rivolte solo ad **Alessandro** o **Valerio**. Non richiedono segreti, password, token o dati utente reali.

1. **Alessandro:** quale progetto Supabase è usato online e i due progetti `INACTIVE` vanno riattivati, archiviati o ignorati? Puoi fornire evidenza della dashboard in sola lettura senza segreti?
2. **Alessandro:** chi controlla la distribuzione attuale e il Lovable “Publish” è ancora necessario o l’hosting è già completamente diretto?
3. **Alessandro:** quali sono il titolare/società, la partita IVA, gli eventuali accordi scolastici e i ruoli di titolare/responsabile del trattamento?
4. **Alessandro:** quali fornitori, modelli e regioni AI sono abilitati online e quali DPA, elaborazione UE, esclusione dall’addestramento e ZDR sono documentati?
5. **Alessandro:** qual è il processo approvato e quale prova tecnica dimostra la cancellazione di account, file, chat, profilo e backup entro 30 giorni?
6. **Alessandro:** quali età obiettivo e quale flusso di consenso parentale sono previsti per la beta e chi revisionerà la base giuridica italiana?
7. **Valerio:** il piano deve usare `buildPlan` locale o `generate-plan`, e il profilo cognitivo deve influire su lezioni, esercizi e piano?
8. **Valerio:** text-to-speech va ripristinato, disattivato o rimosso, e “ricerca web” va descritta come Wikipedia + ripiego AI?
9. **Valerio:** qual è lo stato dell’offerta Pro 4,99 €/Paddle con pagamenti disattivati e quale budget mensile AI con interruttore di emergenza è accettabile?
10. **Valerio:** quale gruppo pilota beta e quali criteri misurabili di accuratezza, completamento, errori, supporto e costo definiscono la decisione di avvio?

## 5. Pre-mortem — se la beta fallisce a febbraio 2027

| Scenario | Segnale precoce | Contromisura prima della prova pilota | Responsabile proposto |
|---|---|---|---|
| Registrazione/recupero password non arrivano | Nessuna chiamata alla funzione email o email di prova non ricevuta; funzione attiva senza segreto. | Prova della funzione “Send Email” con indirizzo di prova, ripristino e procedura email. | Alessandro |
| Dati di un utente esposti ad un altro | Tentativi tra utenti su PostgREST/storage o percorso costruito. | Test con due utenti, prefisso storage lato server, RLS/permessi online. | Assistente + Alessandro |
| Lezioni AI errate o profilo esposto | Tasso di errore alto nel campione, nome/istituto nelle richieste al fornitore. | Griglia didattica, minimizzazione delle istruzioni, revisione umana e soglia di blocco. | Valerio |
| Costi AI fuori controllo | Nuovi tentativi/fornitori alternativi multipli, avvisi sul budget, costo per lezione in crescita. | Budget mensile, limite per utente, interruttore dei fornitori e report settimanale. | Valerio + Alessandro |
| Backend indisponibile o dati non restaurabili | Progetti INACTIVE, distribuzioni fallite, backup assenti. | Identificare la produzione, prova di backup e ripristino, RTO/RPO e procedura di ripristino. | Alessandro |
| Avvio bloccato da CI o da una PR obsoleta | `bun install --frozen-lockfile` fallito, test font rosso, PR #152 in conflitto. | File di lock canonico, suite verde e valutazione del ramo prima della fusione. | Assistente |
| Minori senza consenso adatto | Account di minori senza evidencia di consenso o con dati sull’età incoerenti. | Restrizione del pubblico o flusso parentale approvato e testato. | Alessandro + Valerio |
| Dichiarazioni pubbliche non corrispondenti al prodotto | Privacy e termini diversi da fornitori, pagamenti o hosting online. | Registro delle dichiarazioni, revisione legale e pubblicazione solo dopo verifica. | Alessandro |

## 6. Piano Fase 2 a 8 settimane

**Ipotesi:** calendario proposto a partire dal 29 dicembre 2026; ore e responsabili sono stime da validare, non un impegno già approvato. Le settimane sono: S1 29 dic–4 gen, S2 5–11 gen, S3 12–18 gen, S4 19–25 gen, S5 26 gen–1 feb, S6 2–8 feb, S7 9–15 feb, S8 16–22 feb 2027.

| ID | Settimana | Responsabile proposto | Ore | Dipendenze | Criterio di completamento | Rischi |
|---|---|---|---|---|---|---|
| F2-01 | S1 | Assistente | 8 | — | File di lock coerenti; test font coerenti; CI verde per installazione, typecheck, Vitest, build e controllo dei segreti. | Registro del servizio `pkg.dev`, Bun assente localmente, possibili altri test falliti. |
| F2-02 | S1 | Alessandro | 4 | — | Progetto Supabase online e responsabile della distribuzione documentati senza segreti. | INACTIVE/403/errori; nessuna ipotesi di pausa o eliminazione. |
| F2-03 | S1 | Assistente + Alessandro | 16 | F2-02 | Matrice tra online e repository per tabelle, RLS, permessi, RPC, storage, funzioni e backup. | Limiti del connettore; servono accesso in sola lettura autorizzato dal proprietario. |
| F2-04 | S2 | Valerio + Alessandro | 8 | F2-02 | Matrice fornitore/modello/regione e flusso dei dati, più registro delle dichiarazioni pubbliche. | Ambiente online e codice distribuito sconosciuti. |
| F2-05 | S2 | Assistente | 8 | F2-04 | Contatori anonimi senza UUID; conservazione verificata; report dei costi prodotto. | Righe storiche e migrazione degli aggregati possono essere necessarie. |
| F2-06 | S2 | Assistente | 16 | F2-03, F2-04 | Flusso di cancellazione completo testato per autenticazione, righe, chat, storage, tentativi e audit. | Operazione irreversibile e conservazione dei backup. |
| F2-07 | S2 | Assistente | 4 | F2-03 | Un contesto creato non può rimuovere il file di un altro utente; storage invariato. | Righe storiche e permessi online possono esporre il caso limite. |
| F2-08 | S2 | Alessandro + Valerio | 12 | F2-04 | Regola su età/consenso, documenti legali e test di registrazione approvati oppure restrizione esplicita. | Serve revisione legale italiana qualificata. |
| F2-09 | S3 | Valerio + Assistente | 12 | F2-04 | Funzioni mancanti risolte o disattivate; decisione su piano/profilo documentata e provata. | Regressioni delle funzioni e rimozione di codice dormiente. |
| F2-10 | S3 | Valerio | 12 | F2-09 | Griglia didattica definita, campione di valutazione revisionato, revisione umana completata e soglie di errore definite. | Campione piccolo e nessuna evidenza con utenti reali. |
| F2-11 | S3 | Alessandro + Assistente | 8 | F2-02, F2-03 | Prove di backup e ripristino e attività di conservazione attive documentate. | PITR, piano di backup o attività pianificate possono non essere disponibili. |
| F2-12 | S4 | Alessandro (proprietario) + Assistente | 8 | F2-06, F2-09 | Prove authenticate sull’app pubblicata completate, con email, CSP e test su dispositivi mobili. | Email reali e chiamate AI hanno costi; serve accesso del proprietario. |
| F2-13 | S5 | Alessandro + Valerio | 8 | F2-12 | Gruppo pilota chiuso e procedure di supporto e ripristino approvate. | Minori, errori AI e carico di supporto. |
| F2-14 | S6 | Assistente + Alessandro | 8 | F2-03, F2-06, F2-07 | Tentativi tra utenti/RPC/storage con account usa-e-getta negati con evidenza. | Servono account di prova approvati e uso controllato dell’AI. |
| F2-15 | S7 | Valerio + Alessandro | 6 | F2-05, F2-10 | Pannello indicatori disponibile, budget mensile AI definito, avvisi e interruttore testati. | Uso effettivo e riferimento dei costi sconosciuti. |
| F2-16 | S8 | Alessandro + Valerio | 10 | F2-08, F2-11, F2-13, F2-14, F2-15 | Criterio di rilascio firmato, prova pilota limitata completata, revisione successiva e decisione esplicita di avvio documentata. | Qualsiasi punto critico aperto blocca l’espansione. |

**Totale stimato:** 148 ore, distribuite come S1 28h, S2 48h, S3 32h, S4 8h, S5 8h, S6 8h, S7 6h, S8 10h.

## 7. Checklist beta — criterio di consegna

La checklist operativa dettagliata è in [`checklist-beta.md`](./checklist-beta.md). La beta non deve essere dichiarata pronta finché i criteri seguenti non hanno prove datate:

- [ ] Backend di produzione identificato e catalogo online verificato.
- [ ] CI verde e suite completa effettivamente eseguita.
- [ ] RLS, permessi, RPC, storage e test tra utenti verificati online.
- [ ] Funzione email di autenticazione e prove di funzionamento autenticate superate.
- [ ] Privacy, fornitori AI, regioni, DPA/ZDR e regola sui minori: approvazione documentata.
- [ ] Cancellazione completa e backup/ripristino: prove completate.
- [ ] Qualità AI, budget dei costi e interruttore: prove completate.
- [ ] Funzioni mancanti risolte e dichiarazioni pubbliche corrette.
- [ ] Accessibilità, dispositivi mobili e procedure di supporto/ripristino: prove completate.
- [ ] Decisione finale di avvio firmata da Alessandro e Valerio.

## 8. Fonti e limiti della valutazione

### Fonti pubbliche Erga lette

- `https://erga-learning.app/` — dichiarazioni su beta gratuita, Pro in arrivo, materiali e piano personalizzato; non provano le funzioni online.
- `https://erga-learning.app/privacy` — dichiarazioni su Mistral, UE, addestramento, contatori AI, conservazione e cancellazione; non verificate sul sito pubblicato.
- `https://erga-learning.app/termini` — beta, materiali, Pro 4,99 €/Paddle e legge italiana; non costituisce validazione legale.
- `https://erga-learning.app/login`, `/registrati`, `/app` — pagine e reindirizzamenti pubblici; nessun test autenticato.

### Fonti tecniche e legali ufficiali consultate

- [Mistral — termini commerciali](https://legal.mistral.ai/terms/commercial-terms-of-service/)
- [Mistral — DPA](https://legal.mistral.ai/terms/data-processing-addendum/)
- [Mistral — informativa privacy](https://legal.mistral.ai/terms/privacy-policy/)
- [Mistral — inferenza regionale](https://docs.mistral.ai/inference/regional-inference)
- [Mistral — Zero Data Retention](https://docs.mistral.ai/admin/monitor-comply/zero-data-retention)
- [Mistral — prezzi](https://docs.mistral.ai/inference/pricing.md)
- [Garante Privacy — minori](https://www.garanteprivacy.it/temi/minori)

Le fonti Mistral indicano che regione UE, esclusione dall’addestramento e ZDR sono concetti distinti e che ZDR ha requisiti e approvazione specifici. I listini dei prezzi non sono una misura dei costi Erga. La soglia dei 14 anni citata dal Garante va letta nel contesto dei servizi della società dell’informazione e delle condizioni previste; questo audit non emette una conclusione legale definitiva.

## 9. Allegati

- [`audit-fase1.csv`](./audit-fase1.csv) — registro importabile dei riscontri.
- [`piano-fase2-8-settimane.csv`](./piano-fase2-8-settimane.csv) — piano importabile con ID, responsabile, ore, dipendenze, criterio di completamento e rischi.
- [`sintesi-genitori.md`](./sintesi-genitori.md) — comunicazione semplice per genitori.
- [`checklist-beta.md`](./checklist-beta.md) — checklist operativa e prove manuali ancora aperte.
- [`github-issue.md`](./github-issue.md) — testo pronto per una issue GitHub, senza segreti o dati utente.

---

**Stato della consegna:** documenti di audit nuovi; nessun file applicativo, migrazione, distribuzione o configurazione online modificata. Non sono stati eseguiti push o aperture di segnalazioni/PR in questa fase.
