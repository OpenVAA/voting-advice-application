# Phase 269: StaticSettings Pruned — Research

**Researched:** 2026-12-17 on `caae60930`
**Confidence:** HIGH (every finding read from the tree; no external library question)
**Mode:** inline (no subagent tool in the planning session); the researcher, pattern-mapper, planner and checker roles were performed in one session and recorded separately.

## Summary

`StaticSettings` has seven top-level keys today: `admin`, `appVersion`, `dataAdapter` (`{ pageSize }`), `colors`, `font`, `supportedLocales`, optional `publisherLogo`. Two leave: `dataAdapter` (STATIC-03) and `publisherLogo` (STATIC-06). `colors` and `font` stay as they are until v2.20 BRAND-01/02 reach this base (STATIC-04/05, held). The pool rule for locales is already enforced on read and in one of two application writers; the second writer (`createProject`) has a gap.

**Primary recommendation:** five plans, linear (one shared writer file and one shared resolver file): page-size constant and guards (01), logo removal and the five-key pin (02), the `createProject` pool check (03), docs (04), orchestrator full run (05). No migration.

## Findings

### F1. Page size readers (STATIC-03)
- `staticSettings.dataAdapter.pageSize` is read 11 times, all inside `apps/frontend/src/lib/api/adapters/supabase/`: `supabaseDataProvider.ts` lines ~425, 466, 483, 536, 727; `supabaseAdminWriter.ts` lines ~1166, 1175, 1255, 1392, 1560, 1569. All pass it as `{ pageSize, label }` to `fetchAllRows` (`packages/app-shared/src/utils/fetchAllRows.ts`), which takes the page size as an argument and needs no change.
- Text readers of the same value: `scripts/lib/static-settings.mjs#readPageSize` (a brace-depth line read inside `dataAdapter: {`), used by `scripts/assert-hosted-settings-parity.mjs` (channel `staticSettings`, flag `--static-settings`, three-way `maxRows` comparison at ~857–953 and ~1364) and by `infra/scripts/probe/expected.mjs` (`EXPECTED_PATHS.staticSettings`, `maxRows.pageSize`) with `infra/scripts/probe/checks.mjs` (`api.max-rows` finding texts name `staticSettings.ts` and `pageSize`).
- Tests of those readers: `scripts/fixtures/hosted-settings-parity/cases.mjs` (`CORRECT_STATIC` at ~171, case "pageSize changed" at ~526, the inputs object at ~387), `scripts/tests/hostedSettingsParityGate.test.ts`, `infra/scripts/probe-hosted.test.ts` (path list at ~384, `maxRows` cases at ~690–735).
- Docs and comments naming it: `CLAUDE.md:192`, `apps/docs/.../configuration/static-settings/+page.md:9,21`, `.../deployment/hosted-settings/+page.md:13,81`, `.../frontend/data-api-and-adapters/+page.md:61`, `supabaseDataProvider.test.ts:3563` comment, `apps/supabase/supabase/config.toml:18–28` comment (stale "keeps 1000" and a `.planning/todos` path).
- `max_rows` sources: `config.toml` `[api] max_rows = 50000`; `hosted-settings.json` `api.max_rows: 50000`. `infra/envs/scratch/supabase/faults.tf` sets 500 deliberately (the probe's fault root) and is not a source.

### F2. The overlay resolver
- `resolveStaticSettings` rejects an overlay setting `dataAdapter` with a message about the hosted-settings guards (`resolveStaticSettings.ts`), tested in `resolveStaticSettings.test.ts:41`. After the key leaves the schema the strict schema rejects it anyway, but only as an unknown key. A named message saves a deployment a lookup (Q3).
- `packages/app-shared/tsup.config.ts` merges `instance/staticSettings.json` at build and calls the resolver; no change needed.

### F3. Logo (STATIC-06)
- `publisherLogo` readers: `AppLogo.svelte` (three reads, the `isStaticTier` branch and its `alt` fallback `t('dynamic.appName')`), `AppLogo.svelte.test.ts` (static-tier cases), `staticSettings.schema.test.ts:46,57,120–136`, docs `instance/README.md:36,48,85,98`, static-settings page `:13`, generated AppLogo page.
- The per-project tier exists: `storedCustomization.schema.ts` `publisherLogo`, `supabaseDataProvider.ts:383` (`parseStoredImage`), `appCustomization.type.ts:15`.
- v2.20's `staticSettings.schema.ts` (on `origin/feat/voter-production-readiness`) has no `publisherLogo`: removal here reduces the eventual merge, it does not add to it.
- `AppLogo` is rendered by `apps/frontend/src/lib/layouts/main/Header.svelte` (every app's header).

### F4. Pool of locales (STATIC-06)
- Read tier: `effectiveProjectLocales(stored, pool, fallbackDefault)` (`apps/frontend/src/lib/i18n/projectLocales.ts`) drops stored entries outside the pool, logged once per project.
- Writers: `setProjectLocales` refuses via `isValidLocaleSubset` (`supabaseAdminWriter.ts:~1878`, helper at ~2008, `isOfferedLocale` from `#lib/i18n`). `createProject` (~1658) forwards `defaultLocale`/`locales` to `create_project` with no pool check; the RPC's `projects_locales_check` (`private.project_locales_valid`) checks only code shape, non-empty, no repeat, default in list. Outcome type already has `invalid-locales`.
- Database: `private.deployment_settings` (109-deployment-settings.sql) is the natural home of a DB-side pool, but it is written by `infra/scripts/bootstrap-deployment.sql` and `seed.sql`, not by the build that compiles the pool, so a DB copy would be a second source needing its own parity guard and a migration (Q1, non-★).
- Other callers that may write locales: dev-seed templates and `tests/` setup write through the service role or admin client for test data; they are fixtures, not application writers.

### F5. appVersion (STATIC-02)
- Readers: `persistedState.svelte.ts:210,226`, the about page's source link. Absent from `StoredSettingsSchema` and `DynamicSettings` (checked). Nothing to move; a pin test and docs suffice.

### F6. Downstream
- `deploy-nuortenvaalikone/instance/staticSettings.json` (read-only, 2026-12-17): `admin.email` and `supportedLocales` only. Its `instance/README.md:104` mentions the `dataAdapter` refusal (an upstream-mirrored file, updated by sync).

### F7. v2.20 BRAND-01/02 state
- Complete on v2.20 (`origin/feat/voter-production-readiness` `532b5f947`); not ancestors of `HEAD` (merge base `990f5f4ee`). Held, see CONTEXT.

## Pitfalls
- **P1** The line reader must not silently read a different number than the code uses (e.g. `50_000` or a computed value). The new frontend test imports the real constant; the line reader requires the exact form `export const SUPABASE_PAGE_SIZE = <digits>;` once and fails otherwise.
- **P2** Removing `publisherLogo` from the schema makes any existing overlay that sets it fail the build; the message must name the replacement (the project's app-customization logo).
- **P3** `AppLogo`'s `alt` fallback for the static tier (`t('dynamic.appName')`) disappears with the tier; the OpenVAA-logo alt stays. No new message key is added, so no locale work.
- **P4** The guard's CLI flag rename (`--static-settings` → `--page-size`) must be applied to every caller; only the guard's own usage text and its tests use it (grep found no other caller).

## Validation Architecture
See `269-VALIDATION.md`.
