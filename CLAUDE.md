# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Read `AGENTS.md` first.** It is the canonical instruction file for this project (operating rules, priority order for conflicts, which skill to use when, minimum frontend requirements, and the `EdgeFetchError`/`shouldPersistLessonQuery` lesson-access rules). `PRODUCT.md` (users, purpose, constraints) and `DESIGN.md` (colors, type, spacing, shape tokens) are the confirmed sources for product and visual decisions respectively and override generic habits or skill defaults. This file only adds commands and architecture notes that `AGENTS.md` does not cover.

## Commands

Package manager is **bun** (CI uses `bun install --frozen-lockfile`); `bun.lock`/`bun.lockb` are committed. `npm` also works locally (`package-lock.json` is present) but prefer bun for parity with CI.

```bash
bun install
bun run dev              # vite dev server on :8080
bun run build             # production build (runs sitemap generation first via `prebuild`)
bun run typecheck         # tsc --noEmit for app + node tsconfigs — run both, CI runs both
bun run lint               # eslint .
bun run test                # vitest run (single run, CI)
bun run test:watch          # vitest watch mode
```

Run a single test file or test name with vitest directly, e.g.:

```bash
bunx vitest run src/test/plannerSchedule.test.ts
bunx vitest run -t "nome del test"
```

Visual/browser checks (puppeteer-core against the pre-built app, isolated from the real backend via mocks):

```bash
bun run visual:check        # scripts/visual-check.mjs — screenshots at 320/360/375/390/768/820/1024/1440px
```

The GitHub Actions workflow that must stay green is `.github/workflows/frontend.yml`: `typecheck` → `test` → `build`, in that order, on Node 24 / bun 1.3.14.

## Architecture

### Two separate Vite worlds

- `vite.config.ts` — the real app: React + SWC, Tailwind, shadcn/ui, the Lovable MCP dev-server plugin, and `vite-plugin-pwa` with `injectManifest` using `src/sw.ts` as the service worker source. `allowedHosts: true` is dev-only for remote preview.
- `vite.visual.config.ts` — a fully isolated fixture build (`configFile: false`, its own `root`, `envPrefix: "VISUAL_"`) used only by `scripts/visual-check.mjs` and `src/visual-preview/`. It aliases real hooks/contexts (auth, focus, subscription, lessons, edgeFetch, supabase client, …) to deterministic mocks in `src/visual-preview/mocks/`, so visual snapshots never hit the network or real backend. When changing a hook/context that has a mock counterpart there, check whether the mock needs updating too.

### Backend: Supabase (direct — migrated off Lovable Cloud)

There is no local backend to run. The project ran on Lovable Cloud originally but **migrated to a directly-managed Supabase project** on 2026-12-12 (project ref `hckdunneusrjrplkftsb`, org `Erga`). Per `AGENTS.md`, **Lovable is now excluded as a way to modify anything** (no edits or prompts through the Lovable chat) — after the migration, changes made through Lovable reset the `user_id` columns across tables, requiring a manual re-fix every time. **The one thing the user does on Lovable is the "Publish" button**, which publishes the frontend from `main`: after a merge, remind them to press Publish so client changes become visible. Deploy Edge Functions and apply migrations **directly** with the Supabase MCP tools (`mcp__Supabase__deploy_edge_function`, `mcp__Supabase__apply_migration`, `mcp__Supabase__list_edge_functions`, …) when this session has them connected — check with `mcp__Supabase__list_projects` first. Treat each deploy/migration as a production action on a shared system: confirm with the user before running it, same as any other hard-to-reverse change. After deploying, also commit and push the matching source under `supabase/functions/` so the repo and the live function stay in sync.

- `src/integrations/supabase/client.ts` — the Supabase client; `types.ts` is generated DB types (do not hand-edit).
- `src/lib/edgeFetch.ts` — the single entry point for calling Supabase Edge Functions from the client. Handles token refresh (proactive refresh when expiry <60s away), retries 429/502/503/504 with exponential backoff, retries network `TypeError`s up to 3 attempts, and retries exactly one 401 after a session refresh before signing out. Non-network errors (400/402/500, quota limits) are never retried — re-POSTing would duplicate data/burn quota. Preserve `EdgeFetchError`'s HTTP `status` in any code that touches this path; lesson reads/prefetches must surface — not retry or throw into an error boundary — access-limit statuses so the reader can recover.
- `supabase/functions/*` — the actual Edge Functions (Deno), one directory per function (e.g. `generate-lessons`, `generate-plan`, `lesson-chat`, `study-tutor`, `cognitive-profile`, `push-dispatch`). `supabase/functions/_shared/` holds shared code and email templates. `supabase/functions/mcp/` is the deployed counterpart of `src/lib/mcp/`.
- `drizzle/schema.ts` + `drizzle/migrations/` — Drizzle is used for schema definition/typing against the Postgres DB; `drizzle.config.ts` reads `LOVABLE_DB_MIGRATION_URL` (name is legacy from before the migration). Apply migrations directly via `mcp__Supabase__apply_migration`, not through Lovable.

### Backlog: discussed, deliberately deferred (not yet built)

- **Native figures/charts beyond PDF.** `upload-pdf` extracts text from PPTX/ODT/ODP (see `_shared/officeXml.ts`) but drops everything that isn't text, same as it already does for DOCX images. Two different follow-ups, not one: (1) images *embedded* as actual files in the zip (`ppt/media/*`, `Pictures/*`, …) and PPTX/ODT/ODP tables (DOCX already gets pipe-table Markdown via `docxMarkdown.ts`) would be a low-effort extension of the existing extractors — no new infra. (2) Charts/diagrams drawn *natively* with the PowerPoint/Impress drawing tools (not pasted images) aren't image files in the zip at all; reading those would need to render the slide to an image the way `pdfjs` does for PDF pages in the `extract-lesson-figures` pipeline, which a Deno Edge Function can't do on its own — it would need an external rendering service (e.g. headless LibreOffice in its own container), a real infra addition, not a parser tweak.
- **Audio as study material.** Not an accepted format today. Would need the async pattern already used for PDF/images (`processing_status: pending/processing/completed` + a background trigger), not the synchronous path the current text formats use — transcribing a real lecture can take minutes. Would also need a new tier in the AI fallback chain in `_shared/vision.ts` dedicated to transcription (e.g. OpenAI Whisper); the main complication is that transcription APIs cap size/duration per call, so a long recording would need chunking and stitching the transcript back together.

- **Payments (Paddle), customer portal and text-to-speech Edge Functions — removed from the repo on 2026-12-26.** `customer-portal`, `get-paddle-price`, `payments-webhook`, `text-to-speech` and their only shared helper `_shared/paddle.ts` were never deployed to the Supabase project after the migration off Lovable Cloud, so they were deleted until the features are really built (DB + frontend). Restore from git history: the last commit that contains them is `3801dc5` (e.g. `git checkout 3801dc5 -- supabase/functions/payments-webhook supabase/functions/_shared/paddle.ts`). **The frontend still contains the call sites** (`src/lib/paddle.ts` → `get-paddle-price` / `customer-portal`, used by `usePaddleCheckout`, `SettingsPlanCard`, `SubscriptionSheet`; `InterrogazioneView` → `text-to-speech`, caught and silent), but the payment buttons ("Passa a Pro", "Gestisci abbonamento") and the sandbox banner are hidden behind `PAYMENTS_ENABLED` in `src/lib/paymentsAvailability.ts`, currently `false`: set it to `true` only after the functions are restored and deployed. Free users therefore cannot upgrade for now (Pro = `user_profiles.is_beta_tester` or an active subscription, see `user_is_pro`), while the server still enforces the Free limit of 10 courses per week (DB trigger `enforce_free_course_limit_trg`). There is no longer any limit on how many lessons of a course a Free user can read (the old "5 lessons per course" limit was removed on 2026-12-26). The DB side (`subscriptions` table, `user_is_pro` RPC) is untouched. Things to know when re-adding them:
  - The Paddle code went through Lovable's connector gateway (`connector-gateway.lovable.dev/paddle`, `LOVABLE_API_KEY` + `PADDLE_{SANDBOX,LIVE}_API_KEY`), which conflicts with the "Lovable excluded" rule above: talk to the Paddle API directly (or decide explicitly to keep the gateway).
  - `payments-webhook` authenticates by Paddle's signature (`PAYMENTS_{SANDBOX,LIVE}_WEBHOOK_SECRET`), so it must be deployed with `verify_jwt = false` — add `[functions.payments-webhook] verify_jwt = false` to `supabase/config.toml` (the CLI default is `true` and would make Paddle's calls fail). Edge Function secrets are set from the Supabase dashboard, never in chat or in the repo.
  - `text-to-speech` used Azure (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`) with Lovable's AI gateway as fallback, and answers 503 when neither is configured.
  - New functions must follow the conventions in this file: `checkRateLimit` from `_shared/rateLimit.ts`, session identity from `validateAuth`, ownership checks from `_shared/ownership.ts`, and a two-user negative test in `src/test/authz/`.

### Object-level authorization (Edge Functions)

Edge Functions use the service-role key, so Postgres RLS does **not** protect them: every record reached through an id that comes from the client must be checked against the identity from the verified session (`validateAuth`), never against body fields (`userId`, `user_id`, roles…). Use `supabase/functions/_shared/ownership.ts` (`ownerIds`, `ownsRecord`, `ownedIds`, `isOwnStoragePath`) and always scope queries/updates/deletes with `.eq("user_id", userId)` (or `.in("user_id", ownerIds(...))` for legacy email-keyed rows). References stored on a user's own row (`context_id`, `evaluation_id`, storage paths) must be verified too: the RLS insert policies only check `user_id`, so a client can write rows that point at someone else's records. The MCP tools in `src/lib/mcp/tools/` filter by the user id taken from the token for the same reason.

Cross-account tests live in `src/test/authz/`: they run the **real handlers** of the functions in vitest against an in-memory database with two users (Alice/Bob), via aliases in `vitest.config.ts` for the Deno/esm.sh imports. When you add or change an endpoint that reads, updates or deletes a record, add a negative test there (Bob attacks Alice's ids; assert denial, no leak in the response, Alice's state unchanged) and a positive one for the legitimate owner.

Rules added after the 2026-12-27 audit (see "Session reports" below):

- **Privileges are decided by the database, never by the client.** `user_profiles.is_beta_tester` / `generation_count` are not writable by `authenticated` (column-level grants) and are forced back by `BEFORE INSERT`/`BEFORE UPDATE` triggers unless the caller is `service_role`. The Pro-only planner fields (`lessons_per_block`, `short/medium/long_break_min`) are enforced by trigger `enforce_planner_pro_columns_trg` on `planner_settings`. Client checks such as `usePlannerSettings` are UX only. When adding a Pro-only field or a counter, add the same server-side guard and a case in `src/test/privilegedSql.migration.test.ts`.
- **`anon` has no table privileges** (default privileges revoked). New tables must be reachable only through RLS for `authenticated` or through the service role. New `SECURITY DEFINER` functions: `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` and grant to `service_role` only.
- **Shared secrets** (preview keys, webhooks) are compared with `timingSafeEqualStrings` (`_shared/secretCompare.ts`), never `===`; an unset secret denies everyone.
- **Every Edge Function must either call `validateAuth` or be declared in `NON_SESSION_FUNCTIONS`** in `src/test/authz/privilegedSurface.test.ts`, together with its mechanism and its `verify_jwt` value in `supabase/config.toml` (functions without a Supabase JWT must be listed there with `verify_jwt = false`, otherwise a CLI redeploy breaks them).
- **Public endpoints that cost money fail closed** (`generate-lessons-demo` answers 503 if its rate-limit check fails). The generic `checkRateLimit` is still fail-open by design.
- **Server-side fetches of image URLs** go through `isWikimediaImageUrl` (only `https://upload.wikimedia.org`), and bodies are read with a byte cap.

### Server-side templates (audit 2026-12-29)

Edge Functions render only **fixed** React Email templates (`_shared/email-templates/*.tsx`, `_shared/transactional-email-templates/`); there is no template engine, `eval`, `new Function` or `dangerouslySetInnerHTML` server-side. User values enter only as props (React escapes them) and never as template source, name or expression. Rules: pick templates with `pickOwn` (own keys only, so `constructor`/`__proto__` are not templates), pass props through `sanitizeTemplateData` (primitives only), build `mailto:` links with `mailtoHref`, clean free text with `safeTemplateText` (all in `_shared/emailSafe.ts`). Guarded by `src/test/emailTemplateInjection.test.ts` (hostile `{{ }}`, `${}`, `<%= %>`, `<script>` stay text; source scan bans eval helpers and template engines); vitest aliases `npm:react`/`npm:@react-email/components` to a stub in `src/test/authz/stubs/reactEmail.tsx`. Not deployed yet: `auth-email-hook` and `send-welcome-email` (via `send-email.ts`) need a deploy with the owner's OK. Out of scope: client `CodeRunnerWidget` (`new Function` in a Worker, see above).

### Process execution (audit 2026-12-28)

The app, `src/` and every Edge Function spawn no processes. Where a process is unavoidable (`scripts/visual-check.mjs`, the vendored `impeccable` skill in `.agents/`, `.claude/`, `.github/skills/impeccable/scripts/`): no shell (`shell: true`, `exec`, `cmd.exe /c`, `sh -c` are banned), argv arrays only, strict allowlists (`lib/safe-exec.mjs`: `parseAllowlistedCommand`, `validateModelName`, `validateEffort`, `validateLoopbackHttpUrl`), and an allowlisted child environment (`scrubEnv`, `scripts/safe-env.mjs`). Guarded by `src/test/processExecution.test.ts` (hostile-metacharacter matrix, real-child argv proof, source scan, byte-identical vendored copies, CI `run:` scan). The vendored edits are local: re-apply them if the skill is updated. The gitleaks download in CI is pinned by SHA-256. Residual, not changed: `CodeRunnerWidget` runs user JavaScript in a same-origin blob Worker (2.5 s timeout) that can still reach `fetch`/IndexedDB; the Impeccable agent runner still uses `--dangerously-bypass-approvals-and-sandbox` by design.

### MCP server exposed by the app itself

`src/lib/mcp/index.ts` defines an MCP server (`@lovable.dev/mcp-js`, OAuth-protected via the Supabase Auth issuer) exposing the user's own study data as tools: `list_study_contexts`, `get_study_context`, `list_lessons`, `get_lesson` (implementations in `src/lib/mcp/tools/`). This lets external MCP clients read a signed-in user's materials/lessons. Don't confuse this with the Claude Code MCP tooling available to the assistant — it's app code, built and deployed like any other feature.

### Client data flow

- `QueryClient` (`src/App.tsx`) is wrapped in `PersistQueryClientProvider` with a `localStorage` persister (`erga-query-dispensa-v1`, 24h `maxAge`). Only queries matching `shouldPersistLessonQuery` (`src/lib/lessonQueryPersistence.ts`: queryKey `["lessons", ...]` AND `status === "success"`) are dehydrated to storage — pending/error states must never leak into the persisted cache, since query keys embed the user id and a failed/pending entry could resurrect stale or cross-user state on reload.
- Routing is `react-router-dom` in `src/App.tsx`. Everything except `Landing` is lazy-loaded so the public landing page doesn't pull in the authenticated app shell. `/app` is the authenticated shell (`ProtectedRoute` + `Index`); settings pages are **child routes** of `/app` (not sibling routes) specifically so `Index` stays mounted — with its active tab, scroll position, and query cache — while the user is inside Settings. Don't turn settings back into top-level routes.
- Context providers nest in a fixed order in `App.tsx`: Query persistence → Tooltip → Auth → SaveStatus → Theme → Accessibility → MotionPreferences → Focus → Router. `FocusSessionSheets` (overrun/early-finish/no-space sheets) lives inside the router so it can navigate.

### Domain structure under `src/`

- `src/lib/planner/` — the study-plan scheduling engine (conflicts, deviation detection, time estimation, free-time computation, replanning, reading-speed tracking). `src/lib/focus/` is the Focus-session runtime layer (slot overrun handling, deviation prompts) and composes with the planner.
- `src/contexts/FocusContext.tsx` + `src/hooks/useSlotOverrun.ts`, `useDeviationPrompt.ts`, `useAutoReplan.ts` — the live Focus-session state machine the sheets in `FocusSessionSheets` render against.
- `src/lib/cognitiveArchetype.ts` / `cognitiveQuestions.ts` — the cognitive-profile model referenced in `PRODUCT.md` (Logica, Memoria, Focus, Lessico, Calma, Pratica); backed by the `cognitive-profile` Edge Function.
- `src/components/{piano,pratica,studio,focus,home,onboarding,profile,settings}` map roughly 1:1 to the app's main feature areas (piano = study plan, pratica = practice/exercises, studio = lesson reading/study). `src/components/landing/` is the public marketing page (exempt from the Impeccable design-system detector per `.impeccable/config.json`, and from `design-taste-frontend` restrictions per `AGENTS.md` — it's the one surface where marketing-style anti-template rules apply).
- `src/i18n/` — i18next, locales in `src/i18n/locales/{it,en}.json`. Italian is the primary/default locale; keep both in sync when adding strings.
- `src/pages/legal/` — Privacy/Terms pages; `src/lib/legal.ts` likely centralizes copy/versioning for these — check before duplicating legal text.

### Design system enforcement

`.impeccable/config.json` configures the Impeccable mechanical detector for this repo (`buildPath: "code"`). It currently ignores `src/test/**` and `src/components/landing/**`, and has explicit allowances for Geist/Geist Mono (required per `DESIGN.md`) and existing planner "side-tab" lane markers in `src/index.css`. When running Impeccable's detector per `AGENTS.md` §3, respect these existing ignores rather than re-flagging them.

### Env vars

`.env.example` documents the required vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY` (must all point at the *same* Supabase project, or auth "succeeds" against the wrong project's data) and `VITE_PAYMENTS_CLIENT_TOKEN` (Paddle, non-secret). Mode-specific values belong in `.env.development`/`.env.production`, loaded by Vite after `.env`.

### Secrets policy (scan 2026-12-27)

The client bundle may contain only public identifiers: the four allowlisted `VITE_*` vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PAYMENTS_CLIENT_TOKEN`) plus the VAPID *public* key. Everything private (service-role key, AI/Resend/Azure keys, `VAPID_PRIVATE_KEY`, webhook secrets, DB URLs) lives only in Supabase Edge Function secrets (`Deno.env.get`), set from the Supabase dashboard — never in chat, the repo or a `VITE_` var. Guards: `src/test/noClientSecrets.test.ts` (source + `.env*`), `node scripts/check-bundle-secrets.mjs dist` after `build` (bundle + source maps; runs in CI), gitleaks job with `.gitleaks.toml`, and `build.sourcemap: false` in `vite.config.ts`. Adding a new `VITE_` var means adding it to `ALLOWED_VITE_VARS` in `scripts/secret-patterns.mjs` — only if it is genuinely public. The scan found no private credential in tree, build or git history, so nothing needed rotating. The only hardcoded secret-like values were the IP-hash salts of the rate limiters; they now come from the Edge Function secret `IP_HASH_SALT` (falls back to the old public constants when unset, so set it from the Supabase dashboard).

## Pending manual checks

The canonical list is **`AGENTS.md` §8 "Prove pratiche in sospeso"** (Italian, with status per item). Summary: (1) Supabase Auth **Send Email hook** — is it on, and does `SEND_EMAIL_HOOK_SECRET` exist? Unknown (the MCP cannot read Auth settings or secrets; logs show no auth emails/hook calls in the last 24h, 14 users, last signup 2026-10-29) — high priority; (2) `EMAIL_PREVIEW_KEY`; (3) app smoke tests: signup/login, profile save, planner Free vs Pro, demo password breach check, web-search course with images, upload + delete a course (rename a new course: done 2026-12-27); (4) a live escalation attempt with a throw-away user; (5) the 503 branch of the demo; (6) existing Pro users still Pro; (7) CI `bun install --frozen-lockfile` vs outdated `bun.lock`; (8) systematic diff live catalog vs `supabase/migrations/`. When working on security/auth/email, remind the user of the open items; when one is done, record the result in `AGENTS.md` §8 and here, never delete it.

## Session reports

Newest first. Each entry says what was done, what went wrong, what is still unverified. Do not delete entries; add a new one.

### 2026-12-28 — Query-filter / operator-injection audit (input shape)

**Scope.** "NoSQL query audit" applied to this stack: Postgres via supabase-js/PostgREST, so the risk is a body value that is not the expected scalar (`{"$ne":null}`, arrays, `"x,id.neq.0"`) changing a filter or write. Audited every Edge Function, the MCP tools and the client's direct table access.

**Already safe.** No `.or()`/`.filter()`/`.match()`/raw SQL/template-built identifiers anywhere; `ilike` only through `emailLikePattern` with the JWT email; identity only from `validateAuth` (its body argument is unused); every id-based query is also scoped by `user_id` or `ownsRecord`; writes are built from explicit fields (`save-event/validate.ts`, MCP zod `uuid()`). No authorization bypass found.

**Gap fixed: input shape.** Ids/keys from the body reached `.eq/.in/.insert` without a type check (object → `eq.[object Object]`, or 22P02 → 500; unbounded JSON/keys). New `supabase/functions/_shared/inputGuards.ts` (`uuidOrNull`, `optionalUuid`, `uuidList`, `boundedString`, `finiteInt`, `plainRecord`, `jsonWithinSize`, `userDataKey`) applied after `validateAuth` (so unauthenticated callers still get 401) in `get-lessons`, `generate-lessons`, `generate-exercises`, `chat`, `interrogazione`, `study-tutor`, `scientific-gym`, `extract-pdf`, `extract-lesson-figures`, `upload-pdf` (form field), `save-event` (delete ids, update id), `user-data` (key regex, 64 KB value cap), `user-profile` (strict scalars, `plainRecord` for levels/goals, no `String()` coercion), `push-subscribe` (https endpoint, bounded keys). `extract-pdf` also compares the service-role bearer with `timingSafeEqualStrings` and requires `fileName`/`filePath` to be strings (a one-element array used to pass the ownership check after `String()`). Invalid shapes answer **400** (`user-data` oversize: 413); `null` text fields in `user-profile` are skipped, not rejected.

**Tests.** `src/test/inputGuards.test.ts` (unit); `src/test/authz/operatorInjection.test.ts` (real handlers, Alice/Bob: 12 hostile shapes × 20 id/key fields, filter log asserting no non-scalar value ever reaches the DB client, mass assignment, five no-session variants, positive controls); `fakeDb.ts` now records `filterLog`; new source guards in `sqlInjection.test.ts`. Against the pre-change handlers 182 of the new tests fail; with the changes all pass. Two older tests (`extractUnsuitableMaterial`, `generateRejectedPlan`) load handlers with hand-injected dependencies and used `contextId: "ctx"`: they now inject `inputGuards` and use a real UUID.

**Deploy status (2026-12-28): complete, 14 of 14 live; merged to `main` with PR #178.** Every function touched by this audit runs the code of this branch on project `hckdunneusrjrplkftsb`, all with `verify_jwt` unchanged (true).
- *Through the Supabase MCP, as single esbuild bundles of the branch code (types and comments stripped), eleven functions:* `user-data` v9, `push-subscribe` v9, `user-profile` v9, `get-lessons` v11, `save-event` v11, `upload-pdf` v10, `extract-lesson-figures` v8, `extract-pdf` v9, `interrogazione` v8, `study-tutor` v8, `chat` v9. The last six were copied by hand in pieces (the MCP takes file contents inline and the tool output cap is ~30 KB), so a transcription slip is possible there.
- *With the Supabase CLI, run by the owner inside proot-distro (Debian) on Android, three functions:* `generate-exercises` v9, `scientific-gym` v8, `generate-lessons` v21 (`supabase functions deploy <name> --project-ref hckdunneusrjrplkftsb --use-api`). Prefer this route for large functions: it reads the files directly, nothing is retyped.
- *Probes after each deploy:* 401 from the gateway without credentials; with the anon key, the function's own auth error (401, or the pre-existing 500 for `user-profile`, `generate-exercises`, `generate-lessons`); `scientific-gym` answers 400 `contextId richiesto` to an operator object; `extract-pdf` verified that the anon key is not accepted as the service key. The 400/413 validation paths need a real user session and were **not** exercised live.
- *Note:* `extract-pdf` carries the constant-time service-key check and the `filePath` string fix.
**Not done / unverified.** A smoke test of the published app is still pending: save the profile, open a lesson, add/delete planner events, generate exercises (also the `uploaded_files` / `interests` user-data keys, which match the key regex). `cognitive-profile` was left as is (explicit fields, scores clamped to integers). Client-side direct writes (`usePlannerSettings`, `readingLog`) pass their own payloads under RLS and were not changed. Pre-existing and untouched: the Geist design test, the `noClientSecrets.test.ts` unused `@ts-expect-error`, `no-var` lint in the generated `mcp/index.ts`. The owner should revoke the Supabase access token created for the CLI deploy.

### 2026-12-27 (sera) — Secondo giro sui campi di privilegio (migrazione `20261227120000`)

**Inventario.** Nell'app non esistono ruoli, organizzazioni, `is_admin`, `user_roles` né metadati scritti dal client (`signUp`/`updateUser` non passano `data`). I campi di privilegio sono: `user_profiles.is_beta_tester/generation_count`, righe di `subscriptions`, campi Pro di `planner_settings` (già chiusi da `20261227090000`) e `study_contexts.is_demo`. Sul live `authenticated` aveva anche grant di scrittura pieni su `subscriptions`, `user_age_checks`, `demo_rate_limits` (protette solo dalla RLS) e poteva scrivere `study_contexts.is_demo`.

**Cambiato.** Migrazione `20261227120000_lock_remaining_privilege_fields.sql`: revoca scritture client su quelle tre tabelle; su `study_contexts` niente INSERT dal client e UPDATE solo di `file_name`, `cover_image_url` (le uniche colonne che il client scrive); trigger `prevent_privileged_context_flags_trg` forza `is_demo`. Test: `src/test/lockRemainingPrivilegeFields.migration.test.ts` (PGlite, 13), `src/test/authz/privilegeEscalation.test.ts` (8: endpoint con body avvelenato, azioni di promozione inesistenti, guardie sul sorgente). **Workflow admin autorizzato = solo service role / SQL dell'operatore**, nessun endpoint.

**Da fare / non verificato.** La migrazione va applicata al live con OK esplicito (`mcp__Supabase__apply_migration`), poi smoke test: creare un corso, rinominarlo, cambiare copertina da utente Free. Non esclusi altri stati di pipeline scrivibili dal client (`study_contexts.processing_status/generation_*`, `exercise_jobs.status`, `mini_lessons.is_generated`): non danno privilegi, lasciati fuori. `is_demo_admin()` usa ancora l'email fissa `admin@example.com` (solo service_role, nessuna policy la usa).

### 2026-12-27 — Server-side authorization audit (PRs #168, #169, #170)

**Scope.** Audit of every route, Edge Function, RPC and "admin" surface, comparing the repo with the *live* Supabase project (`hckdunneusrjrplkftsb`, read-only catalog queries). There is no admin role in the app: the privileged surfaces are shared-secret endpoints (`push-dispatch`, `preview-transactional-email`, `auth-email-hook` `/preview`, Resend webhook), service-only SQL functions, the internal `extract-pdf` action, and the DB role `cfo_readonly`.

**Main finding (critical).** The live database did not match `supabase/migrations/`: after the move off Lovable the schema was "reconstructed" and the hardening migrations (e.g. `20260801213709`) were never applied. `authenticated` could write `user_profiles.is_beta_tester`/`generation_count`; only a BEFORE UPDATE trigger existed, so `DELETE` own profile + `INSERT ... is_beta_tester=true` made anyone Pro (and bypassed the 10 courses/week limit) with a plain PostgREST call. Also: Pro-only planner settings enforced only in the client; `anon` had all privileges on every public table (RLS was the only barrier); `enforce_free_course_limit()` executable by anon/authenticated; `config.toml` missing `verify_jwt=false` for `handle-email-events` and `check-password-breach`; `generate-lessons-demo` fail-open; non-constant-time secret compare in the two preview endpoints.

**What was changed**
- PR #168: migration `20261227090000_server_side_privilege_enforcement.sql` (column grants, `BEFORE INSERT` trigger, `enforce_planner_pro_columns_trg`, anon revoked, EXECUTE revoked), `_shared/secretCompare.ts`, demo fail-closed (503), `config.toml`, leaked-password check also in `DemoFlow.tsx` and `ChangePassword.tsx` (`src/lib/passwordBreach.ts`). Tests: `src/test/privilegedSql.migration.test.ts` (PGlite, 19), `src/test/authz/privilegedSurface.test.ts` (56, default-deny matrix), `src/test/passwordBreachCheck.test.tsx` (7).
- PR #169: `web-search`/`wiki-image` only download from `upload.wikimedia.org` (also after redirects), 4 MB streaming cap. No user-exploitable SSRF existed (host fixed, `lang` limited to it/en, image URLs come from Wikipedia API responses); this is defense in depth. Tests: `src/test/authz/webSearchSsrf.test.ts`, `src/test/wikimediaThumb.test.ts`.
- PR #170: gallery anti-logo filter now looks at the file name only (`isDecorativeImageFile`). The old regex ran on the whole URL, which always contains "wiki", so every gallery image was dropped and courses only got the main image. Courses can now have up to `MAX_IMAGES` = 3 images.

**Applied to production (with the owner's explicit OK each time).** Migration `server_side_privilege_enforcement` (verified on the catalog: column privileges, both profile triggers, anon has 0 table privileges, advisor warning on `enforce_free_course_limit` gone). Edge Functions deployed through the Supabase MCP: `preview-transactional-email` v4, `generate-lessons-demo` v5, `wiki-image` v7, `web-search` v7, `auth-email-hook` v4. Each was probed after deploy (401 without credentials, own error message with the anon key). Repo `main` and live are aligned for the code touched.

**Errors, limits and how they were handled**
- `bun install` failed in the container (lockfile points at a blocked mirror, `europe-west4-npm.pkg.dev`, proxy 403) → used `npm ci` (registry.npmjs.org is allowed) and restored `bun.lock`. Side finding: `bun install --frozen-lockfile` fails because `bun.lock` is out of date with `package.json` (`motion` was added) — CI uses frozen bun, so check it.
- Tests initially failed for test-side reasons: PGlite `service_role` needs `BYPASSRLS` (as on Supabase); a duplicate `auth.uid()` definition; the first SSRF test used URLs containing "wiki", which the old gallery filter dropped before the allowlist could act — that is how the filter bug was discovered; a stream-size assertion was too tight. All fixed in the tests, no production code was weakened. The new gallery tests were checked to fail with the old filter.
- A mistyped anon key in a `curl` produced a misleading 401 → re-fetched the key with `get_publishable_keys` and repeated the probe. Copy keys programmatically, never retype them.
- The worker restarted in the middle of the `web-search` deploy; the state was re-read (`wiki-image` already v7) and the work resumed. Always re-read live state after a restart.
- Deploying through the MCP means re-sending **every file** of a function (no partial deploy), with relative names such as `../_shared/x.ts`. Procedure used: read the live source with `get_edge_function`, change only what is needed, copy the rest verbatim, then probe. The live copies are comment-stripped versions of the repo files, with the same logic. For `web-search` the shared `ai/mistral/gemini/usage/aiUsage/language/rateLimit/auth` files were copied from the live copies of `generate-lessons-demo` and checked only by size, not diffed.
- Full test suite: `src/test/appShellDesignSystem.test.ts` ("usa Geist per la UI...") fails on `main` too, unrelated. `eslint` reports 6 `no-explicit-any` in `supabase/functions/_shared/wikipedia.ts`, also pre-existing.
- Supabase **Leaked password protection is Pro-plan only** (the project is on Free). Replaced by the client-side check against HaveIBeenPwned through `check-password-breach` in registration, demo signup and change password. It can be bypassed by calling the Auth API directly, and it fails open if HaveIBeenPwned is down.
- The MCP cannot read Auth settings or Edge Function secrets, so the state of the Auth "Send Email" hook is **unknown** (see below).
- Several functions answer **500** instead of 401 when called with the anon key (`validateAuth` throws and the generic catch turns it into 500). Pre-existing, left as is; access is still denied.

**Still to verify by hand (not done in this session)**
1. Supabase dashboard → Authentication → Auth Hooks → **Send Email**: is it enabled and pointing at `auth-email-hook`? If yes, `SEND_EMAIL_HOOK_SECRET` must exist in Edge Functions → Secrets (value shown in the hook panel, `v1,whsec_...`). Today a call without signature returns 500 "Server configuration error", i.e. the secret is not set. If the hook is on and the secret is missing, every signup/recovery/magic-link email fails. Evidence so far: 14 users, last created 2026-10-29, no auth emails since the migration, no hook calls in the logs. Test: press "Password dimenticata?" with a real address and ask Claude to read `function_edge_logs` for `auth-email-hook`.
2. `EMAIL_PREVIEW_KEY` is not set either (preview denies everyone, correct, but nobody can use it).
3. Smoke tests of the published app: registration and login; saving the profile (watch for `permission denied for column`); planner settings as a Free user (Pro fields must stay at defaults) and as a Pro user (must save); demo signup and change password with `password123` (must be refused) and with a strong password (must work); create a course from a web search on a photo-rich topic (up to 3 images) and ask the chat for an image.
4. A real end-to-end escalation attempt with a throw-away user over PostgREST (`DELETE` + `INSERT` with `is_beta_tester=true`): only the catalog and PGlite were checked, not a live call.
5. The 503 branch of `generate-lessons-demo` (rate-limit check failing) was never exercised live; no real demo generation was run (it spends AI credits).
6. Users who were already Pro (`is_beta_tester=true` or an active subscription) must still be Pro and able to save Pro planner fields.

**Open items / suggestions**
- The live DB was reconstructed: only the objects touched here were verified against the repo. Other hardening in `supabase/migrations/` (e.g. `20260524*`, `20260703*`) may also be missing live — worth a systematic diff of live catalog vs migrations.
- Direct PostgREST inserts only check `user_id` on RLS, not references like `context_id`; mitigated in Edge Functions by `_shared/ownership.ts`, not in the DB (possible composite FKs or consistency triggers).
- Public Wikimedia gallery images now flow into courses: if unwanted files appear, narrow `DECORATIVE_FILE_RE` in `_shared/wikimediaThumb.ts` or lower `MAX_IMAGES`.
- Deployed `_shared/auth.ts` copies on live differ in comments from the repo; the repo now also exports `timingSafeEqualStrings` from it.
