# Handoff di sessione — 26 dicembre 2026

> **Non confondere con `HANDOFF.md`** (nella stessa cartella): quello è la guida tecnica storica del progetto (1066 righe). Questo file riassume **una sola sessione di lavoro** e termina con il **compito da svolgere subito**: eliminare del tutto il limite delle 5 lezioni (sezione 9).
>
> Leggi prima, in quest'ordine: `AGENTS.md` → `CLAUDE.md` → questo file. `PRODUCT.md` e `DESIGN.md` solo se tocchi decisioni di prodotto o visive.

---

## 0. Come lavorare con questo utente (regole permanenti)

- **Rivolgiti all'utente in italiano, dandogli del "tu"** (mai "Lei"). Italiano semplice: cosa cambia, perché, cosa vede l'utente, cosa deve fare.
- **L'utente lavora da smartphone, senza PC.** Per le azioni sul suo computer ha usato Termux (proot-distro Debian). Non proporre passaggi che richiedono un PC se esiste un'alternativa.
- **Mai chiedere o far incollare segreti/token in chat.** I segreti delle Edge Function si impostano dalla dashboard Supabase. (Per il deploy da Termux l'utente aveva creato un token di accesso Supabase: **non è confermato che l'abbia revocato** — ricordaglielo.)
- **Lovable è escluso** come metodo di pubblicazione (dopo la migrazione a Supabase diretto, passare da Lovable azzera gli `user_id`). Non proporre mai di incollare prompt in Lovable.
- **Ogni deploy di Edge Function e ogni migrazione è un'azione di produzione su un sistema condiviso: spiega cosa farai e ottieni il "sì" esplicito dell'utente prima di eseguirla** (regola di `AGENTS.md` §1 e `CLAUDE.md`). Dopo il deploy, committa e pusha il sorgente corrispondente, e verifica il codice live contro il repo.
- **Non aprire una PR se l'utente non la chiede.** Nel corso della sessione le ha chieste esplicitamente (#162–#165). Branch di lavoro assegnato: `claude/blissful-ride-uls5zi`. Non pushare su altri rami.
- **Non dichiarare "online" una modifica finché non è davvero pubblicata e verificata.** Distingui sempre *«unito in main»* da *«in produzione»*.
- Messaggi di commit: terminano con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` e `Claude-Session: <url della sessione>`. Descrizioni PR: terminano con `🤖 Generated with [Claude Code](https://claude.com/claude-code)` + url della sessione. **Nessun identificativo di modello** nei commit/PR/codice. Non usare l'email dell'utente in richieste a servizi esterni.
- Progetto Supabase: ref `hckdunneusrjrplkftsb` (org `Erga`). Repo: `Carellix17/erga-2028`. Package manager: bun (anche npm funziona).

---

## 1. Cosa è stato fatto in questa sessione (cronologia)

### Fase 1 — Rate limiting (PR #162, unita)
Richiesta: «trova tutti gli endpoint che possono essere chiamati centinaia o migliaia di volte al minuto; aggiungi il rate-limiting più opportuno».
- Nuovo helper `supabase/functions/_shared/rateLimit.ts` (`checkRateLimit`, `rateLimitResponse`, `hashIp`), tabella + funzione Postgres `rate_limits` / `check_rate_limit` (migrazione `20261225120000_generic_rate_limiting.sql`). **Fail-open**: se il controllo stesso fallisce la richiesta passa.
- Soglie per minuto scelte in base al costo reale (AI/esterne basse, letture/scritture semplici alte). Esempio: `save-event` 90/min per utente.
- Applicato a circa 30 funzioni. Migrazione e Edge Function distribuite in produzione dopo il "sì" dell'utente.

### Fase 2 — Audit delle 25 funzioni distribuite da un subagent
- Il subagent aveva distribuito funzioni ricostruendole a mano: trovato e corretto un **vero drift logico** in `chat` (una regex con uno spazio in più); ridistribuita (`chat` v6) dopo il "sì" dell'utente.
- Drift **solo cosmetici lasciati com'erano** (mai ridistribuiti): separatore `═` 38 vs 40 in `cognitive.ts` di lesson-chat/study-tutor; «Di'» vs «Dì» in scientific-gym (e equivalenti mistral/scientificGym).

### Fase 3 — Autorizzazione a livello di oggetto (PR #163, unita; commit `ef908e9`)
Richiesta (testuale, inglese): *«Review every endpoint and server action that reads, updates, or deletes a record. Add server-side object-level authorization so the authenticated user can access only records they own or are explicitly permitted to access. Do not trust IDs, user IDs, roles, or ownership values supplied by the client. Use the authenticated session as the source of identity. Add negative tests using two separate user accounts to prove cross-account access is denied. Do not weaken existing functionality.»*

Perché serve: le Edge Function usano la **chiave di servizio → l'RLS di Postgres non le protegge**. Ogni record raggiunto tramite un id che arriva dal client va verificato contro l'identità del token (`validateAuth`), mai contro campi del body.

Cosa è stato fatto:
- Nuovo `supabase/functions/_shared/ownership.ts`: `isUuid`, `ownerIds(userId, userEmail)` (uuid + email per i dati storici), `ownedIds`, `ownsRecord`, `isOwnStoragePath`, e l'opzione `{ uuidOwners: true }` (vedi errore §3.1).
- `save-event`: i riferimenti `context_id` / `evaluation_id` devono essere dell'utente (403 «Riferimento non autorizzato»); `delete` valida che `events` sia un array di stringhe.
- `push-subscribe`: se l'endpoint appartiene già a un altro utente con chiavi diverse → 403.
- `generate-exercises`: `ownsRecord(study_contexts)` sempre (404 «Percorso non trovato»); query lezioni con `.eq("context_id", contextId)`.
- `get-lessons`: `updateProgress`, `markLessonComplete`, `saveFinalTest` richiedono di possedere il `contextId` (404).
- `generate-lessons`: ricerca contesto del test finale limitata ai proprietari; `generateLesson` rifiuta lezioni "piantate" in un contesto non proprio.
- `extract-pdf`: `isOwnStoragePath`, update con `.eq("user_id", userId)`. `delete-context`: update finale limitato al proprietario.
- Strumenti MCP dell'app (`src/lib/mcp/tools/*`, helper `_client.ts`): filtrano per `user_id` preso dal token. **La funzione `mcp` NON è live su Supabase e non è mai stata distribuita.**
- **Test a due utenti** (Alice/Bob) in `src/test/authz/` (`ownership`, `dataEndpoints`, `aiEndpoints`, `mcpTools`): 82 test. Eseguono gli **handler reali** delle funzioni in vitest contro un database in memoria (`fakeDb.ts`); gli import Deno/esm.sh sono sostituiti da stub via alias in `vitest.config.ts`. Il `fakeDb` simula la tipizzazione uuid delle colonne.
- Corretti 8 test preesistenti rimasti rossi dopo la PR del rate limiting (`generateRejectedPlan`, `extractUnsuitableMaterial`).
- `CLAUDE.md`: aggiunta la sezione «Object-level authorization (Edge Functions)».

Nota di processo: l'utente aveva unito #162 subito dopo l'apertura, quindi il commit di autorizzazione non era dentro quella PR → ho aperto **#163** (nessuna riscrittura di storia).

### Fase 4 — Deploy delle funzioni
Distribuite dopo il "sì" dell'utente; ogni deploy verificato scaricando il codice live e confrontandolo con il repo.
`generate-lessons` (22 file) è stata distribuita **dall'utente stesso da Termux** con la CLI Supabase (`--use-api`), poi io ho verificato i 22 file identici al repo.

### Fase 5 — Regressione introdotta da me in `save-event` (PR #164, unita) — vedi §3.1
Scoperta durante i controlli di sola lettura della migrazione RLS; corretta e ridistribuita come `save-event` v8 dopo il "sì" dell'utente.

### Fase 6 — Funzioni mai distribuite rimosse (PR #165, unita)
`customer-portal`, `get-paddle-price`, `payments-webhook`, `text-to-speech` e `_shared/paddle.ts` erano nel repo ma **mai distribuite** su Supabase dopo la migrazione da Lovable Cloud. L'utente ha deciso di cestinarle e di annotarlo. Fatto: file rimossi (ultimo commit che le contiene: **`3801dc5`**), nota in `CLAUDE.md` («Backlog: discussed, deliberately deferred»), test `customer-portal` e stub Paddle rimossi.

### Fase 7 — Pulsanti di abbonamento nascosti (stessa PR #165)
Nuovo interruttore **`PAYMENTS_ENABLED = false`** in `src/lib/paymentsAvailability.ts`. Nasconde «Passa a Pro» e «Gestisci abbonamento» in `SettingsPlanCard` e `SubscriptionSheet` e il banner sandbox `PaymentTestModeBanner`. Test in `src/test/paymentsAvailability.test.tsx` e `settingsPlanCard.test.tsx` (stato spento e acceso). Conseguenza: **gli utenti Free non hanno più alcun modo per passare a Pro** (Pro = `user_profiles.is_beta_tester = true` oppure abbonamento attivo, vedi `user_is_pro`).

### Stato di produzione a fine sessione (Supabase)
| Funzione | Versione live | Note |
|---|---|---|
| save-event | **v8** | con fix uuid delle valutazioni; identica al repo |
| get-lessons | v7 | identica al repo (contiene ancora il limite delle 5 lezioni — da rimuovere, §9) |
| push-subscribe | v6 | |
| delete-context | v7 | |
| extract-pdf | v6 | solo riga vuota finale diversa |
| generate-exercises | v6 | |
| chat | v6 | regex corretta |
| generate-lessons | v17 | distribuita dall'utente; 22 file verificati |

PR: #162, #163, #164, #165 tutte **unite in `main`**. Ultimo commit di `main` a fine sessione: merge `394a9b3` (#165). Il repo coincide con la produzione.

---

## 2. Metodo di deploy e verifica (da riusare)

1. `mcp__Supabase__deploy_edge_function` **sostituisce l'intera funzione**: serve la chiusura completa dei file in una sola chiamata (entrypoint `index.ts`; i file condivisi come `../_shared/x.ts`). Invia i file del repo **verbatim**.
2. **Mai ricostruire/ritrascrivere a mano** una funzione: è così che il subagent ha introdotto i drift. Pipeline obbligatoria: scarica i file live con `get_edge_function` → confronta con il repo (risultati >50 KB vengono salvati su disco: confrontali con script Python/`cmp`; quelli piccoli arrivano inline) → distribuisci → riscarica e riconfronta.
3. Smoke test dopo il deploy con la chiave anon pubblica (ottenibile con `get_publishable_keys`): una chiamata senza sessione valida deve dare **401 `{"error":"Unauthorized"}`** (la funzione parte). Non puoi testare con un utente vero: dillo all'utente.
4. Dopo il deploy: commit/push del sorgente sul ramo assegnato; PR solo se richiesta.
5. `supabase/config.toml` ha `verify_jwt` solo per: auth-email-hook(false), preview-transactional-email(false), send-welcome-email(true), push-dispatch(false).

---

## 3. Errori commessi e ostacoli incontrati

### 3.1 Regressione nel mio fix di `save-event` (la più importante)
- **Cosa è successo:** `ownedIds(..., "evaluations", ids, owners)` interrogava `.in("user_id", [uuid, email])`. **`evaluations.user_id` è di tipo uuid** (come `user_age_checks.user_id`; quasi tutte le altre tabelle hanno `user_id` text). Passare un'email a una colonna uuid fa fallire l'intera query con Postgres **22P02**; l'helper leggeva l'errore come «non è tuo» → **ogni `add`/`applyChanges` con `evaluation_id` dava 403**. Il Piano (PianoView, SlotDoneMenu) invia `evaluation_id` per le sessioni di studio generate → il Piano non poteva più salvarle. Era in produzione come `save-event` v7.
- **Come l'ho scoperta:** per caso, con una query di sola lettura sul DB reale durante i controlli per la migrazione RLS (riprodotto 22P02).
- **Fix:** opzione `uuidOwners` in `ownership.ts` (scarta gli identificatori non-uuid), `fakeDb.ts` ora emula la tipizzazione uuid (colonne `id, context_id, evaluation_id, lesson_id` + `evaluations.user_id`; valore non-uuid in `eq/neq/in` → errore 22P02), test di regressione («il Piano salva sessioni legate a una valutazione propria (add e applyChanges), anche con un'email nel token»; senza il fix 2 test falliscono).
- **Lezione:** ogni nuovo controllo di proprietà su una tabella deve verificare **prima il tipo della colonna `user_id`** (`information_schema.columns`) e avere un test con un token che contiene un'email. I test iniziali non lo avevano colto perché il database finto non simulava i tipi.
- L'utente è stato informato chiaramente; fix distribuito solo dopo il suo "sì".

### 3.2 Altri errori/ostacoli
- **Subagent con funzioni degradate** (`generate-lessons`): ripristinate incrementalmente; `subjects/humanities/art/languages` ripristinati (19410/21063/11505/14514 byte). Origine del metodo «mai a mano».
- **Test vacuo:** `expectNoOutboundCall` all'inizio non verificava nulla (nessuna chiave AI nell'ambiente di test). Aggiunta una chiave Gemini finta (`ERGA_GEMINI_KEY_APRIL`) e `fetchBodies` per intercettare le chiamate.
- **Test che non fallivano sul codice vecchio** (catena della lezione "piantata"): aggiunto un lock `moduleGeneration` scaduto sul contesto di Alice, così il vecchio codice lo modifica e il test fallisce prima del fix.
- **PR #162 unita prima del commit di autorizzazione** → aperta #163.
- **Deploy da Termux:** guidato passo passo (proot-distro Debian, binario `supabase_linux_arm64`, `--use-api`); riuscito.
- **Regressione `get-lessons` su demo (scelta consapevole):** scrivere il progresso su un contesto *demo di un altro utente* ora è rifiutato (404). Giudicato non raggiungibile dall'app (i non proprietari non possono elencare/aprire quei contesti). Nel DB esiste **1 riga storica** di `lesson_progress` che punta a un contesto demo altrui. Tenuto severo; l'utente è stato informato.
- **Test rosso preesistente, non causato da noi:** `src/test/appShellDesignSystem` (manca `@fontsource/geist`) — rosso anche su `main` pulito. A fine sessione: **1206/1207 test passano**. `npm run typecheck`, eslint e `vite build` ok.
- **Rete:** l'ambiente permette solo certi host (github, npm, `*.supabase.co`…). Molti server MCP dei plugin non si collegano (403 dal proxy): irrilevante per questo lavoro.

---

## 4. Concetti tecnici da conoscere

- **Identità legacy:** alcune righe storiche sono intestate all'**email** invece che all'uuid. `ownerIds(userId, userEmail)` restituisce `[uuid, email]`; per le colonne uuid usa `{ uuidOwners: true }`.
- **Tipi `user_id`:** text quasi ovunque; **uuid** solo in `evaluations` e `user_age_checks`. `study_contexts.id`, `context_id`, `evaluation_id`, `lesson_id` sono uuid.
- **RLS:** tutte le tabelle `public` hanno RLS attivo; le policy INSERT controllano solo `user_id = auth.uid()::text`; le UPDATE hanno solo `USING` (nessun `WITH CHECK`) → i riferimenti (`context_id`, `evaluation_id`) **non sono validati dal DB**. Nessuna policy live cita `is_demo`.
- **Test harness:** `src/test/authz/` (`harness.ts`: `newScenario`, `seedUser`, `snapshotOf`, `expectDenied`, `rowsOf`; `fakeDb.ts`; `stubs/*`; alias in `vitest.config.ts`).
- **Regole dei file di istruzioni** (`AGENTS.md` / `CLAUDE.md`): `EdgeFetchError` deve conservare lo `status` HTTP; le letture/prefetch delle lezioni non devono ritentare né lanciare gli errori di accesso nel boundary di pagina; si persistono nella cache solo query `["lessons", …]` con `status === "success"` (`shouldPersistLessonQuery`).
- **Frontend dei pagamenti:** `src/lib/paddle.ts` e relativi hook esistono ancora nel codice (chiamano funzioni non esistenti) ma sono nascosti da `PAYMENTS_ENABLED`.
- **`InterrogazioneView`** chiama `text-to-speech` (inesistente): errore catturato, la voce semplicemente non parte, nessun errore visibile.

---

## 5. Cosa resta da fare (oltre al compito della sezione 9)

1. **Giro di prova con un account vero** (non eseguibile da un agente): Piano (genera/sposta una sessione collegata a una verifica → deve salvarsi), progresso/completamento lezioni, esercizi, notifiche push, eliminazione di un percorso. È l'unico controllo mancante dopo la regressione di `save-event`. Offrire all'utente l'elenco passo-passo.
2. **Pubblicazione del frontend:** *non è mai emerso in questa sessione come l'utente pubblichi il frontend da `main`* (Lovable è escluso). Chiederglielo. Finché il frontend non è ripubblicato, i pulsanti di abbonamento (PR #165) e ogni modifica client della sezione 9 non sono visibili agli utenti.
3. **Migrazione RLS — IN PAUSA** (decisione dell'utente rimandata; il mio consiglio: non farla ora). Idea: aggiungere `WITH CHECK` di proprietà su INSERT **e UPDATE** per `mini_lessons`, `lesson_figures`, `exercise_jobs`, `lesson_progress` (`context_id IS NULL OR EXISTS (select 1 from study_contexts c where c.id = context_id and c.user_id = auth.uid()::text)`) e per `study_events` anche `evaluation_id` contro `evaluations.user_id = auth.uid()` (uuid, **senza cast a text**). Rischio: righe storiche intestate a email fallirebbero il check. Valore basso (difesa in profondità: nessuna policy pubblica sui demo). Se ripresa: rieseguire i controlli (query `evaluation_id` con cast `e.user_id::text = se.user_id`; conteggio di `study_contexts` con `user_id` email), scrivere il file in `supabase/migrations`, provarlo in una transazione annullata con due utenti simulati, salvare le policy precedenti per il rollback, e chiedere il "sì" esplicito prima di `apply_migration`. Dati rilevati: 27 profili, 75 contesti, 1 abbonamento attivo, 10 contesti demo; `exercise_jobs`: 6 righe con contesto inesistente (0 altrui); `lesson_progress`: 23 ok + 1 su demo altrui; `mini_lessons` 1672 ok; `lesson_figures` 164 ok.
4. **Pagamenti/Paddle/voce:** quando verranno costruiti davvero (DB + frontend): ripristinare dal commit `3801dc5`, parlare direttamente con l'API Paddle (o decidere esplicitamente di tenere il gateway Lovable), distribuire `payments-webhook` con `verify_jwt = false` (+ voce in `config.toml`), segreti dalla dashboard, `text-to-speech` con `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION`; poi `PAYMENTS_ENABLED = true`. Dettagli in `CLAUDE.md`.
5. **Funzione `mcp`:** mai distribuita; il sorgente `supabase/functions/mcp/index.ts` è rigenerato da `vite build` (plugin). Decidere con l'utente se distribuirla.
6. **Drift cosmetici** (separatore `═`, «Di'»/«Dì») mai ridistribuiti: bassa priorità.
7. **Promemoria all'utente:** revocare il token Supabase creato per Termux.
8. **Backlog di prodotto già in `CLAUDE.md`:** figure/grafici oltre il PDF, audio come materiale di studio.

---

## 6. Test e comandi utili

```bash
npm run typecheck                         # tsc app + node
npx eslint <file…>
npx vitest run src/test/authz --silent    # suite di autorizzazione (82 test)
npx vitest run                            # intera suite (atteso: solo appShellDesignSystem rosso)
npx vite build                            # rigenera anche supabase/functions/mcp/index.ts
```

---

## 7. Mappa dei file toccati in questa sessione (riferimento rapido)
`supabase/functions/_shared/{rateLimit,ownership}.ts` · `supabase/functions/{save-event,get-lessons,generate-lessons,generate-exercises,push-subscribe,extract-pdf,delete-context}/index.ts` · `src/lib/mcp/tools/*` · `src/lib/paymentsAvailability.ts` · `src/components/{settings/SettingsPlanCard,subscription/SubscriptionSheet,PaymentTestModeBanner}.tsx` · `src/test/authz/*` · `vitest.config.ts` · `CLAUDE.md`.

---

## 8. Contesto sui limiti del piano Free (stato attuale, verificato)

| Limite | Dove è applicato | Stato |
|---|---|---|
| **5 lezioni per corso** (da leggere) | **solo** `supabase/functions/get-lessons/index.ts` righe ~104-111 (`action === "getLesson"`: se `lessonIndex >= 5` e `rpc("user_is_pro")` è falso → 402 `FREE_LESSON_LIMIT:`) | **ATTIVO — da eliminare (§9)** |
| 10 corsi in 7 giorni | trigger Postgres `enforce_free_course_limit_trg` su `study_contexts` (BEFORE INSERT; esenta demo e Pro; errore `FREE_COURSE_LIMIT`) | attivo — **l'utente non ha chiesto di toccarlo** |
| 5 generazioni «per la beta» | `generate-lessons` (`FREE_GENERATION_LIMIT = 5`, `LIMIT_REACHED_MESSAGE`) e `get-lessons` `getUsage` | **già DISATTIVATO** da `BETA_LIMIT_ENABLED = false` (codice morto) |

Verificato nel DB: **nessun trigger** su `mini_lessons`, `lesson_progress`, `study_contexts` (a parte quello dei 10 corsi) e nessuna funzione `public` applica il limite delle 5 lezioni. (Una query su `pg_proc` per cercare altre funzioni è fallita per un errore SQL e non è stata ripetuta: ripetila con `select proname from pg_proc where prosrc ilike '%FREE_LESSON%'` e controlla anche `pg_policies` per riferimenti a `lesson_order`.)

---

## 9. COMPITO DA SVOLGERE SUBITO: eliminare completamente il limite delle 5 lezioni

**Richiesta dell'utente:** eliminare del tutto, dall'app, il limite delle 5 lezioni (piano Free). Dopo la modifica un utente Free deve poter aprire **tutte** le lezioni di ogni corso.

**Fuori perimetro (non toccare senza chiedere):** il limite di 10 corsi a settimana (trigger DB), i pagamenti, l'interruttore `PAYMENTS_ENABLED`.

### 9.1 Server (produzione, serve il "sì" dell'utente)
- **`supabase/functions/get-lessons/index.ts` ~104-111:** eliminare l'intero blocco `// Piano Free: solo le prime 5 lezioni…` (controllo `Number(lessonIndex) >= 5`, chiamata `rpc("user_is_pro")`, `errorResponse("FREE_LESSON_LIMIT…", 402)`). **Non toccare** gli altri controlli (rate limit, `validateAuth`, `ownsRecord` sul `contextId`, filtro `.eq("user_id", userId)`): sono l'autorizzazione appena aggiunta.
- **Ridistribuire `get-lessons`** (live: v7) con la pipeline della §2: scarica il live → verifica che sia identico al repo *prima* della modifica → modifica → deploy (chiedi il "sì") → riscarica e confronta → smoke test (401 senza sessione) → commit/push.
- Eseguire le due verifiche DB della §8 (nessun'altra applicazione del limite).

### 9.2 Client
- **`src/hooks/useLessons.ts`:** rimuovere `isFreeLessonLimit` e il suo uso in `retryLessonQuery`. **Mantenere** il resto: `retryLessonQuery` deve continuare a non ritentare gli errori 4xx di `EdgeFetchError`, e `EdgeFetchError` deve conservare lo `status` (regola di `AGENTS.md`).
- **`src/components/studio/FullscreenLesson.tsx` ~999-1018:** rimuovere `proRequired`, l'icona `Lock` collegata, il ramo `t("lesson.freeLimit")` e il pulsante «Vedi il piano» (`t("lesson.viewPlan")`, link a `/app/impostazioni/account`). Lascia intatti caricamento, errore generico e pulsante «Riprova». Controlla se `Lock` resta usato altrove nel file prima di togliere l'import.
- **`src/visual-preview/mocks/lessons.ts` riga ~69:** `export const isFreeLessonLimit = () => false;` — va rimosso (il mock deve restare coerente con il modulo reale; `vite.visual.config.ts` lo usa).
- **i18n** (`src/i18n/locales/it.json` e `en.json`, entrambe riga ~727): rimuovere `lesson.freeLimit` e, se non più usata, `lesson.viewPlan` — **in entrambi i file** (devono restare allineati).
- **`src/components/subscription/SubscriptionSheet.tsx`** righe ~98 e ~188: i testi dicono «fino a 10 corsi a settimana e 5 lezioni per corso» → riformulare lasciando solo il limite dei 10 corsi a settimana (es. «Sei sul piano Free: fino a 10 corsi a settimana.», «Corsi illimitati. Con Free: 10 corsi a settimana.»). Il testo del piano Pro («corsi e lezioni illimitati») va riletto per coerenza.
- **`src/hooks/useGenerationUsage.ts` ~45-46:** `FREE_LIMIT_MESSAGE` («limite di 5 lezioni gratuite per la beta…») è usato da `StudioView.tsx` (~1019, ~1251, prop `freeLimitMessage`), `PathHero.tsx` (~88, 213, 503-506) e `UploadSheet.tsx`. Oggi non appare mai perché il limite beta è spento (`BETA_LIMIT_ENABLED = false`), ma contiene lo stesso numero 5. Rimuovere il messaggio e il ramo `generationBlocked && freeLimitMessage` che lo mostra **se** `generationBlocked` non serve ad altro; valuta con attenzione che non cambi il comportamento di `useGenerationUsage`.
- **NON rimuovere** il lucchetto di `src/components/studio/ModulePath.tsx` (~195-199: `isLocked = !lesson.is_generated && globalIndex > currentIndex`) né quello di `ModulesOverview.tsx`: riguardano la **sequenza di avanzamento/generazione**, non il piano. Allo stesso modo non toccare `Lock` in `PlanSlot`/`DemoFlow`.

### 9.3 Codice morto del limite «beta» in `generate-lessons` — da decidere con l'utente
`generate-lessons/index.ts` contiene `FREE_GENERATION_LIMIT = 5`, `LIMIT_REACHED_MESSAGE` e quattro controlli dietro `BETA_LIMIT_ENABLED = false` (righe ~26-36, 627, 733, 772, 1228, 1304); `get-lessons` ha `BETA_LIMIT_ENABLED = false` (~336) e `unlimited: !BETA_LIMIT_ENABLED` (~348). **Sono inerti** (nulla viene bloccato). «Eliminare completamente» potrebbe includerli, ma ridistribuire `generate-lessons` (22 file) è **rischioso** (è la funzione già degradata una volta dal subagent). **Raccomandazione:** rimuovere questo codice morto da `get-lessons` (che comunque va ridistribuita) e, per `generate-lessons`, chiedere all'utente se vale il rischio; se sì, usare la pipeline della §2 con verifica file-per-file prima e dopo. Se no, lasciare com'è e annotarlo.

### 9.4 Test
- **`src/test/lessonAccess.test.tsx`** (5 test, descrive il limite; il messaggio `denied = "FREE_LESSON_LIMIT: …"`): riscrivere. I test sul limite («prime cinque leggibili», «sesta lezione: una sola richiesta e nessun contenuto», «nessun prefetch ripetuto dopo accesso negato») non hanno più senso. **Conservare e adattare** quelli che proteggono regole generali di `AGENTS.md`: «mai serializzare in cache una richiesta in volo o fallita» (`shouldPersistLessonQuery`) e «ritentare manualmente per altri errori di caricamento»; aggiungere un test che una lezione con `lesson_order >= 5` si apre normalmente per un utente Free.
- **Test server (obbligatorio, regola di `CLAUDE.md`):** in `src/test/authz/dataEndpoints.test.ts` aggiungere: un utente **Free** (senza `is_beta_tester`, senza abbonamento) legge `getLesson` con `lessonIndex` ≥ 5 **dal proprio corso** e ottiene la lezione (positivo); Bob **non** legge la lezione 6 di Alice (negativo, nessuna fuga di contenuto). Verifica che il fake database supporti `rpc("user_is_pro")` solo se ancora serve (dopo la rimozione non dovrebbe più essere chiamato: puoi asserirlo).
- Eseguire intera suite, `npm run typecheck`, eslint sui file toccati e `vite build`. Atteso: unico rosso `appShellDesignSystem` (preesistente).
- Controllare 375/768/1024/1440 px **solo se** cambi layout (qui si rimuovono elementi: bastano i test).

### 9.5 Documentazione
- **`CLAUDE.md`:** nella nota «Payments (Paddle)…» la frase «the server still enforces the Free limits (5 lessons per course, 10 courses per week) and its 402 messages still say "Passa a Pro"» → lasciare solo «10 courses per week» e togliere il riferimento ai messaggi 402 sulle lezioni.
- **`AGENTS.md`**, sezione «Lesson access errors»: la regola resta valida per errori di accesso in generale, ma **aggiornala** (non esiste più il limite Free delle lezioni; resta il principio di conservare lo `status` e non persistere query fallite/in volo).
- Non riscrivere i documenti storici (`HANDOFF.md`, `docs/*`).

### 9.6 Flusso di consegna consigliato
1. Leggi `AGENTS.md`/`CLAUDE.md`; crea/riusa un ramo `claude/…` assegnato (il ramo `claude/blissful-ride-uls5zi` è già unito: riparti da `origin/main`).
2. Implementa client + test + docs; esegui le verifiche.
3. **Spiega all'utente cosa cambia e chiedi il "sì"** per il deploy di `get-lessons` (e decidi §9.3).
4. Deploy + verifica live-vs-repo + smoke test; commit/push; apri la PR **solo se richiesto**.
5. Ricorda all'utente che il frontend va ripubblicato perché i cambi client diventino visibili, e che con il server aggiornato un utente Free può già aprire tutte le lezioni (anche con il vecchio frontend, che mostrerebbe solo un lucchetto inutile se mai ricevesse l'errore — che non arriverà più).
6. Riepilogo finale in italiano semplice: cosa cambia, cosa vede l'utente, cosa deve fare.

### 9.7 Cose da dire all'utente alla consegna
- Dopo la modifica **tutti i Free possono leggere tutte le lezioni**: il piano Pro (oggi comunque non acquistabile) non offre più questo vantaggio. I vantaggi Pro rimasti sono quelli di `src/lib/features.ts` (`hasFeature`: es. `custom_pomodoro`, `speed_learning`) e il limite dei 10 corsi a settimana.
- Il costo per l'uso delle AI non cambia con questa modifica, perché il limite riguardava la lettura di lezioni già generate, non la generazione.

---

*Fine handoff. Ultima verifica dello stato: `main` = merge `394a9b3` (PR #165); produzione allineata al repo.*
