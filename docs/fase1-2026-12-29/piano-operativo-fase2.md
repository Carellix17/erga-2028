# Erga — Piano operativo Fase 2

**Calendario proposto:** 29 dicembre 2026 – 22 febbraio 2027<br>
**Stato:** proposta da approvare; non autorizza l’uso di dati reali<br>
**Perimetro:** 8 settimane · 56 giorni · 16 attività · 148 ore di squadra stimate

> Questo documento sostituisce operativamente la bozza CSV per il calendario. La bozza originale resta come archivio tecnico; non modifica il codice o la configurazione online. Le assegnazioni presenti in audit-fase1.md e nella bozza CSV sono storicamente mantenute; per il lavoro operativo valgono quelle di questo piano e della checklist aggiornata.

## 1. Come leggere il piano

- Le date e le ore sono una proposta da validare, non un impegno già approvato.
- Le ore sono ore di squadra per attività, non ore individuali; quando due ruoli lavorano insieme, la ripartizione va concordata.
- I riposi di fine settimana e le festività del 1 e 6 gennaio non hanno attività programmate.
- La soglia dei 14 anni non sostituisce la revisione legale, il consenso e la protezione dei minori.
- Nessun deploy, migrazione, test autenticato o uso di dati reali è autorizzato da questo documento.

## 2. Ruoli del team

| Ruolo | Responsabilità |
|---|---|
| **Alessandro** — Prodotto, AI e decisioni legali | Prodotto, piano, profilo cognitivo, AI e qualità didattica; decide scuola, minori, consenso, privacy, aspetti legali/fiscali e Pro/Paddle, con supporto di Valerio. |
| **Valerio** — Backend, Supabase e attività tecniche | Backend, accessi, distribuzione; coordina CI/test, catalogo online, cancellazione, storage, backup, prove autenticate e test di sicurezza. Supporta Alessandro sugli aspetti legali. |
| **Assistente** — Supporto tecnico e operativo | Analisi, codice/documenti, test, evidenze, coordinamento e aggiornamento dei documenti; supporta Valerio e il team senza sostituire le approvazioni. |

**Regole di approvazione:** Alessandro e Valerio approvano congiuntamente pilota, indicatori, budget e go/no-go; la firma finale è congiunta. L’assistente prepara evidenze e aggiorna i documenti, ma non approva il rilascio.


## 3. Decisioni recepite e punti ancora aperti

- Accesso Supabase in sola lettura, soltanto con autorizzazione del proprietario e senza segreti nei documenti.
- Beta prevista con utenti reali della scuola, soprattutto minori; età minima di prodotto 14 anni, da validare con consenso e base giuridica.
- Confronto tra Mistral con endpoint UE, Hetzner, OVHcloud e, come alternativa, Aleph Alpha tramite Opper: nessun fornitore è ancora approvato.
- Pro e Paddle da eliminare o disattivare per ora solo dopo aver chiarito guadagni, adempimenti e una soluzione fiscale; non è approvato un regime senza partita IVA.

### Pro e Paddle: decisione non ancora presa

1. **Chiarire il perimetro:** Alessandro decide cosa si intende per “guadagni”: vendita una tantum, abbonamento, rimborso o contributo della scuola; Valerio supporta la verifica tecnica dei flussi di pagamento.
2. **Verificare con un professionista:** commercialista e/o avvocato devono valutare gli adempimenti e una soluzione compatibile; questo piano non promette un regime senza partita IVA.
3. **Solo dopo la decisione:** disattivare o rimuovere Pro/Paddle, aggiornare Privacy, Termini e pagine pubbliche e provare il flusso. `PAYMENTS_ENABLED=false` non costituisce una soluzione fiscale.

## 4. Gate critici prima degli utenti reali

Stati ereditati dall’audit del 29 dicembre 2026; vanno aggiornati solo con evidenze datate.

| Area | Stato | Evidenza richiesta |
|---|---|---|
| Backend e accesso | **BLOCCO / DA VERIFICARE** | Identificare produzione, responsabile e accesso in sola lettura autorizzato. |
| CI e test | **BLOCCO** | Lockfile e font allineati; install, typecheck, Vitest, build e controllo dei segreti verdi. |
| RLS, RPC e storage | **DA VERIFICARE / BLOCCO** | Prove negative tra due utenti e controllo del percorso file. |
| Email e app pubblicata | **BLOCCO / APERTO** | Funzione email, registrazione, CSP, dispositivi mobili e funzioni principali provati. |
| Minori e privacy | **BLOCCO** | Regola per almeno 14 anni, consenso/base giuridica, DPA e minimizzazione approvati. |
| AI e contatori | **BLOCCO** | Fornitore/configurazione, contatori senza UUID, costi e conservazione verificati. |
| Cancellazione e backup | **BLOCCO / DA VERIFICARE** | Cancellazione completa, storage, backup e ripristino provati. |
| Costi e decisione finale | **APERTO** | Budget, avvisi, interruttore e firma di Alessandro e Valerio. |

## 5. Attività, scadenze e criteri

| ID | Attività | Settimana | Responsabile | Ore | Scadenza | Dipendenze | Criterio di completamento | Rischio |
|---|---|---|---|---:|---|---|---|---|
| F2-01 | CI, lockfile e test font | S1 | Valerio + Assistente | 8 | 4 gen 2027 | — | File di lock coerenti; test font coerenti; CI verde per installazione, typecheck, Vitest, build e controllo dei segreti. | Registro del servizio `pkg.dev`, Bun assente localmente, possibili altri test falliti. |
| F2-02 | Progetto Supabase e distribuzione | S1 | Valerio | 4 | 30 dic 2026 | — | Progetto Supabase online e responsabile della distribuzione documentati senza segreti. | INACTIVE/403/errori; nessuna ipotesi di pausa o eliminazione. |
| F2-03 | Catalogo online contro repository | S1 | Valerio + Assistente | 16 | 4 gen 2027 | F2-02 | Matrice tra online e repository per tabelle, RLS, permessi, RPC, storage, funzioni e backup. | Limiti del connettore; servono accesso in sola lettura autorizzato dal proprietario. |
| F2-04 | Matrice AI e dichiarazioni pubbliche | S2 | Alessandro + Valerio | 8 | 11 gen 2027 | F2-02 | Matrice fornitore/modello/regione e flusso dei dati, più registro delle dichiarazioni pubbliche. | Ambiente online e codice distribuito sconosciuti. |
| F2-05 | Contatori anonimi e costi | S2 | Alessandro + Valerio + Assistente | 8 | 11 gen 2027 | F2-04 | Contatori anonimi senza UUID; conservazione verificata; report dei costi prodotto. | Righe storiche e migrazione degli aggregati possono essere necessarie. |
| F2-06 | Cancellazione completa | S2 | Valerio + Assistente | 16 | 11 gen 2027 | F2-03, F2-04 | Flusso di cancellazione completo testato per autenticazione, righe, chat, storage, tentativi e audit. | Operazione irreversibile e conservazione dei backup. |
| F2-07 | Storage tra utenti | S2 | Valerio + Assistente | 4 | 11 gen 2027 | F2-03 | Un contesto creato non può rimuovere il file di un altro utente; storage invariato. | Righe storiche e permessi online possono esporre il caso limite. |
| F2-08 | Età, consenso e aspetti legali | S2 | Alessandro (decide) + Valerio (supporta) | 12 | 11 gen 2027 | F2-04 | Regola su età/consenso, documenti legali e test di registrazione approvati oppure restrizione esplicita. | Serve revisione legale italiana qualificata. |
| F2-09 | Funzioni mancanti, piano e profilo | S3 | Alessandro (piano/profilo) + Valerio (funzioni) + Assistente | 12 | 18 gen 2027 | F2-04 | Funzioni mancanti risolte o disattivate; decisione su piano/profilo documentata e provata. | Regressioni delle funzioni e rimozione di codice dormiente. |
| F2-10 | Qualità didattica e revisione umana | S3 | Alessandro | 12 | 18 gen 2027 | F2-09 | Griglia didattica definita, campione di valutazione revisionato, revisione umana completata e soglie di errore definite. | Campione piccolo e nessuna evidenza con utenti reali. |
| F2-11 | Backup e ripristino | S3 | Valerio + Assistente | 8 | 18 gen 2027 | F2-02, F2-03 | Prove di backup e ripristino e attività di conservazione attive documentate. | PITR, piano di backup o attività pianificate possono non essere disponibili. |
| F2-12 | Prove autenticate sull’app pubblicata | S4 | Valerio + Assistente | 8 | 25 gen 2027 | F2-06, F2-09 | Prove autenticate sull’app pubblicata completate, con email, CSP e test su dispositivi mobili. | Email reali e chiamate AI hanno costi; serve accesso del proprietario. |
| F2-13 | Gruppo pilota e supporto | S5 | Alessandro + Valerio | 8 | 1 feb 2027 | F2-12 | Gruppo pilota chiuso e procedure di supporto e ripristino approvate. | Minori, errori AI e carico di supporto. |
| F2-14 | Test di sicurezza negativa | S6 | Valerio + Assistente | 8 | 8 feb 2027 | F2-03, F2-06, F2-07 | Tentativi tra utenti/RPC/storage con account usa-e-getta negati con evidenza. | Servono account di prova approvati e uso controllato dell’AI. |
| F2-15 | Indicatori, budget e interruzione | S7 | Alessandro + Valerio | 6 | 15 feb 2027 | F2-05, F2-10 | Pannello indicatori disponibile, budget mensile AI definito, avvisi e interruttore testati. | Uso effettivo e riferimento dei costi sconosciuti. |
| F2-16 | Pilota limitato e go/no-go | S8 | Alessandro + Valerio | 10 | 22 feb 2027 | F2-08, F2-11, F2-13, F2-14, F2-15 | Criterio di rilascio firmato, prova pilota limitata completata, revisione successiva e decisione esplicita di avvio documentata. | Qualsiasi punto critico aperto blocca l’espansione. |

**Totale: 148 ore di squadra.** I criteri sono quelli della bozza tecnica, resi operativi nel calendario seguente.

## 6. Calendario giorno per giorno

### Settimana 1 · mar 29 dic – lun 4 gen

**Accessi, CI e inventario** — Identificare il backend e rendere verificabili build e controlli. *28 ore di squadra stimate.*

- **mar 29 dic — Kickoff e perimetro** · 6 ore di squadra
  - **F2-02 · 2 h · Valerio:** Confermare perimetro e responsabile tecnico; richiedere l’accesso in sola lettura solo con autorizzazione, senza segreti in chat.
  - **F2-03 · 4 h · Valerio + Assistente:** Inventariare le migrazioni locali e preparare la matrice online/repository.
- **mer 30 dic — Progetto e baseline CI** · 8 ore di squadra
  - **F2-02 · 2 h · Valerio:** Documentare il ref del progetto e il responsabile della distribuzione, senza valori sensibili.
  - **F2-01 · 2 h · Valerio + Assistente:** Confrontare lockfile e import dei font; preparare la correzione senza deploy.
  - **F2-03 · 4 h · Valerio + Assistente:** Se l’accesso è autorizzato, leggere catalogo, RLS, RPC, storage e funzioni.
- **gio 31 dic — Lockfile, font e catalogo** · 8 ore di squadra
  - **F2-01 · 4 h · Valerio + Assistente:** Preparare l’allineamento di lockfile e test font; registrare eventuali altri errori CI.
  - **F2-03 · 4 h · Valerio + Assistente:** Confrontare tabelle, permessi, RPC, storage e backup; segnare le differenze.
- **ven 1 gen — Festività — riposo** · 0 ore: nessuna attività critica programmata.
- **sab 2 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 3 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 4 gen — Milestone 1 — punto di controllo** · 6 ore di squadra
  - **F2-01 · 2 h · Valerio + Assistente:** Verificare install, typecheck, test, build e controllo dei segreti quando l’ambiente è disponibile.
  - **F2-03 · 4 h · Valerio + Assistente:** Chiudere la matrice catalogo/repository e il punto M1; lasciare aperti i blocchi non provati.

> **M1 · 4 gennaio: progetto e distribuzione documentati, accesso in sola lettura verificato se autorizzato, matrice catalogo/CI compilata. I blocchi restano espliciti.**

### Settimana 2 · mar 5 gen – lun 11 gen

**AI, privacy e cancellazione** — Confrontare i fornitori e preparare i controlli senza dati reali. *48 ore di squadra stimate.*

- **mar 5 gen — Matrice AI e perimetro dei test** · 12 ore di squadra
  - **F2-04 · 4 h · Alessandro + Valerio:** Costruire la matrice fornitore/modello/regione/flusso dati: Mistral, Hetzner, OVHcloud e alternativa Aleph Alpha/Opper.
  - **F2-07 · 4 h · Valerio + Assistente:** Con account usa-e-getta e solo se autorizzato, verificare che un contesto non possa eliminare il file di un altro utente.
  - **F2-06 · 2 h · Valerio + Assistente:** Definire il perimetro della cancellazione: account, righe, chat, storage, tentativi e audit.
  - **F2-08 · 2 h · Alessandro (decide) + Valerio (supporta):** Definire le domande su età minima 14 anni, consenso, titolare e accordi scolastici.
- **mer 6 gen — Festività — riposo** · 0 ore: nessuna attività critica programmata.
- **gio 7 gen — Fornitori, contatori e cancellazione** · 12 ore di squadra
  - **F2-04 · 4 h · Alessandro + Valerio:** Completare DPA, regioni, addestramento/ZDR, costi e limiti; confrontare anche le dichiarazioni pubbliche.
  - **F2-05 · 4 h · Alessandro + Valerio + Assistente:** Progettare contatori anonimi e report costi, senza UUID nei nuovi eventi.
  - **F2-06 · 2 h · Valerio + Assistente:** Preparare i casi di cancellazione e i criteri di evidenza.
  - **F2-08 · 2 h · Alessandro (decide) + Valerio (supporta):** Alessandro richiede una valutazione legale italiana qualificata sulla regola per i minori; Valerio supporta la verifica tecnica.
- **ven 8 gen — Verifiche e flusso di cancellazione** · 10 ore di squadra
  - **F2-05 · 4 h · Alessandro + Valerio + Assistente:** Verificare online conservazione e aggregati e produrre il report costi; se non accessibile, registrare il blocco.
  - **F2-06 · 4 h · Valerio + Assistente:** Preparare il flusso di cancellazione e i test su account di prova, solo dopo approvazione.
  - **F2-08 · 2 h · Alessandro (decide) + Valerio (supporta):** Definire la regola operativa per i minori e il consenso, oppure la restrizione dell’accesso.
- **sab 9 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 10 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 11 gen — Milestone 2 — decisioni e prove** · 14 ore di squadra
  - **F2-06 · 8 h · Valerio + Assistente:** Eseguire i test autorizzati e chiudere il criterio di cancellazione oppure registrare il blocco.
  - **F2-08 · 6 h · Alessandro (decide) + Valerio (supporta):** Documentare età/consenso e le domande su guadagni, rimborsi, abbonamenti e adempimenti Pro/Paddle; nessuna scelta fiscale presunta.

> **M2 · 11 gennaio: matrice AI, contatori/costi, cancellazione, storage e regola sui minori documentati; nessuna approvazione automatica di fornitori o pagamenti.**

### Settimana 3 · mar 12 gen – lun 18 gen

**Funzioni, didattica e backup** — Risolvere i punti funzionali e preparare le prove di continuità. *32 ore di squadra stimate.*

- **mar 12 gen — Funzioni e backup** · 6 ore di squadra
  - **F2-09 · 4 h · Valerio + Assistente:** Verificare le funzioni mancanti e scegliere ripristino, rimozione o disattivazione.
  - **F2-11 · 2 h · Valerio + Assistente:** Verificare backup, PITR e attività pianificate online, se autorizzati.
- **mer 13 gen — Piano, profilo e griglia** · 8 ore di squadra
  - **F2-09 · 4 h · Alessandro + Valerio + Assistente:** Alessandro decide buildPlan locale oppure generate-plan e come usare il profilo cognitivo; Valerio verifica la fattibilità tecnica e l’assistente documenta la scelta.
  - **F2-10 · 2 h · Alessandro:** Definire la griglia didattica: accuratezza, completezza, linguaggio, fonti ed errori.
  - **F2-11 · 2 h · Valerio + Assistente:** Documentare conservazione dei backup e procedura di ripristino.
- **gio 14 gen — Prove funzionali e campione** · 10 ore di squadra
  - **F2-09 · 4 h · Alessandro + Valerio + Assistente:** Valerio coordina i test tecnici; Alessandro decide piano/profilo e aspetti Pro/Paddle dopo la valutazione fiscale; l’assistente raccoglie le evidenze.
  - **F2-10 · 4 h · Alessandro:** Revisionare un campione anonimo di lezioni, esercizi, tutor e interrogazioni.
  - **F2-11 · 2 h · Valerio + Assistente:** Definire RTO/RPO e rollback della distribuzione.
- **ven 15 gen — Qualità e continuità** · 6 ore di squadra
  - **F2-10 · 4 h · Alessandro:** Definire soglie di errore e revisione umana; documentare i limiti del campione.
  - **F2-11 · 2 h · Valerio + Assistente:** Eseguire le prove autorizzate di backup/ripristino e raccogliere le evidenze.
- **sab 16 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 17 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 18 gen — Milestone 3 — revisione** · 2 ore di squadra
  - **F2-10 · 2 h · Alessandro:** Chiudere la griglia e il campione revisionato oppure segnalare il blocco.

> **M3 · 18 gennaio: funzioni e piano/profilo decisi, griglia didattica revisionata, backup e ripristino verificati o bloccati. Pro/Paddle richiede una decisione separata dopo la consulenza.**

### Settimana 4 · mar 19 gen – lun 25 gen

**Prove autenticate sull’app** — Verificare il prodotto pubblicato con account di prova e costi controllati. *8 ore di squadra stimate.*

- **mar 19 gen — Preparazione delle prove** · 1 ora di squadra
  - **F2-12 · 1 h · Valerio + Assistente:** Concordare account di prova, autorizzazioni e costi AI; nessun dato reale.
- **mer 20 gen — Email e autenticazione** · 2 ore di squadra
  - **F2-12 · 2 h · Valerio + Assistente:** Verificare email di conferma/recupero e funzione Send Email senza stampare segreti.
- **gio 21 gen — Funzioni principali** · 2 ore di squadra
  - **F2-12 · 2 h · Valerio + Assistente:** Provare registrazione, profilo, avatar, lezione, chat, upload e funzioni principali.
- **ven 22 gen — Dispositivi mobili, CSP e accessibilità** · 2 ore di squadra
  - **F2-12 · 2 h · Valerio + Assistente:** Provare CSP, larghezze 375/768/1024/1440 px, tastiera, focus e errori di rete.
- **sab 23 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 24 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 25 gen — Milestone 4 — evidenze** · 1 ora di squadra
  - **F2-12 · 1 h · Valerio + Assistente:** Consolidare le evidenze autenticate e il punto M4; se manca l’accesso, lasciare BLOCCO.

> **M4 · 25 gennaio: prove autenticate sull’app pubblicata documentate; senza accesso o autorizzazione restano BLOCCO, non “fatte”.**

### Settimana 5 · mar 26 gen – lun 1 feb

**Pacchetto pilota** — Definire gruppo, consenso, supporto e procedura di emergenza. *8 ore di squadra stimate.*

- **mar 26 gen — Gruppo e consenso** · 2 ore di squadra
  - **F2-13 · 2 h · Alessandro + Valerio:** Definire numero, età, consenso, criteri di inclusione e eventuale restrizione del gruppo.
- **mer 27 gen — Supporto e incidenti** · 2 ore di squadra
  - **F2-13 · 2 h · Alessandro + Valerio:** Definire canali, tempi di risposta, escalation e gestione degli incidenti.
- **gio 28 gen — Rollback e comunicazione** · 2 ore di squadra
  - **F2-13 · 2 h · Alessandro + Valerio:** Preparare comunicazione, annullamento della distribuzione e procedura di ripristino.
- **ven 29 gen — Revisione con il proprietario** · 1 ora di squadra
  - **F2-13 · 1 h · Alessandro + Valerio:** Verificare i gate: se qualcosa è aperto, il pacchetto resta in attesa e non autorizza utenti reali.
- **sab 30 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 31 gen — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 1 feb — Milestone 5 — pacchetto pilota** · 1 ora di squadra
  - **F2-13 · 1 h · Alessandro + Valerio:** Alessandro e Valerio approvano congiuntamente il pacchetto solo se i prerequisiti sono verificati; altrimenti registrano no-go.

> **M5 · 1 febbraio: gruppo pilota, consenso e procedure di supporto/rollback approvati solo se i prerequisiti sono chiusi.**

### Settimana 6 · mar 2 feb – lun 8 feb

**Sicurezza tra utenti** — Provare che account, RPC e storage non espongano dati altrui. *8 ore di squadra stimate.*

- **mar 2 feb — Preparazione dei test** · 2 ore di squadra
  - **F2-14 · 2 h · Valerio + Assistente:** Preparare due account usa-e-getta e il piano dei test autorizzati.
- **mer 3 feb — PostgREST e RPC** · 2 ore di squadra
  - **F2-14 · 2 h · Valerio + Assistente:** Testare lettura e modifica tra utenti tramite PostgREST e RPC; registrare le evidenze.
- **gio 4 feb — Storage** · 2 ore di squadra
  - **F2-14 · 2 h · Valerio + Assistente:** Verificare che un percorso creato da ricerca non consenta di eliminare il file dell’altro utente.
- **ven 5 feb — Correzioni e ripetizione** · 1 ora di squadra
  - **F2-14 · 1 h · Valerio + Assistente:** Correggere o documentare i problemi e ripetere i test necessari senza dati reali.
- **sab 6 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 7 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 8 feb — Milestone 6 — report sicurezza** · 1 ora di squadra
  - **F2-14 · 1 h · Valerio + Assistente:** Chiudere il report sicurezza e M6; un blocco aperto impedisce il pilota.

> **M6 · 8 febbraio: test negativi con account usa-e-getta documentati; qualsiasi blocco critico impedisce il pilota.**

### Settimana 7 · mar 9 feb – lun 15 feb

**Indicatori e costi** — Preparare misurazioni, budget e possibilità di interrompere. *6 ore di squadra stimate.*

- **mar 9 feb — Indicatori beta** · 1 ora di squadra
  - **F2-15 · 1 h · Alessandro + Valerio:** Definire attivazione, completamento, accuratezza, errori, supporto, costo e conservazione.
- **mer 10 feb — Budget AI** · 1 ora di squadra
  - **F2-15 · 1 h · Alessandro + Valerio:** Definire budget mensile e limite per utente; verificare i costi di riferimento.
- **gio 11 feb — Avvisi e interruttore** · 2 ore di squadra
  - **F2-15 · 2 h · Alessandro + Valerio:** Configurare e testare avvisi e interruttore di emergenza, senza consumare crediti reali.
- **ven 12 feb — Report e scenario di blocco** · 1 ora di squadra
  - **F2-15 · 1 h · Alessandro + Valerio:** Preparare il report e lo scenario di blocco, verificandone le dipendenze.
- **sab 13 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 14 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 15 feb — Milestone 7 — pre-check** · 1 ora di squadra
  - **F2-15 · 1 h · Alessandro + Valerio:** Verificare indicatori, budget e interruttore; lasciare esplicito qualsiasi blocco.

> **M7 · 15 febbraio: indicatori, budget mensile AI, avvisi e interruttore di emergenza verificati o bloccati.**

### Settimana 8 · mar 16 feb – lun 22 feb

**Pilota limitato e decisione** — Decidere con prove: espandere, fermare o ripetere. *10 ore di squadra stimate.*

- **mar 16 feb — Revisione finale dei gate** · 2 ore di squadra
  - **F2-16 · 2 h · Alessandro + Valerio + Assistente:** Rivedere tutte le evidenze, i rischi e i blocchi critici con i tre ruoli.
- **mer 17 feb — Pilota solo se autorizzato** · 2 ore di squadra
  - **F2-16 · 2 h · Alessandro + Valerio:** Se i gate sono chiusi, avviare un pilota limitato; altrimenti fare solo test tecnici e registrare no-go.
- **gio 18 feb — Monitoraggio o consolidamento** · 2 ore di squadra
  - **F2-16 · 2 h · Alessandro + Valerio + Assistente:** Se il pilota è autorizzato, monitorare errori, supporto e costi; altrimenti consolidare le evidenze.
- **ven 19 feb — Decisione operativa** · 2 ore di squadra
  - **F2-16 · 2 h · Alessandro + Valerio:** Decidere espansione, stop o ripetizione del pilota sulla base delle prove.
- **sab 20 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **dom 21 feb — Riposo** · 0 ore: nessuna attività critica programmata.
- **lun 22 feb — Milestone 8 — go/no-go** · 2 ore di squadra
  - **F2-16 · 2 h · Alessandro + Valerio:** Alessandro e Valerio firmano congiuntamente la decisione go/no-go e il piano delle azioni successive; l’assistente allega le evidenze e aggiorna il piano. Nessun avvio con blocco critico.

> **M8 · 22 febbraio: decisione go/no-go firmata da Alessandro e Valerio. Con un blocco critico aperto, nessun utente reale.**

## 7. Otto milestone

| Milestone | Data | Consegna |
|---|---|---|
| M1 | 4 gen 2027 | Backend, accesso, CI e inventario |
| M2 | 11 gen 2027 | AI, privacy, cancellazione e minori |
| M3 | 18 gen 2027 | Funzioni, didattica e backup |
| M4 | 25 gen 2027 | Prove autenticate sull’app |
| M5 | 1 feb 2027 | Pacchetto pilota e supporto |
| M6 | 8 feb 2027 | Sicurezza tra utenti |
| M7 | 15 feb 2027 | Indicatori, budget e interruzione |
| M8 | 22 feb 2027 | Decisione go/no-go |

## 8. Criteri per il confronto AI

- **Minori e sicurezza:** minimizzazione dei dati, moderazione, revisione umana e assenza di dati reali nel campione di prova.
- **Europa e contratti:** endpoint e control plane, DPA, subfornitori, trasferimenti, addestramento e ZDR sono controlli separati.
- **Costi:** misurare token, costo per lezione, tentativi ripetuti e limiti di spesa; un listino non è un costo Erga stimato.
- **Funzionalità:** verificare che il fornitore copra le funzioni necessarie e che il passaggio a un’alternativa non interrompa il prodotto.

## 9. Fonti da verificare prima delle scelte

- [Mistral — inferenza regionale](https://docs.mistral.ai/inference/regional-inference)
- [Mistral — Zero Data Retention](https://docs.mistral.ai/admin/monitor-comply/zero-data-retention)
- [Hetzner — inference API e protezione dati](https://www.hetzner.com/ai/inference-api/)
- [OVHcloud — AI Endpoints](https://www.ovhcloud.com/en/public-cloud/ai-endpoints/)
- [Aleph Alpha — collaborazione con Opper](https://aleph-alpha.com/en/news/aleph-alpha-x-opper/)
- [Garante Privacy — minori](https://www.garanteprivacy.it/temi/minori)

Le fonti descrivono capacità e condizioni dei fornitori, non provano la configurazione online di Erga. La valutazione legale e fiscale richiede professionisti qualificati.

## Allegati

- [`audit-fase1.md`](./audit-fase1.md) — audit e riscontri
- [`checklist-beta.md`](./checklist-beta.md) — checklist delle prove
- [`piano-fase2-8-settimane.csv`](./piano-fase2-8-settimane.csv) — bozza tecnica originale
