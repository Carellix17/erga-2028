# Stato reale del backend Erga — confronto repository ↔ progetto Supabase

Data: 2 gennaio 2027 · Progetto: `hckdunneusrjrplkftsb` · Commit di riferimento: `6bec944` (ramo `main` al 31/12/2026)
Modalità: **sola lettura**. Nessuna migrazione applicata, nessuna modifica al database remoto, nessun file SQL eliminato, nessun deploy. Sul remoto ho eseguito solo `SELECT` sul catalogo, qualche conteggio e l'elenco delle migrazioni/funzioni.

## 0. In breve

1. **Il registro delle migrazioni online non è una fonte di verità.** Online sono registrate 16 migrazioni; nel repository ci sono 69 file in `supabase/migrations/` (68 quando è stato fatto l'audit di Codex: il 31/12 è stato aggiunto `is_auth_session_active`) più 7 file Drizzle in `drizzle/migrations/`. Solo **7** delle 16 online hanno un file locale corrispondente (stesso nome, timestamp diverso). Le altre **9 esistono solo online e il loro SQL non è nel repository**.
2. **Lo schema online contiene quasi tutto ciò che le migrazioni locali dichiarano.** Dei 69 file locali, 68 hanno tutti i loro oggetti presenti online (tabelle, colonne, indici, policy, funzioni, trigger, bucket; le policy sostituite da file successivi sono escluse). L'unico oggetto davvero assente è l'indice `ai_usage_fn_created_idx` (solo prestazioni). Quindi, per quanto dichiarato nei file, **non risultano protezioni mancanti online per via di migrazioni non applicate** (è la risposta alla voce 8 di AGENTS.md §8; restano i limiti della sezione 1: vincoli inline, privilegi, codice delle funzioni).
3. **Ma non si può ricostruire il database dal repository.** Riapplicando i file locali in ordine su un database vuoto, **5 su 69 falliscono** e **14 tabelle** non vengono create (8 esistono solo in Drizzle, 4 solo online senza alcun SQL nel repo, 2 stanno in un file locale che fallisce); 7 funzioni non hanno origine in `supabase/migrations/`. Un ambiente nuovo (staging, branch Supabase, ripristino) oggi non sarebbe identico a produzione.
4. **Due sistemi di migrazione in parallelo** (`supabase/migrations/` e `drizzle/migrations/`) con **2 coppie di file identiche** (più una sovrapposizione parziale) e con 8 tabelle che esistono solo nel secondo. `drizzle.config.ts` usa ancora la variabile `LOVABLE_DB_MIGRATION_URL`.
5. **Funzioni richiamate dal frontend e non presenti**: 3 (`text-to-speech`, `get-paddle-price`, `customer-portal`). Nessuna è un problema di configurazione: sono **funzionalità rimosse il 26/12/2026** e disattivate (pagamenti dietro `PAYMENTS_ENABLED = false`; la sintesi vocale fallisce in silenzio e ripiega sulla voce del browser).
6. **Funzioni Edge: nessuna differenza di elenco** (29 in locale, 29 online, stessi nomi, `verify_jwt` online = `config.toml`). Differenza di versione nota: `delete-context` online è la v14, **senza** la correzione di questa sessione (non distribuita, come richiesto).
7. **Dati**: 35 contesti su 76 e 15 profili su 27 appartengono a utenti che non esistono più in `auth.users` (conseguenza del problema `user_id` dopo la migrazione da Lovable). Non li ho toccati.

## 1. Metodo e limiti

- **Locale**: lettura di `supabase/migrations/*.sql`, `drizzle/migrations/*.sql`, `supabase/functions/`, `supabase/config.toml`, `src/`. Estrazione degli oggetti dichiarati da ogni file con espressioni regolari e **riapplicazione in ordine di tutti i 69 file** su un Postgres in memoria (PGlite), con stub minimi di `auth`, `storage`, `realtime`, `cron`, `net` e dei ruoli Supabase. Ogni file è applicato da solo: se fallisce, viene annullato e si passa al successivo.
- **Remoto**: catalogo `pg_catalog` del progetto (PostgreSQL 17.12), `supabase_migrations.schema_migrations`, `list_edge_functions`, conteggi. Stessa query di "impronta" (md5 per tabella di colonne/tipi/default, indici, vincoli, policy, trigger, privilegi; md5 per funzione del corpo e dei privilegi) eseguita su locale (dopo il replay) e remoto.
- **Limiti da conoscere**:
  - Il replay locale è **incompleto per costruzione** (sezione 0, punto 3): le differenze di impronta sulle tabelle non costruibili dal repo non sono "drift", sono conseguenza dell'assenza delle 9 migrazioni solo-online. Per questo l'analisi affidabile è "oggetto dichiarato in un file → esiste online?" (sezione 4.2), non il confronto di impronte.
  - I vincoli `CHECK`/`FK` inline non sono stati confrontati uno per uno; i **privilegi** (`GRANT`) locali differiscono perché nel replay mancano le migrazioni `server_side_privilege_enforcement` e `least_privilege_grants`.
  - Non ho confrontato il **codice** delle Edge Function online con quello del repo (il MCP non restituisce un hash confrontabile con i sorgenti): solo nomi, versioni e `verify_jwt`.
  - Segreti, impostazioni di Auth (hook "Send Email", password leak) e contenuto dei bucket non sono leggibili da qui.

## 2. Cosa esiste localmente

| Elemento | Quantità | Note |
|---|---|---|
| `supabase/migrations/*.sql` | **69** file, 2026-01-23 → 2026-12-31 | 52 con nome UUID generato da Lovable, 4 con prefisso `pN_`, 13 con nome descrittivo; 5 file di 0–1 righe (vuoti o quasi) |
| `drizzle/migrations/*.sql` | **7** (0000–0006) + snapshot + `_journal.json` | Crea `ai_usage` e le 7 tabelle del piano v2; funzioni `user_is_pro`, `has_active_subscription`, `enforce_free_course_limit`, `claim_due_pushes`, `apply_plan_changes`, `purge_user_planner_data` |
| `drizzle/schema.ts` | 1 | Tipi/schema Drizzle |
| Edge Function (`supabase/functions/`) | **29** cartelle + `_shared/` | |
| `supabase/config.toml` | `verify_jwt` dichiarato per 6 funzioni | Le altre usano il default (true) |
| Tabelle online create da `supabase/migrations/` | 21 (di cui 2, `ai_price_lists` e `ai_cost_weekly_totals`, in un file che non funziona su DB vuoto) | |
| Tabelle create solo da Drizzle | 8 (`ai_usage`, `focus_sessions`, `lesson_reading_logs`, `plan_changes`, `planner_events`, `planner_settings`, `scheduled_pushes`, `user_consents`) | `planner_settings` è solo referenziata (trigger e policy) in un file di `supabase/migrations` |

## 3. Cosa esiste sul progetto remoto

| Elemento | Stato |
|---|---|
| Registro migrazioni | **16** voci (vedi 4.1) |
| Tabelle `public` | **35**, tutte con RLS attiva, più la vista `v_cfo_ai_cost_weekly` |
| Funzioni SQL `public` | 24 (`rls_auto_enable` è della piattaforma) |
| Trigger `public` | 17 |
| Policy `public` | 84; 6 tabelle con RLS e **nessuna policy** (`demo_rate_limits`, `rate_limits`, `email_send_log`, `email_send_state`, `email_unsubscribe_tokens`, `suppressed_emails`): voluto, sono raggiungibili solo con la chiave di servizio |
| Storage | bucket `avatars` (pubblico), `study-images` (pubblico), `study-pdfs` (privato); 9 policy su `storage.objects` |
| Realtime | pubblicazione `supabase_realtime` su `study_contexts`, `exercise_jobs`; 2 policy su `realtime.messages` |
| Cron | `push-dispatch-every-minute`, `cleanup-rate-limits` (ogni 30 min) |
| Estensioni | `pg_cron`, `pg_net`, `pgcrypto`, `uuid-ossp`, `supabase_vault`, `pg_stat_statements` |
| Edge Function | **29** attive; `verify_jwt=false`: `auth-email-hook`, `handle-email-events`, `check-password-breach`, `preview-transactional-email`, `push-dispatch` |
| Righe (ordine di grandezza) | 14 utenti in `auth.users` (ultimo iscritto 29/10/2026, 3 attivi negli ultimi 30 giorni), 76 contesti, ~1.850 lezioni, 600 righe `ai_usage`, 409 `email_send_log` |
| Advisor sicurezza | Solo 2 voci: RLS senza policy (le 6 sopra, informativo) e "leaked password protection" disattivata (piano Free, già noto) |

## 4. Differenze riscontrate

### 4.1 Registro delle migrazioni: 16 online ↔ 69 locali

| Versione online | Nome online | File locale | Note |
|---|---|---|---|
| 20261212231218 | `reconstruct_missing_schema_from_lovable_cloud` | **nessuno** | 14 KB di SQL, **non nel repo**: crea 11 tabelle (`email_send_log`, `email_send_state`, `email_unsubscribe_tokens`, `focus_sessions`, `lesson_reading_logs`, `plan_changes`, `planner_events`, `planner_settings`, `scheduled_pushes`, `suppressed_emails`, `user_consents`) |
| 20261212232521 | `add_legacy_csv_columns_study_contexts_ai_usage` | nessuno | colonne legacy |
| 20261219175730 | `revoke_public_execute_rls_auto_enable` | nessuno | |
| 20261219182705 | `enable_pg_cron_and_pg_net` | nessuno | |
| 20261219182720 | `schedule_push_dispatch_cron` | nessuno | job cron |
| 20261219183228 | `recreate_missing_rpc_functions_claim_due_pushes_apply_plan_changes` | nessuno | le due funzioni esistono in Drizzle `0005`, ma non in `supabase/migrations` |
| 20261219185713 | `recreate_missing_rpc_user_is_pro_enforce_free_course_limit_purge_planner_data` | nessuno | idem, Drizzle `0004`/`0005` |
| 20261219190549 | `restore_original_rls_scope_planner_tables` | nessuno | riporta le policy del piano da `… own` a `Users manage own …` |
| 20261221093024 | `add_get_pending_email_change_rpc` | nessuno | funzione usata da `auth-email-hook`; **definita solo online** |
| 20261225122822 | `generic_rate_limiting` | `20261225120000_generic_rate_limiting.sql` | stesso nome, timestamp diverso |
| 20261227073018 | `server_side_privilege_enforcement` | `20261227090000_…` | idem |
| 20261227182954 | `lock_remaining_privilege_fields` | `20261227120000_…` | idem |
| 20261227183213 | `study_contexts_revoke_ddl_privileges` | `20261227130000_…` | idem |
| 20261227194107 | `study_contexts_revoke_cover_update` | `20261227140000_…` | idem |
| 20261228083140 | `least_privilege_grants` | `20261228090000_…` | idem |
| 20261231161113 | `is_auth_session_active` | `20261231090000_…` | idem |

Le **62 migrazioni locali dal 23/01 al 19/11/2026 non compaiono nel registro online**: con ogni probabilità erano state applicate da Lovable Cloud prima del 12/12/2026 e il registro non è stato portato con la migrazione (è un'ipotesi: non ho modo di leggere lo storico di Lovable). Il loro effetto, però, c'è (4.2). **Il timestamp locale non coincide mai con quello online** (i file portano la data di scrittura, il registro quella di applicazione): non si può usare il numero di versione per capire "cosa è applicato".

### 4.2 Le migrazioni locali sono state applicate? (oggetto per oggetto)

Per ogni file ho estratto gli oggetti dichiarati e li ho cercati online. Risultato: **68 file su 69 hanno tutti gli oggetti online**; 8 file contengono policy/funzioni poi sostituite da file successivi (atteso, non è drift); 8 file non dichiarano oggetti rilevabili (solo `GRANT`/`REVOKE`/dati). Tabella completa in appendice.

**Unici scostamenti reali trovati:**

| Oggetto | File locale | Online | Effetto |
|---|---|---|---|
| Indice `ai_usage_fn_created_idx` | `20261003150000_percorsi_v2_fondamenta.sql` e Drizzle `0003` | **assente** (la colonna `fn` c'è) | solo prestazioni sulle query per funzione |
| Indice `ai_usage_user_created_idx` e policy `ai_usage_insert_authenticated` | Drizzle `0000`/`0006` | assenti | la policy è stata sostituita da `20261119150000_ai_cost_counters_anonymous.sql` (solo `service_role`); l'indice è una dimenticanza |
| Trigger `protect_user_profiles_privileged_columns` su `user_profiles` | `20260801213709_…` lo **elimina** | **presente** | doppione innocuo: stessa funzione di `prevent_privileged_profile_updates_trg`, entrambi `BEFORE UPDATE`. Prova concreta che `20260801213709` non è stata applicata così com'è |
| Funzione `prevent_privileged_profile_inserts` | versione di `20260801213709` (più vecchia) | versione di `20261227090000` | è la versione giusta (online = repo più recente) |

### 4.3 Oggetti online non spiegati da `supabase/migrations/`

| Oggetto online | Dove è definito nel repo | Usato dall'app |
|---|---|---|
| Tabelle `ai_usage`, `focus_sessions`, `lesson_reading_logs`, `plan_changes`, `planner_events`, `planner_settings`, `scheduled_pushes`, `user_consents` | solo Drizzle (`0000`, `0005`) | sì, tranne `user_consents` (0 righe, nessun riferimento) |
| Tabelle `email_send_log`, `email_send_state`, `email_unsubscribe_tokens`, `suppressed_emails` | **da nessuna parte** (solo nella migrazione online `reconstruct…`) | `email_send_log`, `suppressed_emails` da `handle-email-events`/`send-welcome-email`; le altre due **non sono lette da nessun file del repo** (tracce dell'infrastruttura email di Lovable) |
| Funzioni `claim_due_pushes`, `apply_plan_changes`, `purge_user_planner_data`, `user_is_pro`, `enforce_free_course_limit` (+ trigger `enforce_free_course_limit_trg`) | solo Drizzle `0004`/`0005` (`has_active_subscription` invece c'è anche in `supabase/migrations`) | sì (`push-dispatch`, `save-event`, piano Free/Pro) |
| Funzione `get_pending_email_change` | **da nessuna parte** (solo online) | sì, `auth-email-hook` |
| Funzione `rls_auto_enable` + event trigger `ensure_rls` | piattaforma Supabase | no (è di sistema) |
| Trigger `planner_settings_updated_at` | solo online | sì (aggiorna `updated_at`) |
| Vista `v_cfo_ai_cost_weekly`, tabelle `ai_price_lists`, `ai_cost_weekly_totals`, ruolo `cfo_readonly` | `20261119150000_ai_cost_counters_anonymous.sql` (771 righe) | **no**: 0 righe in `ai_price_lists` e `ai_cost_weekly_totals`; `ai_cost_weekly_aggregate` e `purge_ai_cost_rows_older_than_90_days` non sono pianificate in cron |
| Tabelle `rate_limits`, `demo_rate_limits`, `user_age_checks` | supabase (`20261225…`, `20260719…`, `20261119183000…`) | `rate_limits` sì (via `check_rate_limit`); `demo_rate_limits` sì (RPC demo); `user_age_checks`: 0 righe, nessun riferimento nel codice |
| Job cron `push-dispatch-every-minute`, `cleanup-rate-limits` | migrazioni online `schedule_push_dispatch_cron` e `generic_rate_limiting` (il secondo è nel repo, il primo no) | sì |

### 4.4 Migrazioni che non funzionano su un database vuoto

| File | Errore |
|---|---|
| `20260721104538_04fe627b-….sql` | Ripete `CREATE POLICY` già creati da `20260720190000_p7_chat_topics_quiz_results.sql` (file **identico**): errore "policy already exists" |
| `20260902090000_fix_existing_users_google_login.sql` | `CREATE POLICY IF NOT EXISTS`: **sintassi che PostgreSQL non supporta**, il file non può mai riuscire |
| `20261003150000_percorsi_v2_fondamenta.sql` | Usa `ai_usage`, che nel repo crea solo Drizzle |
| `20261119150000_ai_cost_counters_anonymous.sql` | Idem, e `ai_usage` è il cuore del file (771 righe) |
| `20261227090000_server_side_privilege_enforcement.sql` | Usa `planner_settings`, creata solo dalla migrazione online `reconstruct…` (non nel repo). Il test PGlite del repo la esercita con uno schema di partenza scritto a mano |

Quindi **la catena di `supabase/migrations/` non è riproducibile**, né con `supabase db reset` né con `supabase db push` su un progetto nuovo.

### 4.5 Migrazioni duplicate, sovrapposte, in conflitto

Gruppi di file con le stesse istruzioni (ognuno sarebbe un no-op se ripetuto, ma aggiunge rumore e nasconde quale sia quello "vero"):

| Gruppo | File | Contenuto |
|---|---|---|
| A | `20260502090551_…`, `20260711173454_…` | policy demo su `study_contexts` |
| B | `20260629084544_…`, `20260703091112_…`, (`20260706103114_…` in parte) | trigger profilo |
| C | `20260719120000_…demo_…`, `20260719142932_…`, `20260719150000_…` | infrastruttura demo (11 istruzioni ripetute) |
| D | `20260719144822_…`, `20260719160000_…fix_e…` | **identici** |
| E | `20260720190000_p7_…`, `20260721104538_…` | **identici** (tabella `quiz_results`), il secondo fallisce |
| F | `20260723200000_p10a_…`, `20260724085945_…`, `20260724095324_…` | **identici** (`last_studio_context_id`) |
| G | `20260724110000_p11_…`, `20260724120650_…`, `20260724151139_…`, `20260727193928_…` | **identici** (`module_titles`), 4 copie |
| H | `20260801113346_…`, `20260801120000_p17_…` | **identici** (`new_material_pending`) |
| I | `20260813222029_…`, `20260814000000_add_cover_image_url`, `20260814110512_…` | `cover_image_url`, 3 copie |
| J | `20261003120000_…` ↔ Drizzle `0002` | **identici tra i due sistemi** |
| K | `20261003150000_…` ↔ Drizzle `0003` | **identici tra i due sistemi** |

Non ho trovato conflitti veri (due file che fanno cose opposte sullo stesso oggetto) oltre al già citato `20260801213709` che elimina un trigger ancora presente online. I file quasi vuoti (`20260503102636`, `20260524073249`, `20260801113346`, `20260813222029`, `20260814110512`) hanno 0–1 righe.

### 4.6 Edge Function

| Confronto | Esito |
|---|---|
| Elenco locale ↔ online | **identico** (29 = 29) |
| `verify_jwt` online ↔ `config.toml` | coerente (5 `false`: `auth-email-hook`, `handle-email-events`, `check-password-breach`, `preview-transactional-email`, `push-dispatch`) |
| Versioni | quasi tutte ridistribuite il 31/12; non toccate in quella data: `auth-email-hook` v9, `handle-email-events` v6, `preview-transactional-email` v7, `send-welcome-email` v7, `push-dispatch` v4 (ultima modifica di `push-dispatch`: dicembre) |
| `delete-context` | online **v14 = prima della correzione** di questa sessione (da distribuire con il resto) |

## 5. Ciò che l'applicazione usa davvero

**Edge Function chiamate dal frontend (`src/`)**: 26 nomi, di cui 23 presenti online e 3 mancanti (sotto). Le 6 deployate ma non chiamate dal browser: `auth-email-hook` (hook Auth), `handle-email-events` (webhook Resend), `mcp` (client MCP esterni), `preview-transactional-email` (anteprima manuale), `push-dispatch` (cron) e **`generate-plan`**, che non ha nessun chiamante nel frontend né nelle altre funzioni (compare solo nella tabella dei modelli di `_shared/gemini.ts` e in un test): **candidata a essere obsoleta**, da verificare prima di eliminarla.

**Funzioni richiamate e mancanti**

| Funzione | Chiamata da | Causa | Conseguenza oggi |
|---|---|---|---|
| `get-paddle-price`, `customer-portal` | `src/lib/paddle.ts` | rimosse dal repo il 26/12/2026 perché mai distribuite | irraggiungibili: i pulsanti sono nascosti da `PAYMENTS_ENABLED = false`. Nessun errore per l'utente |
| `text-to-speech` | `InterrogazioneView.tsx` (`speakWithAzure`) | rimossa il 26/12/2026, mai distribuita | la chiamata risponde 404, l'errore è catturato e si usa la voce del browser. **Ogni lettura vocale fa una richiesta inutile** |
| `payments-webhook` | nessuno (lo chiama Paddle) | rimossa | i pagamenti non possono funzionare |

Sono quindi **funzionalità non implementate/rimosse, non riferimenti sbagliati né problemi di configurazione**. Riferimenti RPC dal frontend: nessuno (il browser non chiama `.rpc`); le 6 RPC usate sono chiamate solo dalle Edge Function (`apply_plan_changes`, `claim_due_pushes`, `check_rate_limit`, `is_auth_session_active`, `get_pending_email_change`, `check_and_increment_demo_usage`) e tutte esistono online.

**Tabelle**: 20 lette dal browser (tutte esistono online). Usate solo dalle Edge Function: `cognitive_profiles`, `lesson_figures`, `user_data`, `push_subscriptions`, `ai_usage`, `email_send_log`, `suppressed_emails`, `rate_limits`, `demo_rate_limits`. **Non usate da nessuno**: `user_consents`, `user_age_checks` (0 righe, migrazione locale esistente), `email_send_state`, `email_unsubscribe_tokens`, `ai_price_lists`, `ai_cost_weekly_totals`.

**Bucket**: tutti e tre usati: `study-pdfs` (privato, file sorgente), `study-images` (pubblico, ritagli delle figure scritti da `extract-lesson-figures`), `avatars` (pubblico, immagini profilo).

## 6. Segnalazioni collaterali (non modificate)

- **Dati orfani**: 27 profili, di cui 12 collegati a un utente `auth.users`; 76 contesti, di cui 41 di utenti esistenti. Gli altri appartengono a id che non esistono più (23 contesti e 14 profili con uuid sconosciuto; 12 contesti e 1 profilo intestati a un vecchio username di gennaio 2026, né uuid né email, con 164 lezioni). Nessun utente attuale può raggiungerli. Decisione da prendere: archiviare/cancellare, non automatica.
- **Percorsi file nello storage** (`study_contexts.file_path`, 113 percorsi): 111 con cartella uguale all'uuid del proprietario, 2 con cartella uguale all'**email** del proprietario. Per questo `isOwnStoragePath()` da sola avrebbe bloccato quei due: la correzione di `delete-context` usa `isOwnStoragePathOrLegacy()` (uuid o email dal token).
- **`delete-context` azione `delete`**: elimina righe di database ma **non cancella i file dallo storage** (restano orfani). Non l'ho cambiato (fuori dal perimetro richiesto); da decidere.
- **Email `devitidemarco.edu.it`** nei percorsi legacy: è un dato personale; non è riportata qui.

## 7. Proposta: una sola fonte di verità

**Principio**: la fonte di verità è `supabase/migrations/`, applicata con la Supabase CLI; il database online si allinea **al repo** solo dopo che il repo è in grado di ricostruirlo. Nessuna riscrittura della storia già applicata.

1. **Congelare una baseline dal database vivo** (non "riparare" 69 file storici). Generare con `supabase db dump --schema public,storage` (o `pg_dump --schema-only`) uno schema completo della produzione e salvarlo come `supabase/migrations/20270102000000_baseline_from_production.sql`. Include tabelle, indici, vincoli, policy, trigger, funzioni e privilegi esistenti, comprese le 14 tabelle e le 7 funzioni oggi senza origine.
2. **Spostare i 69 file storici** in `supabase/migrations_archive/` (non eliminarli: ce n'è traccia per audit) così che `supabase db reset` applichi solo baseline + migrazioni future. Idem `drizzle/migrations/`: archiviarla e tenere `drizzle/schema.ts` solo come tipi, oppure eliminarla quando Drizzle non serve più (da decidere).
3. **Allineare il registro online**: `supabase migration repair --status applied 20270102000000` (e marcare le 16 voci storiche come `reverted`/già incluse) in modo che `supabase migration list` mostri locale = remoto.
4. **Verifica automatica**: aggiungere a CI un job `supabase db diff` (o `supabase db lint`) contro un database locale ricostruito dalla baseline, e un test che confronti l'elenco tabelle/funzioni in `types.ts` con il catalogo.
5. **Regola operativa** (già in `CLAUDE.md`, da rendere esplicita): ogni modifica allo schema = un file in `supabase/migrations/` + `apply_migration` (stesso SQL, stesso nome); mai DDL a mano dal dashboard senza file corrispondente.
6. **Pulizia collegata, da decidere una per una**: indice `ai_usage_fn_created_idx` (crearlo), trigger doppione `protect_user_profiles_privileged_columns` (eliminarlo), tabelle inutilizzate (`user_consents`, `user_age_checks`, `email_send_state`, `email_unsubscribe_tokens`, `ai_price_lists`, `ai_cost_weekly_totals`: tenerle se sono pianificate), dati orfani, funzione `generate-plan`, chiamata a `text-to-speech` (spegnerla con un interruttore come `PAYMENTS_ENABLED`), file `supabase/config.toml` (aggiungere le funzioni mancanti solo se servono `verify_jwt=false`).

Passi 1–3 richiedono scrittura sul repo e, per il 3, sul registro online: **non li ho eseguiti**. Sono la parte da concordare con Codex/il collega prima di intervenire.

## Appendice — migrazioni locali, una per una

Nota su `20260902090000_fix_existing_users_google_login.sql`: contiene `CREATE POLICY IF NOT EXISTS` (non valido in PostgreSQL), quindi **non può essere stato applicato così com'è** su nessun database; le sue policy ci sono online perché create da altri file. Stato: "N/N oggetti ok online" = tutti gli oggetti dichiarati dal file esistono online (o sono stati sostituiti da file successivi). "NON applicabile" = fallisce su un database vuoto.

| Versione | File | Righe | Stato |
|---|---|---|---|
| `20260123220102` | 05f1d86d-9fd9-4a28-b76b-4bcfeb4a2a71.sql | 102 | 17/17 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260123221427` | 234f0294-91f7-4a9b-a19d-0031f0f3b89a.sql | 38 | 5/5 oggetti ok online |
| `20260125000712` | 4c7e862a-2798-49e0-b5a3-a9b65ced7943.sql | 8 | 2/2 oggetti ok online |
| `20260125141218` | e7b54210-4650-455d-a787-90f8b52f8962.sql | 40 | 7/7 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260125141850` | de102e97-cfe0-4aaf-bee6-017e0fb664fc.sql | 11 | 1/1 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260203201050` | e16696ce-9016-41d0-bc39-54266d04bdc0.sql | 102 | 16/16 oggetti ok online |
| `20260213125700` | 94761da1-ff11-42cb-baab-023aa1ba1c44.sql | 27 | 5/5 oggetti ok online |
| `20260308132049` | 8479a1d7-ad25-4e47-8b91-0966737f6f93.sql | 6 | 6/6 oggetti ok online |
| `20260308132100` | de136a89-7124-445d-be41-a00e9654784a.sql | 8 | 5/5 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260308134126` | aabaeeb8-623a-451e-b39e-61150bd21a79.sql | 13 | 1/1 oggetti ok online |
| `20260308134805` | 9a68b59e-0cac-450f-bce4-acff0fce6db1.sql | 31 | 5/5 oggetti ok online |
| `20260402090624` | cb5438da-e022-4851-b82a-ba0677d7aa85.sql | 26 | 4/4 oggetti ok online |
| `20260407182349` | 50786d96-7a7a-485d-928d-a26d73072c39.sql | 38 | 11/11 oggetti ok online |
| `20260411165227` | caa067c6-e4f8-4bdc-9c51-3383692c05c4.sql | 12 | 3/3 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260411170611` | 9bb8894f-88cd-4480-9a7b-43f3042ecd93.sql | 3 | 1/1 oggetti ok online |
| `20260413165620` | a697dd0b-d0f4-40af-9c44-a1553a3709a0.sql | 1 | 2/2 oggetti ok online |
| `20260418220616` | e85de8e5-0dcb-4667-89db-c1606ca1f433.sql | 100 | 12/12 oggetti ok online |
| `20260420132143` | 67b8057e-9af3-436b-8ece-3d2e928e553e.sql | 42 | 8/8 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260426183641` | 4dd6065d-1bca-452e-9d0f-f521e9742058.sql | 20 | 2/2 oggetti ok online |
| `20260502084405` | fa0c4db3-f5fe-4281-9cba-f664bcafdbd0.sql | 61 | 3/3 oggetti ok online |
| `20260502090551` | 4a688e70-1c10-4e16-955a-fec182c114b8.sql | 71 | duplicata/sovrapposta, gruppo A; 7/7 oggetti ok online (alcuni sostituiti da migrazioni successive) |
| `20260502090604` | 8ce4e327-0bff-4e7f-8d0d-609381e33c95.sql | 3 | nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20260503102636` | 351463c0-557c-43b9-a15e-9010932ae2ff.sql | 0 | 1/1 oggetti ok online |
| `20260503104353` | bf7b0293-f406-40d2-a4db-afcd9a583f60.sql | 24 | 2/2 oggetti ok online |
| `20260516130650` | 469c515c-b36f-4571-823e-a0d99938dc23.sql | 79 | 13/13 oggetti ok online |
| `20260517155843` | bca27aa4-91b0-4041-8390-2fd44018f407.sql | 38 | 8/8 oggetti ok online |
| `20260524073238` | f00e02fc-5132-4897-bb62-60f235a62d10.sql | 71 | 6/6 oggetti ok online |
| `20260524073249` | ceb4c458-9152-43c1-8f9c-398588a43748.sql | 0 | nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20260614221116` | 2e3a54e0-88ca-4e66-bbb0-897ba08b5f66.sql | 49 | 7/7 oggetti ok online |
| `20260629084544` | 2480bdc6-79cb-4148-97f1-2ded95024967.sql | 4 | duplicata/sovrapposta, gruppo B; 1/1 oggetti ok online |
| `20260703091112` | f0342e22-8ec3-4582-89fa-5036b981177a.sql | 11 | duplicata/sovrapposta, gruppo B; 1/1 oggetti ok online |
| `20260705114938` | e29f260d-f06a-4da0-813c-8289b1481db4.sql | 55 | 8/8 oggetti ok online |
| `20260706081700` | 28c0357c-42e5-4c9f-bdf0-db599de25a57.sql | 38 | 6/6 oggetti ok online |
| `20260706103114` | b616aa12-7fad-48c4-9d56-98ba109abc4f.sql | 1 | nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20260709113720` | 747121fd-3837-4020-bf26-67cefd54f3d7.sql | 31 | 4/4 oggetti ok online |
| `20260711173454` | 6d31a604-2517-408b-a5eb-4a75ccd62ef4.sql | 4 | duplicata/sovrapposta, gruppo A; nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20260719120000` | 7c3a9f21-5b2e-4d8a-a1c4-demo_rate_limit.sql | 77 | duplicata/sovrapposta, gruppo C; 3/3 oggetti ok online |
| `20260719142932` | fb368e12-b5d7-4b46-a8e2-1a9fe672068b.sql | 71 | duplicata/sovrapposta, gruppo C; 5/5 oggetti ok online |
| `20260719144822` | 08517101-f974-4fa4-8ad2-adbe46bf90da.sql | 15 | duplicata/sovrapposta, gruppo D; 1/1 oggetti ok online |
| `20260719150000` | 9e1b6d44-3c7a-4f21-b8e2-evaluations_goal.sql | 31 | duplicata/sovrapposta, gruppo C; 2/2 oggetti ok online |
| `20260719160000` | b-4e5a-b3c9-fix_evaluations_topic_fk.sql | 31 | duplicata/sovrapposta, gruppo D; 1/1 oggetti ok online |
| `20260720190000` | p7_chat_topics_quiz_results.sql | 38 | duplicata/sovrapposta, gruppo E; 9/9 oggetti ok online |
| `20260721104538` | 04fe627b-2520-4c56-b2cd-0ed11f4d2652.sql | 37 | NON applicabile su DB vuoto: policy "Users can view own quiz results" for table "quiz_results" alre; duplicata/sovrapposta, gruppo E; 9/9 oggetti ok online |
| `20260723200000` | p10a_last_studio_context.sql | 12 | duplicata/sovrapposta, gruppo F; 1/1 oggetti ok online |
| `20260724085945` | cc5d3aaa-9a03-4bea-b2cb-9f67def8202f.sql | 4 | duplicata/sovrapposta, gruppo F; 1/1 oggetti ok online |
| `20260724095324` | 65e0f928-c779-4df7-a12b-29700a1c39f4.sql | 4 | duplicata/sovrapposta, gruppo F; 1/1 oggetti ok online |
| `20260724110000` | p11_module_titles.sql | 11 | duplicata/sovrapposta, gruppo G; 1/1 oggetti ok online |
| `20260724120650` | 77ad3a80-2cd7-47f5-91ec-eb3c4e29cace.sql | 4 | duplicata/sovrapposta, gruppo G; 1/1 oggetti ok online |
| `20260724151139` | a404e356-ba25-4c20-8195-51ccadb196de.sql | 4 | duplicata/sovrapposta, gruppo G; 1/1 oggetti ok online |
| `20260727193928` | c68b12e6-0133-4bf3-8099-e41717b398fd.sql | 4 | duplicata/sovrapposta, gruppo G; 1/1 oggetti ok online |
| `20260801113346` | 2d89af44-26d7-422f-82d7-4108aad7817f.sql | 1 | duplicata/sovrapposta, gruppo H; 1/1 oggetti ok online |
| `20260801120000` | p17_new_material_flag.sql | 5 | duplicata/sovrapposta, gruppo H; 1/1 oggetti ok online |
| `20260801213709` | 4ac1be39-df3b-43c4-823a-5d475584eaf6.sql | 36 | 2/2 oggetti ok online |
| `20260806200509` | e50afcc2-ee64-4d8c-9e16-7fea0567a77f.sql | 21 | nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20260813222029` | f7dd9d9a-e67e-47d1-a434-fea34fdd8009.sql | 0 | duplicata/sovrapposta, gruppo I; 1/1 oggetti ok online |
| `20260814000000` | add_cover_image_url.sql | 9 | duplicata/sovrapposta, gruppo I; 1/1 oggetti ok online |
| `20260814110512` | 230a1127-4a19-4725-b980-ae76bc14036c.sql | 0 | duplicata/sovrapposta, gruppo I; 1/1 oggetti ok online |
| `20260902090000` | fix_existing_users_google_login.sql | 149 | NON applicabile su DB vuoto: syntax error at or near "NOT"; 9/9 oggetti ok online |
| `20261003120000` | fondamenta_lesson_completion.sql | 15 | duplicata/sovrapposta, gruppo J; 2/2 oggetti ok online |
| `20261003150000` | percorsi_v2_fondamenta.sql | 40 | NON applicabile su DB vuoto: relation "public.ai_usage" does not exist; duplicata/sovrapposta, gruppo K; manca online: ai_usage_fn_created_idx |
| `20261119150000` | ai_cost_counters_anonymous.sql | 771 | NON applicabile su DB vuoto: relation "public.ai_usage" does not exist; 68/68 oggetti ok online |
| `20261119183000` | user_age_checks.sql | 51 | 2/2 oggetti ok online |
| `20261225120000` | generic_rate_limiting.sql | 123 | registrata online come 20261225122822; 3/3 oggetti ok online |
| `20261227090000` | server_side_privilege_enforcement.sql | 104 | NON applicabile su DB vuoto: relation "public.planner_settings" does not exist; registrata online come 20261227073018; 4/4 oggetti ok online |
| `20261227120000` | lock_remaining_privilege_fields.sql | 50 | registrata online come 20261227182954; 2/2 oggetti ok online |
| `20261227130000` | study_contexts_revoke_ddl_privileges.sql | 3 | registrata online come 20261227183213; nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20261227140000` | study_contexts_revoke_cover_update.sql | 3 | registrata online come 20261227194107; nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20261228090000` | least_privilege_grants.sql | 31 | registrata online come 20261228083140; nessun oggetto rilevato (GRANT/REVOKE/dati) |
| `20261231090000` | is_auth_session_active.sql | 28 | registrata online come 20261231161113; 1/1 oggetti ok online |
