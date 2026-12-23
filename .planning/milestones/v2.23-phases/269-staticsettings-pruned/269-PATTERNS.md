# Phase 269: Pattern Map

Each new or changed file, its role, and the closest existing analog to copy.

| File (new / changed) | Role | Analog to copy | Notes |
|---|---|---|---|
| `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts` (new) | one exported constant with TSDoc | `apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts` (a small constants module with TSDoc) | exact line form `export const SUPABASE_PAGE_SIZE = 50000;` (the guard's line read depends on it) |
| `apps/frontend/src/lib/api/adapters/supabase/pageSize.parity.test.ts` (new) | unit test reading repo files | `apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts` (parity test in the same folder); `infra/scripts/probe/expected.mjs#readMaxRowsJson` (JSON read of `api.max_rows`) | pure comparison function exported from the test-local scope or a tiny helper; the planted-mismatch case is an in-test fixture plus a recorded temporary edit |
| `scripts/lib/page-size.mjs` (renamed from `scripts/lib/static-settings.mjs`) | Node-only line reader | the file it replaces | `readPageSize(text)` keeps its `{ ok, value } / { ok, what }` shape |
| `scripts/assert-hosted-settings-parity.mjs` | guard, channel repoint | itself (`staticSettings` channel, `--static-settings`) | channel `pageSize`, flag `--page-size`, path `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, finding texts name `SUPABASE_PAGE_SIZE` |
| `scripts/fixtures/hosted-settings-parity/cases.mjs` | guard fixtures | its `CORRECT_STATIC` and "pageSize changed" case | `CORRECT_PAGE_SIZE` text; the case edits the constant |
| `infra/scripts/probe/expected.mjs`, `checks.mjs`, `probe-hosted.mjs` header, `probe-hosted.test.ts` | probe repoint | themselves | `EXPECTED_PATHS.pageSize`; finding texts |
| `packages/app-shared/src/settings/staticSettings.schema.ts`, `staticSettings.ts`, `resolveStaticSettings.ts` (+ tests) | schema prune, named refusals | the existing `dataAdapter` refusal in `resolveStaticSettings.ts` | a small `REMOVED_KEYS` map `{ key: replacement sentence }` checked before the merge |
| `packages/app-shared/src/settings/staticSettings.keys.test.ts` (new) or a case in `staticSettings.schema.test.ts` | five-key pin | `staticSettings.schema.test.ts` `issuePaths` style | `Object.keys(StaticSettingsSchema.shape)` equals the five, sorted |
| `apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts` | `appVersion` not per project | its own `expectTypeOf` cases | add: `'appVersion' extends keyof StoredSettings` is false, same for `DynamicSettings` (type-level, checked by `svelte-check`) and a runtime `StoredSettingsSchema.shape` check |
| `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte` (+ `.svelte.test.ts`) | two-tier logo | itself | remove `isStaticTier`; keep the OpenVAA-logo branch and its alt |
| `supabaseAdminWriter.ts` `createProject` (+ unit test) | pool check before request | `setProjectLocales` in the same file (`isValidLocaleSubset` then `{ type: 'invalid' }`) | answers the existing `invalid-locales` member |
| docs pages, `instance/README.md`, `CLAUDE.md` | describe the tree | 268-12's docs plan | one key table (default vs deployment-wide) |
| `269-05` orchestrator | full run, record | `268-13-PLAN.md` | baseline `268-full` 1127, delta 0 |
