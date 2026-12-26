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
