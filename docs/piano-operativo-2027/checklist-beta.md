# Erga — Checklist beta e registrazioni delle evidenze

**Periodo:** 01/01/2027 – 28/02/2027<br>
**Beta obiettivo:** 01/03/2027, subordinata al go/no-go<br>
**Regola:** ogni voce ha ID, stato, responsabile, data ed evidenza. Non inserire dati personali, token, segreti o contenuti degli studenti nel repository.

## 1. Stati ammessi

- **PIANIFICATO**: attività non ancora eseguita.
- **PARZIALE**: esiste una parte di prova, ma manca una verifica.
- **DA VERIFICARE**: serve una prova o un documento.
- **BLOCCATO**: manca un’autorizzazione o un prerequisito.
- **VERIFICATO**: evidenza completa e datata, firmata dal responsabile.
- **NO-GO**: un gate critico non è superato.

## 2. Gate go/no-go

| ID gate | Criterio | Responsabile | Scadenza | Evidenza |
|---|---|---|---|---|
| GATE-1 | CI, typecheck, lint, Vitest, build e secret scan verdi sul commit di rilascio | Valerio + assistente | 26/02/2027 | Log CI e identificativo commit/rilascio |
| GATE-2 | Zero problemi critici o di gravità alta; test tra due utenti negati; storage privato protetto | Valerio + assistente | 26/02/2027 | Rapporto autorizzati RLS/RPC/storage |
| GATE-3 | Onboarding, Esagono, pianificatore, lezioni ed esercizi superati su web e native; zero difetti P0/P1 | Alessandro + Valerio | 26/02/2027 | Rapporto test e registro difetti |
| GATE-4 | Campione AI revisionato: 30 lezioni, 30 set esercizi, 10 piani, 10 chat/tutor; soglia approvata | Alessandro + Valerio | 24/02/2027 | Griglia didattica e firme umane |
| GATE-5 | Regole legali, consensi e documenti coerenti; nessun dato reale non autorizzato | Alessandro + Valerio | 25/02/2027 | Registro consensi e documenti approvati |
| GATE-6 | Build Android/iOS installabili; percorsi principali e accessibilità provati | Alessandro + Valerio + Nicola | 26/02/2027 | Rapporto dispositivi/emulatori e build |
| GATE-7 | Almeno 2 classi entro 2–5, elenco studenti/età e consensi completi | Alessandro + Valerio | 25/02/2027 | Elenco approvato e registro consensi |
| GATE-8 | Copie di sicurezza/ripristino, cancellazione, supporto, rollback, budget e interruttore provati | Valerio + Alessandro | 26/02/2027 | Evidenze S04/T04/T06 |
| GATE-9 | Firma congiunta go/no-go entro 27/02; 28/02 solo correzioni e nuovi test | Alessandro + Valerio | 27/02/2027 | Modulo firmato |

**Regola di blocco:** un solo gate critico non verificato = **NO-GO** per la beta del 01/03/2027. La pubblicazione sugli store e ogni deploy richiedono autorizzazioni separate.

## 3. Checklist delle 46 attività

| ID | Attività | Responsabili | Scadenza | Test e criterio | Evidenza | Stato |
|---|---|---|---|---|---|---|
| G01 | Avvio: perimetro, ruoli, capacità e registro decisioni | Alessandro + Valerio + Nicola + assistente | 02/01/2027 | Piano, ruoli e limiti ore approvati; ogni attività ha un responsabile e un’evidenza prevista. | Verbale di avvio, registro decisioni e capacità approvata. | PIANIFICATO — non eseguito |
| G02 | Inventario in sola lettura di Supabase e confronto con il repository | Valerio + assistente | 08/01/2027 | Elenco di 35 tabelle, policy, routine, storage e 28 funzioni online confrontato con il codice; differenza `mcp` locale documentata; nessun dato reale. | Inventario datato e matrice repository/online. | PARZIALE — inventario in sola lettura; confronto finale aperto |
| G03 | CI, lockfile, font, typecheck, test e build | Valerio + assistente | 08/01/2027 | Installazione con lockfile bloccato, typecheck, lint, Vitest, build e secret scan; errori e controlli saltati registrati. | Log CI o locali datati; se `bun` manca, stato NON ESEGUITO. | BLOCCATO — installazione CI fallita; test locali non eseguiti |
| G04 | Verifica branch Materia, PR #152 e inventario native | Alessandro + Valerio + assistente | 05/01/2027 | Nome branch, base di integrazione e stato PR #152 documentati; configurazione native inventariata; nessun cambio branch. | Nota GitHub/repository e inventario dipendenze native. | DA VERIFICARE — branch/PR da riconciliare |
| G05 | Registro evidenze, rischi e criteri go/no-go | Alessandro + Valerio + Nicola + assistente | 26/02/2027 | Ogni attività ha responsabile, date, dipendenze ed evidenza; registro rischi aggiornato. | Registro condiviso senza dati sensibili. | PIANIFICATO — non eseguito |
| S01 | Revisione RLS, policy, permessi e routine `security definer` | Valerio + assistente | 15/01/2027 | Cinque policy `public/ALL` e sei tabelle senza policy client classificati; casi di prova tra due utenti progettati; nessuna modifica online. | Matrice RLS/RPC con stato DA VERIFICARE o BLOCCATO. | DA VERIFICARE — prove tra utenti non autorizzate |
| S02 | Storage, percorsi file e cancellazione del contesto | Valerio + assistente | 15/01/2027 | Controlli di proprietà e `isOwnStoragePath` revisionati; bucket e limiti documentati; file sintetici previsti per i test. | Matrice storage/cancellazione; prova online solo autorizzata. | DA VERIFICARE — prova storage non autorizzata |
| S03 | Accessi, hook email, CSP e confronto versione online | Valerio + assistente | 15/01/2027 | Configurazione documentata senza segreti; endpoint con `verify_jwt=false` classificati; test autenticati ed email subordinati ad autorizzazione. | Checklist auth/email/CSP e differenza online/repository. | DA VERIFICARE — configurazione online da confrontare |
| S04 | Copie di sicurezza, ripristino, cancellazione account e conservazione | Valerio + assistente | 22/01/2027 | RTO/RPO, matrice di cancellazione e procedura di ripristino approvati; prova con account sintetico solo dopo autorizzazione. | Procedura e piano di prova; risultato da registrare. | DA VERIFICARE — copie di sicurezza/ripristino da provare |
| S05 | Confronto fornitori AI, regione, DPA/ZDR, dati e costi | Alessandro + Valerio + assistente | 15/01/2027 | Mistral, Hetzner, OVHcloud e Aleph Alpha/Opper confrontati; nessun fornitore scelto senza approvazione; dati inviati e costi documentati. | Matrice AI e decisione congiunta da firmare. | PIANIFICATO — non eseguito |
| S06 | Minori, consenso, scuole e consulenza legale/fiscale | Alessandro + Valerio + assistente | 22/01/2027 | Regole per 14–19 anni, consenso genitore/tutore, titolare/IVA e ruoli documentati dal professionista; nessun dato reale. | Parere o documenti legali e matrice consenso; costi da approvare. | PIANIFICATO — non eseguito |
| S07 | Decisione Pro/Paddle, “guadagni” e coerenza dei documenti | Alessandro + Valerio + assistente | 29/01/2027 | Perimetro gratuito/a pagamento e soluzione fiscale decisi; pagamenti spenti senza autorizzazione separata; Privacy e Termini allineati alla decisione. | Decisione firmata e bozza documenti coerente. | PIANIFICATO — non eseguito |
| S08 | Piano dei test di sicurezza con due account sintetici | Valerio + assistente | 22/01/2027 | Casi REST, RPC, storage e privilegi tra due utenti definiti; esecuzione autenticata non autorizzata dal piano. | Piano test con autorizzazioni richieste e criteri di blocco. | DA VERIFICARE — piano test da approvare |
| P01 | Decisioni design Materia, personalità, mascotte e significato di “materica” | Alessandro + Valerio + Nicola + assistente | 15/01/2027 | Decisioni firmate; mascotte inclusa o esclusa esplicitamente; significato di “materica” chiarito; nessuna decisione prematura. | Verbale di design e decisione sulla mascotte. | PIANIFICATO — non eseguito |
| P02 | Allineamento frontend Materia, PR e build | Alessandro + Valerio + assistente | 22/01/2027 | Base di integrazione documentata; conflitti risolti solo con approvazione; CI verde o blocco registrato. | PR/commit di integrazione e log CI. | PIANIFICATO — non eseguito |
| P03 | Riscrittura onboarding: età, consenso, nickname e salvataggio una sola volta | Alessandro + Valerio + assistente | 05/02/2027 | Nessun salvataggio duplicato; errori visibili; flusso età/consenso approvato; dati minimizzati nei prompt AI. | Test onboarding e registro salvataggi. | PIANIFICATO — non eseguito |
| P04 | Riscrittura Esagono: 18 domande, punteggi, radar e accessibilità | Alessandro + Valerio + assistente | 29/01/2027 | Sei dimensioni LOG/MEM/FOC/VOC/ANS/APP; risposte mancanti/non valide gestite; test e lettore schermo superati. | Test unitari e prova di accessibilità. | PIANIFICATO — non eseguito |
| P05 | Riscrittura `cognitive-profile` e controllo dell’identità | Valerio + assistente | 05/02/2027 | Solo `auth.uid`; validazione ed errori propagati; vecchio flusso via email verificato; nessun falso successo su errore database. | Test backend e verifica proprietà tra utenti. | PIANIFICATO — non eseguito |
| P06 | Riscrittura del pianificatore: calendario, replan, conflitti, impostazioni e velocità | Alessandro + Valerio + assistente | 19/02/2027 | Test deterministici per scadenze, routine, sonno, eventi oltre mezzanotte, cambio ora, limiti, eventi bloccati, annulla e conflitto di versione. | Suite del pianificatore e casi manuali. | PIANIFICATO — non eseguito |
| P07 | Riscrittura `generate-plan` e integrazione tra pianificatore e profilo | Alessandro + Valerio + assistente | 19/02/2027 | Una sola fonte del pianificatore; profilo come preferenza limitata; nessuna pianificazione affidata solo all’AI; zero conflitti non gestiti. | Test integrazione client/server. | PIANIFICATO — non eseguito |
| P08 | Riscrittura `generate-lessons`, demo e moduli AI/validazione/qualità | Alessandro + Valerio + assistente | 12/02/2027 | Schema, fonti, nuovi tentativi, idempotenza, iniezione di istruzioni, revisione fattuale e costi; campione umano approvato. | Rapporto qualità AI e registro costi. | PIANIFICATO — non eseguito |
| P09 | Riscrittura esercizi, tutor, interrogazione, chat e `scientific-gym` | Alessandro + Valerio + assistente | 19/02/2027 | Correttezza, opzioni, numero esercizi, sicurezza tutor, sintesi vocale e contenuti per minori; nessuna opzione non valida mantenuta in silenzio. | Campione revisionato e test dei flussi. | PIANIFICATO — non eseguito |
| P10 | Fluidità, design adattabile, accessibilità e web su cellulare | Alessandro + Valerio + assistente | 19/02/2027 | Prove 375/768/1024/1440 px, tastiera/focus/touch/movimento ridotto e rete lenta; budget prestazioni documentato. | Rapporto adattabile e accessibilità. | PIANIFICATO — non eseguito |
| P11 | Riscrittura upload, estrazione, ricerca, `get-lessons` e funzioni dati | Valerio + assistente | 12/02/2027 | Formati, dimensioni, proprietà, SSRF, errori e cancellazione provati con file sintetici; `mcp` locale incluso nella decisione. | Test dati/file/ricerca e matrice endpoint. | PIANIFICATO — non eseguito |
| P12 | Riscrittura notifiche push, iscrizione, invio e `push-test` | Valerio + assistente | 19/02/2027 | Autenticità della chiamata automatica, programmazione, cancellazione e assenza di push duplicati provate. | Test push e log senza dati sensibili. | PIANIFICATO — non eseguito |
| P13 | Riscrittura email, hook di accesso, password compromesse e email di benvenuto | Valerio + assistente | 19/02/2027 | Presenza del segreto verificata senza esporlo; iniezione, recupero password ed email provate solo dopo autorizzazione; nessuna email reale dal piano. | Checklist email/auth e risultati autorizzati. | PIANIFICATO — non eseguito |
| N01 | Decisione architettura app native Android/iOS | Alessandro + Valerio + assistente | 08/01/2027 | React Native/Expo o contenitore valutati; scelta approvata; una PWA non conta come app native. | Decisione architettura e matrice strumenti. | PIANIFICATO — non eseguito |
| N02 | Adattamento del design system e delle schermate native | Alessandro + Valerio + Nicola + assistente | 05/02/2027 | Variabili di design e schermate centrali su Android/iOS; accessibilità verificata. | Prototipo/build e checklist UI. | PIANIFICATO — non eseguito |
| N03 | Accesso nativo, API Supabase e gestione di stato/rete | Alessandro + Valerio + assistente | 05/02/2027 | Accesso e uscita, rinnovo della sessione, errori, funzionamento senza connessione e sicurezza token provati su emulatori/dispositivi. | Test native auth/rete. | PIANIFICATO — non eseguito |
| N04 | Percorsi principali native: onboarding, Esagono, pianificatore e lezioni | Alessandro + Valerio + assistente | 12/02/2027 | Percorsi critici superati su entrambe le piattaforme; nessuna dipendenza web nascosta. | Prove native complete. | PIANIFICATO — non eseguito |
| N05 | Notifiche push, collegamenti diretti, funzionamento senza connessione e accessibilità | Valerio + assistente | 19/02/2027 | Permessi push, collegamenti diretti, recupero senza connessione, lettore schermo e area touch superati. | Rapporto native/notifiche/accessibilità. | PIANIFICATO — non eseguito |
| N06 | Decisione account store, pagatore Apple/budget Store e preparazione delle schede store | Alessandro + Valerio + Nicola + assistente | 08/01/2027 | Tipo account, pagatore e budget approvati congiuntamente entro l’8 gennaio; quota/tasse ufficiali registrate; nessun account o pagamento creato dal piano. | Decisione congiunta e bozza delle schede store; account ancora da creare. | PIANIFICATO — decisione congiunta; account non creati |
| N07 | Creazione account, build native e test interni/chiusi sugli store | Alessandro + Valerio + Nicola + assistente | 19/02/2027 | Account creati solo dopo decisione; versioni candidate al rilascio Android/iOS firmate; evidenze test interni/chiusi; pubblicazione separatamente autorizzata. | ID account, build e rapporto test sugli store senza segreti. | PIANIFICATO — non eseguito |
| R01 | Contatto scuole e accordi per il pilota | Alessandro + assistente | 01/02/2027 | Registro contatti scuole; obiettivo 2–5 classi e referenti documentati; nessun dato degli studenti raccolto senza base approvata. | Registro scuole e accordi. | PIANIFICATO — non eseguito |
| R02 | Elenco classi, studenti ed età del pilota | Alessandro + assistente | 15/02/2027 | 2–5 classi, numero esatto studenti ed età 14–19 registrati; elenco approvato da Alessandro e Valerio. | Elenco approvato, senza dati sensibili nel repository. | PIANIFICATO — non eseguito |
| R03 | Consensi, privacy, supporto e procedura per gli incidenti | Alessandro + Valerio + assistente | 25/02/2027 | Consenso completo per ogni partecipante entro il 25/02; percorso scuola/genitore/tutore e revoca provati; nessun dato reale prima dell’autorizzazione. | Registro consensi e procedura incidenti. | PIANIFICATO — numero studenti e consensi da confermare |
| R04 | Account social, piano marketing, budget strumenti/AI e approvazioni | Alessandro + Valerio + Nicola + assistente | 15/01/2027 | Account Nicola e matrice approvazioni documentati; regole AI/privacy/minori e budget definiti; nessuna pubblicazione remota senza approvazioni S05/S06. | Piano marketing e matrice approvazioni. | PIANIFICATO — non eseguito |
| R05 | Produzione video Nicola: obiettivo 1–5 al giorno con AI | Alessandro + Nicola + assistente | 26/02/2027 | Bozze in lotti; ogni video approvato da una persona; volume adattato alla revisione; nessun dato/immagine di minori senza consenso. | Registro bozze, approvazioni e pubblicazioni autorizzate. | PIANIFICATO — non eseguito |
| R06 | Supporto pilota, comunicazioni e gestione incidenti | Valerio + Nicola + assistente | 26/02/2027 | Orari supporto, segnalazione al responsabile, rollback e comunicazioni incidenti provati; nessuna pubblicazione pubblica non autorizzata. | Procedure supporto e simulazione incidente. | PIANIFICATO — non eseguito |
| T01 | CI completa e regressioni continue | Valerio + assistente | 26/02/2027 | Installazione, typecheck, lint, Vitest, build e secret scan verdi; ogni fallimento blocca il rilascio; prova finale dopo tutte le versioni candidate al rilascio. | Log CI e identificativo commit/rilascio. | PIANIFICATO — non eseguito |
| T02 | Qualità didattica e revisione umana AI | Alessandro + Valerio + assistente | 24/02/2027 | Campione proposto: 30 lezioni, 30 set esercizi, 10 piani e 10 chat/tutor; zero errori critici e soglia accuratezza approvata. | Griglia didattica, campione anonimo e firme umane. | PIANIFICATO — non eseguito |
| T03 | Prove autenticate con casi negativi tra utenti, RPC e storage | Valerio + assistente | 19/02/2027 | Solo dopo autorizzazione esplicita: due utenti sintetici; tutti i tentativi tra utenti negati; zero problemi critici o di gravità alta aperti. | Rapporto test negativo e autorizzazioni; non eseguito dal piano. | BLOCCATO — autorizzazione separata richiesta |
| T04 | Nuovi test su cancellazione, copie di sicurezza, storage e conservazione | Valerio + assistente | 26/02/2027 | Account sintetico eliminato senza residui accessibili; ripristino e conservazione con evidenze approvate. | Rapporto cancellazione/ripristino con RTO/RPO. | BLOCCATO — prova con account sintetico da autorizzare |
| T05 | Test dispositivi nativi e store: test interni e chiusi | Alessandro + Valerio + Nicola + assistente | 26/02/2027 | Installazione/aggiornamento e percorsi principali Android+iOS; evidenze dei test sugli store; nessun rilascio pubblico implicito. | Rapporto dispositivi/emulatori e test sugli store. | PIANIFICATO — non eseguito |
| T06 | Indicatori, budget AI/Store, avvisi e interruttore | Alessandro + Valerio + Nicola + assistente | 19/02/2027 | Metriche, soglie, budget, avvisi e interruttore di emergenza provati; approvazione congiunta registrata. | Cruscotto/budget e prova interruttore. | PIANIFICATO — non eseguito |
| T07 | Go/no-go finale, firma congiunta e margine 28 febbraio | Alessandro + Valerio + assistente | 28/02/2027 | Alessandro e Valerio firmano entro il 27/02; 28/02 solo correzioni e nuovi test; qualsiasi blocco critico = no-go per il 01/03. | Modulo go/no-go firmato e registro evidenze. | DA VERIFICARE — firma congiunta richiesta |

## 4. Registro video di Nicola

Obiettivo: **1–5 video al giorno**, anche con AI. L’obiettivo non elimina la revisione umana. Per ogni bozza registrare:

| ID video/data | Bozza e fornitore AI | Revisore umano | Controlli AI/privacy/minori/licenze | Decisione | Data pubblicazione autorizzata |
|---|---|---|---|---|---|
| ____________________ | ____________________ | ____________________ | ____________________ | APPROVATO / RESPINTO | ____________________ |

Nessun video con dati o immagini di studenti viene pubblicato senza consenso. Se la revisione non regge il volume, si riduce o si ferma la produzione; non si salta il controllo.

## 5. Registro pilota e consensi

| Voce | Obiettivo/data | Stato | Evidenza |
|---|---|---|---|
| Scuole contattate | entro 01/02/2027 | PIANIFICATO | Registro scuole, senza dati studente |
| Classi e studenti | 2–5 classi; elenco entro 15/02/2027 | DA VERIFICARE | Numero esatto classi/studenti ed età 14–19 |
| Consensi | entro 25/02/2027 | DA VERIFICARE | Consenso per partecipante, revoca e base giuridica approvata |
| Supporto/incidente | procedura pronta entro 26/02/2027 | PIANIFICATO | Canali, tempi, segnalazione al responsabile e rollback |
| Dati reali | nessun uso prima dell’autorizzazione | BLOCCATO | Autorizzazione separata del proprietario |

## 6. Autorizzazioni separate da richiedere

- [ ] Deploy o migrazione: proprietario, ambiente, commit, copie di sicurezza e piano di rollback.
- [ ] Test autenticati con due account sintetici: Valerio coordina l’esecuzione.
- [ ] Uso di dati reali o di account scuole/studenti: base giuridica e consenso.
- [ ] Creazione account Apple/Google e pagamento: firma congiunta Alessandro + Valerio.
- [ ] Pubblicazione remota, store o video: approvazione specifica e revisione umana.

## 7. Modulo di evidenze

```text
ID attività/gate: ____________________
Stato: PIANIFICATO / PARZIALE / DA VERIFICARE / BLOCCATO / VERIFICATO / NO-GO
Responsabile: ____________________
Data esecuzione: ____________________
Commit/ambiente: ____________________
Evidenza (link o nome file, senza segreti): ____________________
Limiti e problemi aperti: ____________________
Approvazione, se richiesta: ____________________
```

## 8. Firma finale go/no-go

| Decisione | Data | Alessandro | Valerio | Condizioni/azioni |
|---|---|---|---|---|
| GO / NO-GO | ____ / ____ / 2027 | Firma: __________ | Firma: __________ | ____________________ |

Il 28 febbraio è riservato solo a correzioni, nuovi test ed evidenze. Un nuovo blocco critico dopo la firma richiede una nuova decisione congiunta; non si sposta la scadenza.
