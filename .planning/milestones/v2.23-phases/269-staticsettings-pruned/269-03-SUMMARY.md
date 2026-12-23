---
phase: 269-staticsettings-pruned
plan: 03
subsystem: frontend admin writer, project locales
tags: [locales, supportedLocales, admin-writer, multi-tenant]
requires: [269-01, 269-02]
provides:
  - createProject refuses a pool-external default or list (and an empty, repeating or default-less list) as invalid-locales before any request
  - one helper, isValidLocaleSubset, decides a valid subset for createProject and setProjectLocales
  - a pool-agreement case holding that the writers' pool and effectiveProjectLocales' pool are staticSettings.supportedLocales
affects: [269-04]
tech-stack:
  added: []
  patterns:
    - "every application writer of a project's locales checks the compiled pool before the request; the read tier drops what a direct RPC call stores"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts
    - apps/frontend/src/lib/i18n/projectLocales.test.ts
decisions:
  - "Operator round Q1 at the star (application tier, no migration), as recorded in 269-01-SUMMARY."
  - "The pool-agreement case imports isOfferedLocale from ./init.ts directly; the node test loads it without a runtime problem, so the Paraglide-runtime fallback the plan allows was not needed."
  - "The integration file's header item 2 was reworded with the case title, so the header still describes the case (the plan named only the title and one comment line)."
metrics:
  duration: ~25 min (about 3 of them the E2E run)
  completed: 2026-12-17
---

# Phase 269 Plan 03: createProject checks the locale pool Summary

`SupabaseAdminWriter.createProject` now refuses, before any request, a default locale outside `supportedLocales` and a given list that is empty, repeats an entry, holds an entry outside `supportedLocales` or leaves out the default, answering `invalid-locales`. It does this through `isValidLocaleSubset`, the helper `setProjectLocales` already used, so the two writers cannot disagree. A new case in `projectLocales.test.ts` derives the pool from `staticSettings.supportedLocales`, checks every entry with `isOfferedLocale` (the writers' test of a locale), and holds that a subset the writers accept is served unchanged by `effectiveProjectLocales` while an entry they refuse is dropped.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `0e3122f08` | feat(269-03): createProject refuses locales outside supportedLocales before the request |
| 2 | none | targeted E2E run, recorded below |

## Task 1

- **Red first (writer):** with the cases in place and no check in `createProject`, `yarn vitest run supabaseAdminWriter.test.ts -t createProject` failed 5 of 19: `refuses a default outside the pool`, `a locale outside the pool`, `an empty list`, `a repeat`, `a default outside the list` `as invalid-locales without a request` (the rpc was called). The new accept case (`sends a subset of the pool as given, and no list when none is given`) and every existing `createProject` case passed. After the check: 231/231 in the file.
- **Pool-agreement case:** green on the tree (it pins existing behaviour). Planted control: the accepted-subset call passed `pool.filter((code) => code !== pool[1])` (`['en', 'sv']`) as the pool. Result red, 1 failed / 7 passed, with `dropped: ["fi"]` instead of `[]`, `defaultLocale: "en"` instead of `"fi"`, and `locales: ["en"]`. The file was copied to the scratchpad before the plant and copied back; `diff` against the copy was empty, and the file was 8/8 again.
- **Integration file:** `SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SECRET_KEY=… ADMIN_WRITER_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration` against the local stack (values from `supabase status -o env` in `apps/supabase`): 11/11 passed. Case 2 is now titled "2. project creation answers each refusal with its own outcome", with the comment "The writer refuses these locales before any request." above the locales assertion. The database's `23514` → `invalid-locales` mapping is still covered by the unit case "answers 23514 naming the locales check as the matching outcome".
- **Gates on `0e3122f08`:** `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` 27/27 tasks (frontend 14288 passed, 51 skipped); `yarn workspace @openvaa/frontend typecheck` 0 errors, 0 warnings; `yarn typecheck`, `yarn lint:check` and `yarn format:check` exit 0.
- **Acceptance greps:** `grep -c "isValidLocaleSubset(" supabaseAdminWriter.ts` = 3 (definition, `createProject`, `setProjectLocales`). The helper's TSDoc names `createProject` and `setProjectLocales`. The new `projectLocales.test.ts` case reads `staticSettings.supportedLocales` and holds no pool literal. The file's older cases keep their own `POOL` constant.

## Targeted E2E

The run used `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/269-03-admin-a11y-scan --no-db-reset --no-watch --project admin-a11y-scan`, with dependencies, at `0e3122f08`.

| Run dir | Exit | Void | expected / unexpected / skipped / flaky | Project count (`E2E-EXPECTED.json`) | Delta | Titles = `268-full` |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/269-03-admin-a11y-scan` | 0 | no | 20 / 0 / 0 / 0 | admin-a11y-scan 18 (18) | 0 | yes |

The dependency projects data-setup-base (1) and data-teardown-base (1) also equal `268-full` in count and titles. No spec was added or changed.

## Deviations from Plan

- **Wording only:** the integration file's header item 2 ("Project creation refuses what the database refuses") was reworded to match the new case title, and it now says the locales refusal is the writer's own. The plan named only the `it` title and one comment line, but leaving the header as it was would have made it describe the case wrongly (comment hygiene). No code deviation.

## Requirements

- **STATIC-06:** criterion 4 (every application writer refuses a subset entry outside the pool) is done. The overlay docs (269-04) remain, so STATIC-06 stays Pending until then.

## Known Stubs

None.

## Threat Flags

None. T-269-05 is mitigated (the pool check runs before the request; unit cases). T-269-06 is accepted as planned: a direct RPC call can store a pool-external code, and `effectiveProjectLocales` drops it.

## Self-Check: PASSED
