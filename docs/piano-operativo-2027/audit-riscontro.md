# Erga — Riscontro dell’audit e piano di verifica

**Data:** 30 dicembre 2026<br>
**Commit locale:** `60005196768699cbb91350c48034fc2db6518f5e`<br>
**Branch:** `arena/999f7e8f-erga-2028`<br>
**Metodo:** lettura del repository, controlli GitHub e ispezioni Supabase in **sola lettura**.<br>
**Natura:** riscontro operativo preliminare, non certificazione di sicurezza, non test autenticato e non consulenza legale/fiscale.

## 1. Come leggere gli stati

| Stato | Significato |
|---|---|
| **OSSERVATO** | Fatto letto nel repository, su GitHub o Supabase in questa sessione. Non implica che sia distribuito correttamente. |
| **CONFERMATO STATICO** | Fatto visibile nel codice locale; non prova il comportamento online. |
| **PARZIALE** | Esiste una base, ma manca una parte della prova. |
| **DA VERIFICARE** | Servono una prova autorizzata o un documento del proprietario. |
| **BLOCCATO** | Impedisce di dichiarare la beta pronta. |
| **NON ESEGUITO** | Non è stato possibile eseguire il test oppure manca l’autorizzazione. |

## 2. Esito sintetico

**La beta non è attualmente autorizzata.** Restano aperti CI, inventario `Materia`, app native, prove di proprietà, privacy/minori, cancellazione/copie di sicurezza, qualità AI, account store, budget e firma congiunta. Le letture in sola lettura non eliminano questi blocchi.

## 3. Controlli osservati

| ID | Stato | Osservazione e limite | Attività collegata |
|---|---|---|---|
| A01 | OSSERVATO | PR GitHub **#152**, titolo “MATERIA — redesign di Erga autenticata”, branch `design/materia`, stato `OPEN`, stato di fusione `CONFLICTING`. Nell’elenco locale/remoto letto non compare un branch `Materia`. | G04, P02 |
| A02 | BLOCCATO | Esecuzione GitHub `52780377419` su `main`, commit `0d9260fb517dbf735b0461421d50cea4b1de85df`: `Install locked dependencies` fallito; TypeScript, Vitest, build e bundle check saltati; `secret-scan` riuscito. Il recupero del log dettagliato è fallito con `EOF`; la causa non è inferita. | G03, T01 |
| A03 | OSSERVATO | `bun` e `node_modules` non sono presenti localmente; zero test locali eseguiti in questa sessione. | G03, T01 |
| A04 | OSSERVATO | Supabase `Erga`, ref `hckdunneusrjrplkftsb`, regione `eu-west-1`, stato `ACTIVE_HEALTHY`; Auth, database, REST e Storage risultano operativi in lettura. | G02, S03 |
| A05 | OSSERVATO | Interrogazione in sola lettura: **35 tabelle base**, **35 con RLS**, **84 policy**, **23 routine publiche**. Il catalogo online va confrontato con le migrazioni. | G02, S01 |
| A06 | OSSERVATO / DA VERIFICARE | Cinque policy `public` con `ALL`: `evaluations`, `focus_sessions`, `planner_settings`, `user_routines`, `user_subjects`. Le condizioni lette contengono `auth.uid()`; serve una prova tra due utenti per escludere accessi indesiderati. | S01, S08, T03 |
| A07 | OSSERVATO / DA VERIFICARE | Sei tabelle senza policy client: `demo_rate_limits`, `email_send_log`, `email_send_state`, `email_unsubscribe_tokens`, `rate_limits`, `suppressed_emails`. Possono essere riservate al server; non è provata un’esposizione. | S01, T03 |
| A08 | OSSERVATO / DA VERIFICARE | Bucket `study-pdfs` privato con limiti di formato/dimensione; `avatars` e `study-images` pubblici senza limiti dichiarati nel bucket. Servono test su letture/caricamenti/cancellazioni. | S02, T03, T04 |
| A09 | OSSERVATO / DA VERIFICARE | Quindici routine `security definer` lette; `search_path` configurato. Permessi e comportamento non sono provati dai metadati. | S01, T03 |
| A10 | OSSERVATO / DA VERIFICARE | `verify_jwt=false` su `push-dispatch`, `check-password-breach`, `handle-email-events`, `preview-transactional-email`, `auth-email-hook`. Serve autenticità e segretezza documentata; non si dichiara una vulnerabilità. | S03, P12, P13, T03 |
| A11 | CONFERMATO STATICO | `CognitiveOnboarding.tsx` chiama `handleSave` durante la visualizzazione quando arriva alla slide di salvataggio: rischio di salvataggi duplicati da correggere con un evento controllato. | P03 |
| A12 | CONFERMATO STATICO / DA VERIFICARE | `cognitive-profile` contiene una lettura e un collegamento del vecchio flusso tramite email e non controlla gli errori restituiti da alcune scritture prima di rispondere `success: true`. Va revisionato e provato; non è una prova di accesso altrui. | P05 |
| A13 | CONFERMATO STATICO | Il pianificatore lato interfaccia usa `buildPlan` locale; `generate-plan` esiste sul server ma non è il flusso principale letto dal client e non legge `cognitive_profiles`. Serve una scelta architetturale documentata. | P06, P07 |
| A14 | CONFERMATO STATICO | `text-to-speech`, `customer-portal` e `get-paddle-price` sono chiamati/riferiti ma non hanno directory equivalente nel repository; `PAYMENTS_ENABLED=false`. `payments-webhook` è citato come assente nei commenti. | P09, P11, S07 |
| A15 | CONFERMATO STATICO | `package.json` non dichiara React Native, Expo o Capacitor come dipendenza diretta e non è presente una configurazione native Android/iOS. La conversione native è un lavoro nuovo. | N01–N07 |
| A16 | PARZIALE | `generate-exercises` contiene validazione e mescolamento; correttezza didattica, opzioni e qualità dei contenuti non sono provati da questo audit. | P09, T02 |
| A17 | PARZIALE | La catena AI ha più fornitori e procedure di recupero; dati nei prompt, costi, nuovi tentativi e privacy vanno mappati. Nessun fornitore è selezionato. | S05, P08, T06 |
| A18 | DA VERIFICARE | `delete-context` e `_shared/ownership.ts` richiedono prove sui percorsi storage e sulla proprietà; copie di sicurezza/ripristino non sono provati. | S02, S04, T04 |
| A19 | DA VERIFICARE | Minori 14–19 anni, consensi, titolare, IVA e accordi scuole richiedono revisione legale/fiscale. Nessun dato reale è stato usato. | S06, R01–R03 |
| A20 | DA VERIFICARE | Nicola gestisce social/marketing; ogni video richiede revisione umana. Approvatore esatto, budget e controlli AI/privacy/minori sono ancora da definire. | R04–R06 |

## 4. Inventario funzioni: locale e online

Il repository contiene **30 directory** sotto `supabase/functions`: `_shared` contiene i moduli condivisi e ci sono **29 endpoint locali**. Supabase elenca **28 funzioni attive**. La differenza è `mcp`, presente localmente ma non nell’elenco online letto.

| Elenco | Funzioni |
|---|---|
| Cognitivo e pianificatore | `cognitive-profile`, `generate-plan` |
| Contenuti/AI | `generate-lessons`, `generate-lessons-demo`, `generate-exercises`, `study-tutor`, `lesson-chat`, `chat`, `interrogazione`, `scientific-gym` |
| Dati/file/ricerca | `user-data`, `user-profile`, `save-event`, `get-lessons`, `upload-pdf`, `extract-pdf`, `extract-lesson-figures`, `delete-context`, `web-search`, `wiki-image` |
| Notifiche/email/accesso | `push-dispatch`, `push-subscribe`, `push-test`, `preview-transactional-email`, `handle-email-events`, `auth-email-hook`, `send-welcome-email`, `check-password-breach` |
| Solo locale da decidere | `mcp` (strumenti MCP per lettura di contesto e lezioni) |

Le 28 funzioni online sono coperte dai pacchetti P05, P07, P08, P09, P11, P12 e P13; `_shared` e `mcp` sono verificati in G04/P11. Le funzioni assenti vanno ripristinate, rimosse o disattivate con decisione approvata: nessuna chiamata rotta deve rimanere.

## 5. Prove ancora necessarie

| Area | Prova richiesta | Autorizzazione e responsabile |
|---|---|---|
| Catalogo online | Confronto tabelle, colonne, policy, RPC, trigger, storage e funzioni con repository | Lettura; Valerio + assistente, G02 |
| RLS/RPC/storage | Due account sintetici e tentativi tra utenti | Solo dopo autorizzazione; Valerio coordina, T03 |
| Email/auth/CSP | Registrazione, recupero, hook email, nome ostile e header | Solo dopo autorizzazione; Valerio, P13/T01 |
| Cancellazione/copie di sicurezza | Account sintetico, file, chat, conservazione e ripristino | Solo dopo autorizzazione; Valerio, S04/T04 |
| AI | Campione anonimo, fonti, errori, nuovi tentativi, costi e dati inviati | Revisione umana; Alessandro + Valerio, P08/T02 |
| App native/store | Build, installazione, percorsi principali, test interni/chiusi | Account solo dopo decisione; Alessandro + Valerio + Nicola, N06–N07/T05 |
| Pilota | Classi, età, consensi, supporto e indicatori | Alessandro + Valerio; nessun dato reale prima dell’autorizzazione |

## 6. Limiti e azioni non eseguite

Non sono stati eseguiti deploy, migrazioni, test autenticati, uso di dati reali o pubblicazioni online. Non sono stati creati account store, pagamenti o fornitori AI. Non è stata modificata alcuna configurazione Supabase. Il dettaglio storico è in `docs/fase1-2026-12-29/audit-fase1.md`; quando i controlli in sola lettura attuali differiscono, vale il riscontro datato qui sopra.

**Conclusione:** il piano definisce il lavoro e le evidenze richieste, ma non trasforma gli stati `DA VERIFICARE` o `BLOCCATO` in controlli superati. La decisione finale resta in T07, con firma congiunta di Alessandro e Valerio.
