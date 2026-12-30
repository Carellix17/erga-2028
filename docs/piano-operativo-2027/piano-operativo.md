# Erga — Piano operativo beta 2027

**Data del documento:** 30 dicembre 2026<br>
**Versione:** 1.0 — proposta completa da approvare<br>
**Lavoro:** **1° gennaio 2027 – 28 febbraio 2027**<br>
**Beta obiettivo:** **1° marzo 2027**, solo dopo go/no-go firmato<br>
**Pilota:** **2–5 classi**, studenti di **14–19 anni**<br>
**Obiettivo tecnico:** app native per **Google Play** e **App Store**, non solo web app o PWA<br>
**Repository analizzato:** commit `60005196768699cbb91350c48034fc2db6518f5e`<br>
**Branch della sessione:** `arena/999f7e8f-erga-2028`

> **Sostituzione del piano storico.** Questo documento sostituisce operativamente il vecchio piano in `docs/fase1-2026-12-29/`. I vecchi file restano come archivio; non sono una base operativa approvata.
>
> **Autorizzazioni.** Questo piano non autorizza deploy, migrazioni, test autenticati, uso di dati reali, account a pagamento o pubblicazione remota. Le ispezioni Supabase fatte fino a oggi sono **sola lettura**. Ogni azione futura richiede un’autorizzazione separata e esplicita del proprietario.

## 1. Obiettivo e regole non negoziabili

1. Tutte le attività partono dal **1° gennaio 2027** e vanno chiuse, bloccate con evidenza o segnalate entro il **28 febbraio 2027**. La scadenza non si sposta.
2. La beta del **1° marzo 2027** è un obiettivo, non una promessa. Se un controllo critico è aperto, il risultato è **no-go**.
3. Il pilota comprende **2–5 classi** e studenti di **14–19 anni**. Il numero esatto degli studenti non viene inventato: va scritto nell’elenco delle classi entro il **15 febbraio 2027**.
4. Reclutamento e preparativi finiscono prima della beta:
   - scuole contattate entro **1° febbraio 2027**;
   - classi e studenti elencati entro **15 febbraio 2027**;
   - consensi e percorso privacy completati entro **25 febbraio 2027**.
5. Vanno riscritte **tutte le funzioni indicate**, non solo quelle essenziali: generazione delle lezioni, generazione del piano, Esagono Cognitivo, onboarding, personalità, design, fluidità e mascotte da valutare.
6. L’inventario comprende il frontend, i moduli condivisi, le funzioni locali e online e le due app native. Una funzione mancante non può restare una chiamata rotta: va riscritta oppure eliminata/disattivata con decisione documentata e approvata.
7. In caso di tempo insufficiente la priorità è: **sicurezza e privacy → accessibilità → funzioni centrali → design e marketing**. La priorità non consente di cancellare silenciosamente una funzione richiesta.
8. Alessandro e Valerio approvano e firmano insieme **pilota, indicatori, budget e go/no-go**. L’assistente prepara materiali ed evidenze, ma non approva il rilascio.
9. Il riferimento richiesto per il frontend è **`Materia`**. Al controllo corrente non è stato trovato un branch `Materia` nell’elenco letto; la PR GitHub #152 è aperta su `design/materia` e risulta `CONFLICTING`. Non si cambia branch automaticamente: Valerio verifica la corrispondenza, il branch esistente e la base di integrazione in G04/P02, senza presumere che la PR coincida con `Materia`.

## 2. Glossario semplice

| Termine | Significato |
|---|---|
| **Frontend** | La parte che lo studente vede e usa: schermate, pulsanti, design e interazioni. |
| **Backend / Supabase** | Il servizio che conserva i dati, gestisce gli accessi ed esegue le operazioni sul server. |
| **Edge Function** | Un piccolo programma sul server Supabase, per esempio per generare una lezione. |
| **RLS** | *Row Level Security*: regole del database che decidono quali righe un utente può leggere o modificare. RLS attiva non dimostra che le regole siano corrette. |
| **Policy** | La regola scritta dentro RLS. Va controllata e provata con due utenti. |
| **CI** | *Continuous Integration*: controlli automatici su installazione, tipi, test e build. |
| **App native** | App installabile su Android e iPhone/iPad, con pacchetti e controlli propri dei due store. |
| **PWA** | Web app installabile dal browser. Non viene contata come app native senza una decisione esplicita. |
| **DPA / ZDR** | Contratto per il trattamento dei dati e condizione speciale di “zero retention” del fornitore AI. Regione UE, DPA e ZDR sono controlli distinti. |
| **RTO / RPO** | Tempo massimo per ripristinare il servizio e quantità massima di dati che si può perdere. |
| **Go/no-go** | Decisione finale di avviare o non avviare, basata su prove concrete. |
| **AI** | Intelligenza artificiale. In questo piano genera bozze che una persona deve revisionare. |
| **Pianificatore** | Programma che organizza il calendario di studio rispettando vincoli e preferenze. |
| **Storage / bucket** | Archiviazione dei file; il bucket è il contenitore dei file. |
| **Gate** | Controllo che può bloccare l’avvio della beta finché non è superato. |
| **Release** | Versione del software pronta per la distribuzione. |
| **CSP** | Regole di sicurezza del browser che limitano le risorse che una pagina può caricare. |
| **SSRF** | Tentativo di far leggere al server indirizzi o servizi non autorizzati. |
| **MCP** | Interfaccia che consente a strumenti esterni di leggere dati autorizzati. |

## 3. Ruoli, responsabilità e capacità

### 3.1 Responsabili

| Ruolo | Responsabilità |
|---|---|
| **Alessandro** — prodotto, didattica, AI e decisioni (“io” confermato) | Prodotto e piano, profilo cognitivo, AI, qualità didattica, design e mobile con Valerio, reclutamento, consenso con revisione legale, legale/fiscale e approvazioni. |
| **Valerio** — backend, Supabase, accessi e distribuzione | Coordina CI/test, catalogo online, cancellazione, storage, copie di sicurezza, prove autenticate e sicurezza. Lavora con Alessandro su design e mobile. Non esegue deploy o migrazioni senza autorizzazione separata. |
| **Nicola Marotti** — social e marketing | Gestisce gli account social Erga e produce marketing, con obiettivo di **1–5 video al giorno**, anche con AI. Ogni video richiede approvazione umana; nessun dato o immagine di minori senza consenso. |
| **Assistente** — supporto tecnico e operativo | Supporto a codice, documenti, coordinamento, test ed evidenze. Lavora **solo sulle attività assegnate**: le ore sono stimate per attività, non una disponibilità giornaliera già comunicata. |
| **Professionista legale/fiscale** | Revisione esterna per minori, consenso, titolare, IVA, Pro/Paddle e documenti. Non è una risorsa di sviluppo aggiunta; costo e ingaggio vanno approvati. |

**Regola “io”:** la risposta ricevuta conferma che “io + Valerio” e “io” per legale/fiscale si riferiscono ad **Alessandro**. Le ore non vengono duplicate. Il confronto AI e la consulenza legale/fiscale restano attività distinte in S05 e S06.

### 3.2 Ore dichiarate e margine

Il periodo contiene **59 giorni**: **41 giorni feriali** e **18 giorni di weekend**.

| Persona | Calcolo della capacità | Capacità dichiarata | Ore pianificate | Margine residuo |
|---|---|---:|---:|---:|
| Alessandro | 41 × 0,5 h + 18 × 1,5 h | **47,5 h** | **44 h** | **3,5 h** |
| Valerio | 41 × 2 h + 18 × 3 h | **136 h** | **122 h** | **14 h** |
| Nicola | 41 × 1 h + 18 × 2,5 h | **86 h** | **67 h** | **19 h** |
| Assistente | Solo ore assegnate alle attività | **Da confermare** | **231 h** | **Non calcolabile** |

Il totale umano pianificato è **233 ore su 269,5 ore dichiarate**, con **36,5 ore** di margine complessivo. Il totale, compreso l’assistente, è **464 ore**. Questi sono **stimi da validare**, non ore già lavorate né una garanzia di fattibilità. Il margine non è distribuito uniformemente: in G05 va registrato il carico settimanale e giornaliero. Se una settimana non entra nella capacità, si riorganizza il lavoro senza eliminare il perimetro o si fa no-go; non si sposta il 28 febbraio.

**Controllo automatico della bozza:** 46 attività, date nel periodo, dipendenze precedenti all’avvio e ore di ciascuna attività entro la finestra della persona. Questo controllo non sostituisce il calendario giornaliero, la disponibilità dell’assistente o i test online.

## 4. Priorità del perimetro

| Priorità | Contenuto | Motivo |
|---|---|---|
| **P0 — blocco beta** | Accessi, RLS/policy, storage, cancellazione, copie di sicurezza, consenso/minori, CI, sicurezza, funzioni cognitive, pianificatore e lezioni, app native essenziali, budget e go/no-go | Senza queste prove non si entra con studenti reali. |
| **P1 — prodotto completo** | Frontend `Materia`, design, onboarding, personalità, mascotte da valutare, fluidità, esercizi, tutor, caricamento file, notifiche, email e app native complete | Fanno parte del perimetro richiesto; non eliminarle senza decisione. |
| **P2 — reclutamento e crescita** | Scuole, marketing di Nicola, video, indicatori di crescita e comunicazioni | Vanno preparati prima della beta, senza superare sicurezza e qualità. |

## 5. Traguardi e date critiche

| Traguardo | Data | Consegna richiesta |
|---|---|---|
| Avvio | **02/01/2027** | Ruoli, capacità, perimetro e registro decisioni. |
| Inventario e punto di riferimento | **08/01/2027** | Supabase/repository, CI, branch/PR, architettura native e decisione account/pagatore. |
| Audit e decisioni | **15/01/2027** | RLS/storage/auth, matrice AI, design e prime regole privacy. |
| Prima riscrittura | **22/01/2027** | Legale/fiscale, piano test sicurezza e attività centrali avviate. |
| Base prodotto/native | **05/02/2027** | Onboarding, Esagono, base native e funzioni dati integrate. |
| Elenco pilota | **15/02/2027** | 2–5 classi e studenti/età confermati. |
| Integrazione finale | **19/02/2027** | Funzioni centrali e native pronte per i test finali. |
| Consensi | **25/02/2027** | Percorso privacy completo per i partecipanti ammessi. |
| Evidenze complete | **26/02/2027** | CI, sicurezza, cancellazione e test native conclusi o bloccati. |
| Go/no-go | **27/02/2027** | Firma congiunta di Alessandro e Valerio. |
| Margine | **28/02/2027** | Solo correzioni, nuovi test ed evidenze; nessun nuovo perimetro. |
| Beta | **01/03/2027** | Avvio solo se tutti i gate critici sono verdi e la distribuzione è autorizzata. |

## 6. Attività, date, ore, responsabili, dipendenze e test

Le ore sono nella forma **Alessandro / Valerio / Nicola / assistente**. Il file [`piano-operativo.csv`](./piano-operativo.csv) contiene la stessa tabella con colonne separate, evidenze e stato.

| ID | Pri | Attività | Date | Coordinatore | Responsabili | Ore A/V/N/S (totale) | Dipendenze | Test ed evidenza |
|---|---|---|---|---|---|---:|---|---|
| G01 | P0 | Avvio: perimetro, ruoli, capacità e registro decisioni | 01/01/2027 → 02/01/2027 | Alessandro | Alessandro + Valerio + Nicola + assistente | 1/1/0,5/3 (5,5) | — | Piano, ruoli e limiti ore approvati; ogni attività ha un responsabile e un’evidenza prevista.<br>**Evidenza:** Verbale di avvio, registro decisioni e capacità approvata. |
| G02 | P0 | Inventario in sola lettura di Supabase e confronto con il repository | 03/01/2027 → 08/01/2027 | Valerio | Valerio + assistente | 0/4/0/6 (10) | G01 | Elenco di 35 tabelle, policy, routine, storage e 28 funzioni online confrontato con il codice; differenza `mcp` locale documentata; nessun dato reale.<br>**Evidenza:** Inventario datato e matrice repository/online. |
| G03 | P0 | CI, lockfile, font, typecheck, test e build | 03/01/2027 → 08/01/2027 | Valerio | Valerio + assistente | 0/3/0/4 (7) | G01 | Installazione con lockfile bloccato, typecheck, lint, Vitest, build e secret scan; errori e controlli saltati registrati.<br>**Evidenza:** Log CI o locali datati; se `bun` manca, stato NON ESEGUITO. |
| G04 | P0 | Verifica branch Materia, PR #152 e inventario native | 03/01/2027 → 05/01/2027 | Valerio | Alessandro + Valerio + assistente | 1/2/0/2 (5) | G01 | Nome branch, base di integrazione e stato PR #152 documentati; configurazione native inventariata; nessun cambio branch.<br>**Evidenza:** Nota GitHub/repository e inventario dipendenze native. |
| G05 | P0 | Registro evidenze, rischi e criteri go/no-go | 03/01/2027 → 26/02/2027 | Alessandro + Valerio | Alessandro + Valerio + Nicola + assistente | 2/2/0,5/4 (8,5) | G01 | Ogni attività ha responsabile, date, dipendenze ed evidenza; registro rischi aggiornato.<br>**Evidenza:** Registro condiviso senza dati sensibili. |
| S01 | P0 | Revisione RLS, policy, permessi e routine `security definer` | 09/01/2027 → 15/01/2027 | Valerio | Valerio + assistente | 0/5/0/6 (11) | G02 | Cinque policy `public/ALL` e sei tabelle senza policy client classificati; casi di prova tra due utenti progettati; nessuna modifica online.<br>**Evidenza:** Matrice RLS/RPC con stato DA VERIFICARE o BLOCCATO. |
| S02 | P0 | Storage, percorsi file e cancellazione del contesto | 09/01/2027 → 15/01/2027 | Valerio | Valerio + assistente | 0/3/0/5 (8) | G02 | Controlli di proprietà e `isOwnStoragePath` revisionati; bucket e limiti documentati; file sintetici previsti per i test.<br>**Evidenza:** Matrice storage/cancellazione; prova online solo autorizzata. |
| S03 | P0 | Accessi, hook email, CSP e confronto versione online | 09/01/2027 → 15/01/2027 | Valerio | Valerio + assistente | 0/3/0/4 (7) | G02 | Configurazione documentata senza segreti; endpoint con `verify_jwt=false` classificati; test autenticati ed email subordinati ad autorizzazione.<br>**Evidenza:** Checklist auth/email/CSP e differenza online/repository. |
| S04 | P1 | Copie di sicurezza, ripristino, cancellazione account e conservazione | 16/01/2027 → 22/01/2027 | Valerio | Valerio + assistente | 0/3/0/5 (8) | S01,S02 | RTO/RPO, matrice di cancellazione e procedura di ripristino approvati; prova con account sintetico solo dopo autorizzazione.<br>**Evidenza:** Procedura e piano di prova; risultato da registrare. |
| S05 | P0 | Confronto fornitori AI, regione, DPA/ZDR, dati e costi | 09/01/2027 → 15/01/2027 | Alessandro | Alessandro + Valerio + assistente | 1/2/0/4 (7) | G02 | Mistral, Hetzner, OVHcloud e Aleph Alpha/Opper confrontati; nessun fornitore scelto senza approvazione; dati inviati e costi documentati.<br>**Evidenza:** Matrice AI e decisione congiunta da firmare. |
| S06 | P0 | Minori, consenso, scuole e consulenza legale/fiscale | 05/01/2027 → 22/01/2027 | Alessandro | Alessandro + Valerio + assistente | 4/1/0/3 (8) | G01 | Regole per 14–19 anni, consenso genitore/tutore, titolare/IVA e ruoli documentati dal professionista; nessun dato reale.<br>**Evidenza:** Parere o documenti legali e matrice consenso; costi da approvare. |
| S07 | P1 | Decisione Pro/Paddle, “guadagni” e coerenza dei documenti | 23/01/2027 → 29/01/2027 | Alessandro | Alessandro + Valerio + assistente | 1/1/0/2 (4) | S06 | Perimetro gratuito/a pagamento e soluzione fiscale decisi; pagamenti spenti senza autorizzazione separata; Privacy e Termini allineati alla decisione.<br>**Evidenza:** Decisione firmata e bozza documenti coerente. |
| S08 | P0 | Piano dei test di sicurezza con due account sintetici | 16/01/2027 → 22/01/2027 | Valerio | Valerio + assistente | 0/2/0/4 (6) | S01,S02,S03 | Casi REST, RPC, storage e privilegi tra due utenti definiti; esecuzione autenticata non autorizzata dal piano.<br>**Evidenza:** Piano test con autorizzazioni richieste e criteri di blocco. |
| P01 | P1 | Decisioni design Materia, personalità, mascotte e significato di “materica” | 06/01/2027 → 15/01/2027 | Alessandro + Valerio | Alessandro + Valerio + Nicola + assistente | 1/2/1/3 (7) | G04 | Decisioni firmate; mascotte inclusa o esclusa esplicitamente; significato di “materica” chiarito; nessuna decisione prematura.<br>**Evidenza:** Verbale di design e decisione sulla mascotte. |
| P02 | P1 | Allineamento frontend Materia, PR e build | 09/01/2027 → 22/01/2027 | Valerio | Alessandro + Valerio + assistente | 1/3/0/5 (9) | G03,G04 | Base di integrazione documentata; conflitti risolti solo con approvazione; CI verde o blocco registrato.<br>**Evidenza:** PR/commit di integrazione e log CI. |
| P03 | P1 | Riscrittura onboarding: età, consenso, nickname e salvataggio una sola volta | 23/01/2027 → 05/02/2027 | Alessandro | Alessandro + Valerio + assistente | 1/2/0/6 (9) | S06,P01 | Nessun salvataggio duplicato; errori visibili; flusso età/consenso approvato; dati minimizzati nei prompt AI.<br>**Evidenza:** Test onboarding e registro salvataggi. |
| P04 | P1 | Riscrittura Esagono: 18 domande, punteggi, radar e accessibilità | 16/01/2027 → 29/01/2027 | Alessandro | Alessandro + Valerio + assistente | 2/2/0/7 (11) | P01 | Sei dimensioni LOG/MEM/FOC/VOC/ANS/APP; risposte mancanti/non valide gestite; test e lettore schermo superati.<br>**Evidenza:** Test unitari e prova di accessibilità. |
| P05 | P0 | Riscrittura `cognitive-profile` e controllo dell’identità | 16/01/2027 → 05/02/2027 | Valerio | Valerio + assistente | 0/4/0/7 (11) | S01 | Solo `auth.uid`; validazione ed errori propagati; vecchio flusso via email verificato; nessun falso successo su errore database.<br>**Evidenza:** Test backend e verifica proprietà tra utenti. |
| P06 | P1 | Riscrittura del pianificatore: calendario, replan, conflitti, impostazioni e velocità | 30/01/2027 → 19/02/2027 | Alessandro | Alessandro + Valerio + assistente | 2/4/0/8 (14) | P04 | Test deterministici per scadenze, routine, sonno, eventi oltre mezzanotte, cambio ora, limiti, eventi bloccati, annulla e conflitto di versione.<br>**Evidenza:** Suite del pianificatore e casi manuali. |
| P07 | P1 | Riscrittura `generate-plan` e integrazione tra pianificatore e profilo | 06/02/2027 → 19/02/2027 | Alessandro | Alessandro + Valerio + assistente | 1/3/0/7 (11) | P05,P04 | Una sola fonte del pianificatore; profilo come preferenza limitata; nessuna pianificazione affidata solo all’AI; zero conflitti non gestiti.<br>**Evidenza:** Test integrazione client/server. |
| P08 | P0 | Riscrittura `generate-lessons`, demo e moduli AI/validazione/qualità | 30/01/2027 → 12/02/2027 | Alessandro | Alessandro + Valerio + assistente | 2/5/0/10 (17) | P04,S05 | Schema, fonti, nuovi tentativi, idempotenza, iniezione di istruzioni, revisione fattuale e costi; campione umano approvato.<br>**Evidenza:** Rapporto qualità AI e registro costi. |
| P09 | P1 | Riscrittura esercizi, tutor, interrogazione, chat e `scientific-gym` | 13/02/2027 → 19/02/2027 | Alessandro | Alessandro + Valerio + assistente | 1/4/0/8 (13) | P08 | Correttezza, opzioni, numero esercizi, sicurezza tutor, sintesi vocale e contenuti per minori; nessuna opzione non valida mantenuta in silenzio.<br>**Evidenza:** Campione revisionato e test dei flussi. |
| P10 | P1 | Fluidità, design adattabile, accessibilità e web su cellulare | 30/01/2027 → 19/02/2027 | Alessandro | Alessandro + Valerio + assistente | 1/2/0/5 (8) | P02,P04 | Prove 375/768/1024/1440 px, tastiera/focus/touch/movimento ridotto e rete lenta; budget prestazioni documentato.<br>**Evidenza:** Rapporto adattabile e accessibilità. |
| P11 | P1 | Riscrittura upload, estrazione, ricerca, `get-lessons` e funzioni dati | 16/01/2027 → 12/02/2027 | Valerio | Valerio + assistente | 0/3/0/7 (10) | S02,S03 | Formati, dimensioni, proprietà, SSRF, errori e cancellazione provati con file sintetici; `mcp` locale incluso nella decisione.<br>**Evidenza:** Test dati/file/ricerca e matrice endpoint. |
| P12 | P1 | Riscrittura notifiche push, iscrizione, invio e `push-test` | 13/02/2027 → 19/02/2027 | Valerio | Valerio + assistente | 0/2/0/5 (7) | S03,P11 | Autenticità della chiamata automatica, programmazione, cancellazione e assenza di push duplicati provate.<br>**Evidenza:** Test push e log senza dati sensibili. |
| P13 | P1 | Riscrittura email, hook di accesso, password compromesse e email di benvenuto | 01/02/2027 → 19/02/2027 | Valerio | Valerio + assistente | 0/2/0/5 (7) | S03,S06 | Presenza del segreto verificata senza esporlo; iniezione, recupero password ed email provate solo dopo autorizzazione; nessuna email reale dal piano.<br>**Evidenza:** Checklist email/auth e risultati autorizzati. |
| N01 | P0 | Decisione architettura app native Android/iOS | 06/01/2027 → 08/01/2027 | Alessandro + Valerio | Alessandro + Valerio + assistente | 1/2/0/2 (5) | G04 | React Native/Expo o contenitore valutati; scelta approvata; una PWA non conta come app native.<br>**Evidenza:** Decisione architettura e matrice strumenti. |
| N02 | P1 | Adattamento del design system e delle schermate native | 16/01/2027 → 05/02/2027 | Alessandro | Alessandro + Valerio + Nicola + assistente | 1/4/1/6 (12) | N01,P01 | Variabili di design e schermate centrali su Android/iOS; accessibilità verificata.<br>**Evidenza:** Prototipo/build e checklist UI. |
| N03 | P1 | Accesso nativo, API Supabase e gestione di stato/rete | 16/01/2027 → 05/02/2027 | Valerio | Alessandro + Valerio + assistente | 1/4/0/5 (10) | N01,S03 | Accesso e uscita, rinnovo della sessione, errori, funzionamento senza connessione e sicurezza token provati su emulatori/dispositivi.<br>**Evidenza:** Test native auth/rete. |
| N04 | P1 | Percorsi principali native: onboarding, Esagono, pianificatore e lezioni | 06/02/2027 → 12/02/2027 | Alessandro | Alessandro + Valerio + assistente | 1/5/0/8 (14) | N02,N03,P03,P04 | Percorsi critici superati su entrambe le piattaforme; nessuna dipendenza web nascosta.<br>**Evidenza:** Prove native complete. |
| N05 | P1 | Notifiche push, collegamenti diretti, funzionamento senza connessione e accessibilità | 13/02/2027 → 19/02/2027 | Valerio | Valerio + assistente | 0/3/0/5 (8) | N04,N03 | Permessi push, collegamenti diretti, recupero senza connessione, lettore schermo e area touch superati.<br>**Evidenza:** Rapporto native/notifiche/accessibilità. |
| N06 | P0 | Decisione account store, pagatore Apple/budget Store e preparazione delle schede store | 06/01/2027 → 08/01/2027 | Alessandro + Valerio | Alessandro + Valerio + Nicola + assistente | 1/2/2/4 (9) | G04 | Tipo account, pagatore e budget approvati congiuntamente entro l’8 gennaio; quota/tasse ufficiali registrate; nessun account o pagamento creato dal piano.<br>**Evidenza:** Decisione congiunta e bozza delle schede store; account ancora da creare. |
| N07 | P1 | Creazione account, build native e test interni/chiusi sugli store | 16/01/2027 → 19/02/2027 | Valerio | Alessandro + Valerio + Nicola + assistente | 1/4/2/8 (15) | N06,N01 | Account creati solo dopo decisione; versioni candidate al rilascio Android/iOS firmate; evidenze test interni/chiusi; pubblicazione separatamente autorizzata.<br>**Evidenza:** ID account, build e rapporto test sugli store senza segreti. |
| R01 | P0 | Contatto scuole e accordi per il pilota | 03/01/2027 → 01/02/2027 | Alessandro | Alessandro + assistente | 2/0/0/3 (5) | G01 | Registro contatti scuole; obiettivo 2–5 classi e referenti documentati; nessun dato degli studenti raccolto senza base approvata.<br>**Evidenza:** Registro scuole e accordi. |
| R02 | P0 | Elenco classi, studenti ed età del pilota | 02/02/2027 → 15/02/2027 | Alessandro | Alessandro + assistente | 1/0/0/2 (3) | R01 | 2–5 classi, numero esatto studenti ed età 14–19 registrati; elenco approvato da Alessandro e Valerio.<br>**Evidenza:** Elenco approvato, senza dati sensibili nel repository. |
| R03 | P0 | Consensi, privacy, supporto e procedura per gli incidenti | 02/02/2027 → 25/02/2027 | Alessandro | Alessandro + Valerio + assistente | 2/1/0/4 (7) | S06,R01 | Consenso completo per ogni partecipante entro il 25/02; percorso scuola/genitore/tutore e revoca provati; nessun dato reale prima dell’autorizzazione.<br>**Evidenza:** Registro consensi e procedura incidenti. |
| R04 | P2 | Account social, piano marketing, budget strumenti/AI e approvazioni | 09/01/2027 → 15/01/2027 | Nicola | Alessandro + Valerio + Nicola + assistente | 2/1/7/3 (13) | G02 | Account Nicola e matrice approvazioni documentati; regole AI/privacy/minori e budget definiti; nessuna pubblicazione remota senza approvazioni S05/S06.<br>**Evidenza:** Piano marketing e matrice approvazioni. |
| R05 | P2 | Produzione video Nicola: obiettivo 1–5 al giorno con AI | 16/01/2027 → 26/02/2027 | Nicola | Alessandro + Nicola + assistente | 3/0/45/8 (56) | R04 | Bozze in lotti; ogni video approvato da una persona; volume adattato alla revisione; nessun dato/immagine di minori senza consenso.<br>**Evidenza:** Registro bozze, approvazioni e pubblicazioni autorizzate. |
| R06 | P2 | Supporto pilota, comunicazioni e gestione incidenti | 02/02/2027 → 26/02/2027 | Valerio | Valerio + Nicola + assistente | 0/1/5/3 (9) | R01 | Orari supporto, segnalazione al responsabile, rollback e comunicazioni incidenti provati; nessuna pubblicazione pubblica non autorizzata.<br>**Evidenza:** Procedure supporto e simulazione incidente. |
| T01 | P0 | CI completa e regressioni continue | 09/01/2027 → 26/02/2027 | Valerio | Valerio + assistente | 0/5/0/8 (13) | G03 | Installazione, typecheck, lint, Vitest, build e secret scan verdi; ogni fallimento blocca il rilascio; prova finale dopo tutte le versioni candidate al rilascio.<br>**Evidenza:** Log CI e identificativo commit/rilascio. |
| T02 | P0 | Qualità didattica e revisione umana AI | 20/02/2027 → 24/02/2027 | Alessandro | Alessandro + Valerio + assistente | 2/2/0/5 (9) | P08,P09,P04 | Campione proposto: 30 lezioni, 30 set esercizi, 10 piani e 10 chat/tutor; zero errori critici e soglia accuratezza approvata.<br>**Evidenza:** Griglia didattica, campione anonimo e firme umane. |
| T03 | P0 | Prove autenticate con casi negativi tra utenti, RPC e storage | 08/02/2027 → 19/02/2027 | Valerio | Valerio + assistente | 0/5/0/6 (11) | S08,G03 | Solo dopo autorizzazione esplicita: due utenti sintetici; tutti i tentativi tra utenti negati; zero problemi critici o di gravità alta aperti.<br>**Evidenza:** Rapporto test negativo e autorizzazioni; non eseguito dal piano. |
| T04 | P0 | Nuovi test su cancellazione, copie di sicurezza, storage e conservazione | 20/02/2027 → 26/02/2027 | Valerio | Valerio + assistente | 0/3/0/4 (7) | S04,S02,T03 | Account sintetico eliminato senza residui accessibili; ripristino e conservazione con evidenze approvate.<br>**Evidenza:** Rapporto cancellazione/ripristino con RTO/RPO. |
| T05 | P1 | Test dispositivi nativi e store: test interni e chiusi | 20/02/2027 → 26/02/2027 | Alessandro + Valerio | Alessandro + Valerio + Nicola + assistente | 1/4/2/5 (12) | N07,N04,N05,T03 | Installazione/aggiornamento e percorsi principali Android+iOS; evidenze dei test sugli store; nessun rilascio pubblico implicito.<br>**Evidenza:** Rapporto dispositivi/emulatori e test sugli store. |
| T06 | P0 | Indicatori, budget AI/Store, avvisi e interruttore | 08/02/2027 → 19/02/2027 | Alessandro + Valerio | Alessandro + Valerio + Nicola + assistente | 1/2/1/3 (7) | S05,S07 | Metriche, soglie, budget, avvisi e interruttore di emergenza provati; approvazione congiunta registrata.<br>**Evidenza:** Cruscotto/budget e prova interruttore. |
| T07 | P0 | Go/no-go finale, firma congiunta e margine 28 febbraio | 27/02/2027 → 28/02/2027 | Alessandro + Valerio | Alessandro + Valerio + assistente | 2/4/0/4 (10) | R03,R05,R06,T01,T02,T03,T04,T05,T06,N07 | Alessandro e Valerio firmano entro il 27/02; 28/02 solo correzioni e nuovi test; qualsiasi blocco critico = no-go per il 01/03.<br>**Evidenza:** Modulo go/no-go firmato e registro evidenze. |

**Totale pianificato:** **44 / 122 / 67 / 231 ore** (Alessandro / Valerio / Nicola / assistente), per un totale di **464 ore**. Le 231 ore dell’assistente sono una stima per attività da confermare, non una disponibilità già approvata.

## 7. Tracia del perimetro: tutte le funzioni

### 7.1 Frontend e prodotto

| Area richiesta | Attività |
|---|---|
| Home, navigazione, design system, personalità e mascotte | P01, P02, P10, N02 |
| Onboarding, età, consenso, nickname, profilo e avatar | P03, P05, P11, N03 |
| Esagono Cognitivo, 18 domande, sei dimensioni e radar | P04, P05, N04 |
| Piano, calendario, routine, replan, conflitti e eventi | P06, P07, P11, N04 |
| Studio, lezioni, demo e materiale caricato | P08, P11, N04 |
| Pratica, esercizi, interrogazione, chat, tutor e `scientific-gym` | P09, N04 |
| Upload, estrazione, ricerca Wikipedia, immagini e cancellazione contesto | P11, S02, T04 |
| Notifiche push, email, accesso e recupero password | P12, P13, N03, N05 |
| Pro/Paddle e “guadagni” | S07; pagamenti spenti fino a decisione e prova autorizzata |
| Social, marketing e video di Nicola | R04, R05, R06 |
| App native Android/iOS e store | N01–N07, T05 |
| CI, sicurezza, copie di sicurezza, cancellazione e go/no-go | G03, S01–S08, T01, T03, T04, T07 |

### 7.2 Inventario delle Edge Function

Il controllo locale ha trovato **30 directory** sotto `supabase/functions`: `_shared` contiene i moduli condivisi e ci sono **29 endpoint locali**. Supabase in sola lettura elenca **28 funzioni attive**: `mcp` è l’endpoint locale non presente nell’elenco online. I due elenchi non vanno confusi.

| Pacchetto | Funzioni online (28) | Attività |
|---|---|---|
| Cognitivo e pianificatore | `cognitive-profile`, `generate-plan` | P05, P07 |
| Contenuti e AI | `generate-lessons`, `generate-lessons-demo`, `generate-exercises`, `study-tutor`, `lesson-chat`, `chat`, `interrogazione`, `scientific-gym` | P08, P09 |
| Dati, file e ricerca | `user-data`, `user-profile`, `save-event`, `get-lessons`, `upload-pdf`, `extract-pdf`, `extract-lesson-figures`, `delete-context`, `web-search`, `wiki-image` | P06, P11, S02 |
| Notifiche, email e accessi pubblici | `push-dispatch`, `push-subscribe`, `push-test`, `preview-transactional-email`, `handle-email-events`, `auth-email-hook`, `send-welcome-email`, `check-password-breach` | P12, P13 |

**Endpoint locale aggiuntivo:** `mcp` è generato da `@lovable.dev/mcp-js` e espone strumenti di lettura dei contesti e delle lezioni. Va incluso nella verifica di proprietà/autenticazione oppure rimosso/disattivato con decisione approvata in G04/P11; non si considera online senza una nuova verifica.

**Chiamate o riferimenti a funzioni assenti:** `text-to-speech` è chiamato da `InterrogazioneView`; `customer-portal` e `get-paddle-price` da `paddle.ts`; `payments-webhook` è citato come funzione assente nei commenti di disponibilità dei pagamenti. Vanno ripristinati, rimossi o disattivati con decisione documentata in P09/P11/S07. `PAYMENTS_ENABLED=false` resta finché non esiste un’autorizzazione separata.

## 8. Audit sintetico e limiti

Il dettaglio è in [`audit-riscontro.md`](./audit-riscontro.md). I punti principali sono:

- Supabase `Erga` (`hckdunneusrjrplkftsb`), regione `eu-west-1`, stato **ACTIVE_HEALTHY**: Auth, database, REST e Storage hanno risposto con controllo positivo in sola lettura.
- Lette **35 tabelle base**, tutte con RLS attiva, **84 policy**, **23 routine publiche** e **28 funzioni attive**. RLS attiva non chiude la verifica delle regole.
- Cinque policy sono assegnate al ruolo `public` con comando `ALL`: `evaluations`, `focus_sessions`, `planner_settings`, `user_routines`, `user_subjects`. Le condizioni contengono un controllo sull’ID utente, ma servono prove tra due account; non si dichiara una vulnerabilità dalla sola lettura.
- Sei tabelle non hanno policy client: `demo_rate_limits`, `email_send_log`, `email_send_state`, `email_unsubscribe_tokens`, `rate_limits`, `suppressed_emails`. Possono essere volutamente riservate al server; va documentato e provata l’assenza di accessi non autorizzati.
- Storage: `study-pdfs` è privato con limiti di formato/dimensione; `avatars` e `study-images` sono pubblici e senza limiti dichiarati nel bucket. Va verificato chi può leggere e caricare i file.
- Sono lette **15 routine `security definer`**; `search_path` è configurato, ma permessi e comportamento devono essere provati. Cinque endpoint hanno `verify_jwt=false`: non è una prova di vulnerabilità, ma richiede controlli di autenticità documentati.
- Frontend: PR #152 `design/materia` aperta e `CONFLICTING`; nessun branch `Materia` trovato nell’elenco letto. La CI più recente letta fallisce a `Install locked dependencies`; TypeScript, Vitest, build e bundle check sono saltati, mentre `secret-scan` è riuscito. Il log dettagliato non è stato recuperabile.
- Codice statico: onboarding richiama il salvataggio durante la visualizzazione, il vecchio flusso via email va revisionato e gli errori di scrittura nel profilo non devono essere ignorati. Sono osservazioni da provare, non una certificazione della versione online.

**Stato dei test in questa sessione:** zero test locali eseguiti; `bun` e `node_modules` non sono disponibili. Non sono state installate dipendenze. Prove autenticate, dati reali, deploy, migrazioni e pubblicazioni online non sono stati eseguiti.

## 9. Budget, account e decisioni da approvare

| Voce | Stima o stato | Decisione e responsabilità |
|---|---|---|
| Apple Developer Program | Fonte ufficiale letta: **99 USD per anno**, oppure valuta locale e tasse applicabili | Alessandro + Valerio decidono pagatore e budget entro **08/01/2027**; account da creare solo dopo approvazione. |
| Google Play Console | Fonte ufficiale letta: **US$25 una tantum** per la registrazione | Stessa decisione congiunta; verificare account personale/organizzazione e requisiti di test/dispositivo. |
| Fornitori AI | non ancora preventivati | S05 confronta regione, DPA/ZDR, dati, subfornitori e prezzi; budget da approvare. |
| Consulenza legale/fiscale | costo non definito | Alessandro contatta il professionista; ingaggio e costo da approvare, senza aggiungere risorse al team di sviluppo. |
| Strumenti/AI marketing | costo non definito | R04 definisce budget, approvatore e regole AI/privacy/minori. |
| Budget complessivo e indicatori | non approvati | T06 prepara metriche, soglie, avvisi e interruttore; firma congiunta entro T07. |

Le fonti descrivono condizioni pubbliche, non un acquisto. La precedente obiezione a circa 100 € non è un assenso al pagamento. Nessun account store o pagamento è stato creato.

## 10. Test, evidenze e go/no-go

La checklist operativa è in [`checklist-beta.md`](./checklist-beta.md). Ogni voce deve contenere **ID, stato, responsabile, data ed evidenza**, senza dati sensibili nel repository.

| Gate | Criterio minimo proposto | Evidenza richiesta |
|---|---|---|
| **GATE-1 Build** | CI verde sul commit di rilascio; zero test falliti; build e secret scan riusciti | Log datati e identificativo commit/rilascio. |
| **GATE-2 Sicurezza** | Zero problemi critici o di gravità alta aperti; test tra due utenti negati; storage privato non accessibile ad altri | Rapporto RLS/RPC/storage e test negativi autorizzati. |
| **GATE-3 Funzioni centrali** | Onboarding, Esagono, pianificatore, lezioni ed esercizi passano i casi critici su entrambe le piattaforme; zero difetti P0/P1 aperti | Rapporto test e registro difetti. |
| **GATE-4 Qualità AI** | Campione proposto: 30 lezioni, 30 set di esercizi, 10 piani e 10 chat/tutor revisionati; zero errori critici e soglia di accuratezza approvata | Griglia didattica, campione anonimo e firme umane. |
| **GATE-5 Privacy e minori** | Regole legali approvate; consenso completo per ogni partecipante entro 25/02; documenti coerenti con il servizio reale | Registro consensi senza dati sensibili nel repository. |
| **GATE-6 App native** | Versioni candidate Android e iOS installabili; percorsi principali e accessibilità provati su dispositivi/emulatori documentati | Rapporto test e build senza segreti. |
| **GATE-7 Reclutamento** | Almeno 2 classi entro il perimetro 2–5, con elenco studenti/età e consensi completi | Elenco approvato e registro consensi. |
| **GATE-8 Operatività** | Copie di sicurezza/ripristino, cancellazione, supporto, rollback, budget AI/Store, avvisi e interruttore provati | Evidenze T04 e T06. |
| **GATE-9 Approvazione** | Alessandro e Valerio firmano go/no-go entro 27/02; 28/02 è solo margine di correzione e nuovi test | Modulo di firma. |

**Regola:** un solo gate critico aperto = **no-go per la beta del 1° marzo**. La pubblicazione sugli store è un gate separato e non è autorizzata da questo documento. Ogni video richiede una revisione umana registrata prima della pubblicazione; l’obiettivo 1–5 video al giorno non salta questo controllo.

## 11. Rischi e decisioni aperte

| Rischio | Segnale precoce | Contromisura | Responsabile |
|---|---|---|---|
| Ore insufficienti | Attività oltre le stime o margine settimanale consumato | Segnalare subito; riorganizzare senza eliminare il perimetro; no-go se i gate non sono coperti | Alessandro + Valerio |
| App native non pronta | Build o percorsi principali non passano entro 19/02 | Non sostituire silenziosamente con PWA; beta native no-go fino a prova | Alessandro + Valerio |
| Revisione store lenta | Account non verificato o revisione non completata | Account solo dopo approvazione entro 08/01; preparare le schede store e test interni; nessuna pubblicazione forzata | Valerio + Nicola |
| Consensi tardivi | Scuole o tutori non rispondono entro 25/02 | Ridurre il gruppo solo con approvazione congiunta o no-go; mai aggirare il consenso | Alessandro |
| Errori AI | Errori fattuali, opzioni errate, contenuti non adatti | Revisione umana, campione, blocco della funzione e rollback | Alessandro + Valerio |
| Costi AI | Nuovi tentativi multipli, costo per lezione in crescita | Limiti, idempotenza, budget, avvisi e interruttore | Valerio + Alessandro |
| Volume video insostenibile | Bozze non approvate o revisione accumulata | Lotti, riduzione del volume o stop delle pubblicazioni; l’obiettivo 1–5 video/giorno non salta la revisione | Nicola + approvatore umano |
| Dati esposti | Tentativo tra utenti riuscito o file pubblico inatteso | Blocco beta, correzione policy/storage e ripetizione test | Valerio |

Una decisione aperta non è un’autorizzazione implicita. Se una decisione critica non viene presa entro la data, il gate corrispondente resta no-go.

| Decisione | Responsabile | Scadenza |
|---|---|---|
| Capacità reale dell’assistente sulle attività assegnate | Valerio + assistente, con Alessandro | **04/01/2027** |
| Architettura native e trattamento della web app | Alessandro + Valerio | **08/01/2027** |
| Pagatore Apple/Store e budget Store | Alessandro + Valerio, firma congiunta | **08/01/2027** |
| Fornitore AI, regione, DPA/ZDR e budget | Alessandro + Valerio | **15/01/2027** |
| Design, personalità, mascotte e significato “materica” | Alessandro + Valerio + Nicola per marketing | **15/01/2027** |
| Pro/Paddle, “guadagni” e soluzione fiscale | Alessandro con professionista | **22/01/2027** |
| Numero esatto classi/studenti ed età | Alessandro con scuole; approvazione Valerio | **15/02/2027** |
| Approvatore e budget dei video/AI marketing | Alessandro + Nicola; Valerio per privacy tecnica | **22/01/2027** |
| Indicatori, soglie, budget AI e interruttore | Alessandro + Valerio | **24/02/2027** |
| Go/no-go e distribuzione beta | Alessandro + Valerio | **27/02/2027** |

## 12. Fonti e limiti

- [Apple — Become a member](https://developer.apple.com/programs/enroll/) — quota e requisiti di iscrizione; verificare il prezzo locale al momento dell’acquisto.
- [Apple — Membership details](https://developer.apple.com/programs/whats-included/) — servizi, verifica identità e condizioni.
- [Google Play Console Help — Get started](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) — quota una tantum e requisiti account; verificare le condizioni attuali.
- [Mistral — inferenza regionale](https://docs.mistral.ai/inference/regional-inference) e [Mistral — Zero Data Retention](https://docs.mistral.ai/admin/monitor-comply/zero-data-retention) — regione e ZDR sono controlli distinti.
- [Hetzner — Inference API](https://www.hetzner.com/ai/inference-api/) e [OVHcloud — AI Endpoints](https://www.ovhcloud.com/en/public-cloud/ai-endpoints/) — candidati da valutare, non fornitori scelti.
- [Aleph Alpha — Opper](https://aleph-alpha.com/en/news/aleph-alpha-x-opper/) — alternativa da valutare.
- [Garante Privacy — minori](https://www.garanteprivacy.it/temi/minori) — riferimento per la consulenza, non sua sostituzione.

Le fonti descrivono capacità e condizioni pubbliche. Non provano la configurazione online di Erga, non sostituiscono un contratto e non sono consulenza legale o fiscale.

## Allegati

- [`piano-operativo.html`](./piano-operativo.html) — versione HTML del piano, pronta da aprire e stampare.
- [`piano-operativo.csv`](./piano-operativo.csv) — 46 attività con ore separate, date, dipendenze, test, evidenze e stato.
- [`audit-riscontro.md`](./audit-riscontro.md) — riscontro puntuale dei problemi precedenti sul codice e sul progetto Supabase corrente.
- [`checklist-beta.md`](./checklist-beta.md) — checklist delle prove, registri video/consensi e modulo di firma.

---

**Stato di questa consegna:** documenti e piano nuovo; nessuna modifica al codice applicativo, nessuna migrazione, nessun deploy, nessun test autenticato, nessun uso di dati reali e nessuna pubblicazione remota.
