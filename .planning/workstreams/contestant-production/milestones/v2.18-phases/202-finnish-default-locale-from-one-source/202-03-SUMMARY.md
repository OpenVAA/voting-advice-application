---
phase: 202-finnish-default-locale-from-one-source
plan: 03
subsystem: frontend-i18n
tags: [i18n, adapters, supabase, name-rule]
requires: ["202-01"]
provides:
  - "getDefaultLocale / setDefaultLocale in $lib/i18n"
  - "SupabaseDataProvider.getProjectDefaultLocale()"
affects: [202-04]
tech-stack:
  added: []
  patterns: ["one module-held runtime default behind a getter; setter applies only offered locales"]
key-files:
  created:
    - apps/frontend/src/lib/i18n/tests/defaultLocale.test.ts
  modified:
    - apps/frontend/src/lib/i18n/init.ts
    - apps/frontend/src/lib/contestant/utils/nameRule.ts
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/toDataObject.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRow.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "D-202-08: static isDefault stays as build base + fallback"
  - "D-202-11: getter replaces the exported live binding"
  - "D-202-16: getProjectDefaultLocale on SupabaseDataProvider only"
  - "D-202-14: no own E2E run; 202-04's covering run covers this plan"
metrics:
  completed: 2026-12-01
  tasks: 2
---

# Phase 202 Plan 03: One runtime default locale Summary

`$lib/i18n` now holds the one runtime default (`getDefaultLocale()` / `setDefaultLocale()`, static `isDefault` as fallback, only offered locales applied); `translateObject`, every adapter arm through `resolveAdapterConfig`, the adapter mixin and `requiredNameLocale()` read it, `toDataObject`/`localizeRow` no longer default to `'en'`, and `SupabaseDataProvider.getProjectDefaultLocale()` reads the column through the 202-01 RPC. Behaviour-neutral until 202-04 calls the setter.

**Status: complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)) (covered by 202-04's deferred covering run, D-202-14).

## API added

- `getDefaultLocale(): string`, `setDefaultLocale(locale: string | null | undefined): boolean` (`$lib/i18n`, from `init.ts`); `export { defaultLocale }` removed.
- `SupabaseDataProvider.getProjectDefaultLocale(): Promise<string | null>` (throws `getProjectDefaultLocale: …` on RPC error). Shared `DataProvider` interface, `DPDataType`, `DP_METHOD`, `UniversalDataProvider` untouched.

## Commits

| Task | Commit |
|---|---|
| 1 (red window opens) | `51433338f` test(202-03): add failing tests for the runtime default locale |
| 2 (red window closes; **last code commit, for D-202-14**) | `ab2fad050` feat(202-03): one runtime default locale in $lib/i18n, read by the adapters and the name rule |

## Fast verification

- Red: 9 failing tests, all missing-API `TypeError`s (evidence).
- Green: focused 2949 passed; frontend suite 353 files / 9844 tests passed; `lint:check` exit 0 (svelte-check 0 errors); the guard's two tests pass.
- `vi.mock('$lib/i18n'` decisions: only `supabaseDataWriter.test.ts` needed `getDefaultLocale` (table in evidence).
- No reader of a default other than `getDefaultLocale()` remains in `apps/frontend/src` (Edge Functions are Phase 203's).

## Deviations from Plan

- **[Rule 3] `scripts/assert-project-scoped-queries.mjs`** (not in the plan's file list) needed a written disposition for the new RPC — `project_default_locale: 'requires p_project_id'` plus its doc paragraph — or `lint:check` fails.
- **[Rule 1]** a sixth, multi-line two-argument `toDataObject(` call in `toDataObject.test.ts` (l.94) that the plan's grep pattern does not match; found by svelte-check and given its third argument.
- The mixin's `#defaultLocale` became `readonly` and is set once from `config.defaultLocale || getDefaultLocale()`.

## Deferred E2E

None of its own (D-202-14). 202-04's covering `--project perm-closed-project` run covers it; the D-202-14 condition (`git log ab2fad050..HEAD -- apps packages tests` lists only 202-04 commits) is checked in 202-04.

Evidence: `evidence/202-03-unit.md`.

## Self-Check: PASSED
