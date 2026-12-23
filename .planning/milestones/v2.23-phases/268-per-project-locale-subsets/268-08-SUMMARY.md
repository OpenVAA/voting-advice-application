---
phase: 268-per-project-locale-subsets
plan: 08
subsystem: core-i18n, app-shared, frontend-i18n, supabase-adapter
tags: [i18n, multi-tenant, localization, fallback, hide-not-delete]
requires: [268-03 (the request's i18n scope carries the project's offered locales; the browser applies them before any adapter is built)]
provides:
  - "`PickLocalizedOptions.locales` in `@openvaa/core`: a key outside it is never picked, in any tier; absent, every key (unchanged)"
  - "`getLocalized(value, locale, defaultLocale, locales?)` in `@openvaa/app-shared`"
  - "`translateObject` (and so `translate`) picks only among `getProjectLocales()`"
  - "the Supabase adapter mixin's `locales` getter, `getProjectLocales()` taken at construction; `SupabaseAdapter.locales` on the interface"
  - "`localizeRow(…, locales?)`, `toDataObject(row, locale, defaultLocale, additionalLocalizedFields = [], locales?)`, `localizeCustomDataLists(…, locales?)`"
  - "every localization call of `supabaseDataProvider.ts` and `supabaseDataWriter.ts` passes `this.locales`; the writer's `entityNominationOf` and `nominationParentOptionOf` take the list"
affects: [268-11 (the E2E spec's "text only in the removed locale disappears and returns" assertion reads this), 268-12 (docs), 268-13 (full run)]
tech-stack:
  added: []
  patterns: [an optional offered-locale filter applied to the candidate keys before every pick tier]
key-files:
  created:
    - apps/frontend/src/lib/i18n/tests/translateObject.locales.test.ts
  modified:
    - packages/core/src/i18n/pickLocalized.ts
    - packages/core/src/i18n/pickLocalized.test.ts
    - packages/app-shared/src/data/getLocalized.ts
    - packages/app-shared/src/data/getLocalized.test.ts
    - apps/frontend/src/lib/i18n/init.ts
    - apps/frontend/src/lib/i18n/tests/utils.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRow.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeRow.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/toDataObject.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/toDataObject.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeCustomDataLists.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/localizeCustomDataLists.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
decisions:
  - "`toDataObject`'s fourth parameter is already `additionalLocalizedFields`, so `locales` is its fifth (trailing) parameter, and the call sites pass `[]` before `this.locales`. An options object would have changed every existing call. Pending operator review."
  - "The filter applies to soft matches too, as the plan's behaviour asks: a stored key that is not an offered locale code (such as `en-GB` when only `en` is offered) is never picked. A requested regional locale (`fi-FI`) still soft-matches a stored `fi`."
metrics:
  duration: ~1 h 35 min (of which ~65 min E2E)
  completed: 2026-12-17
---

# Phase 268 Plan 08: Hidden translations are not shown through the fallback Summary

A localized value is now picked only among the project's offered locales, in every tier of the pick, including the last one ("the first key holding a value"). This holds in `translateObject` and on every read path of the Supabase data provider and writer. A field stored only in a withdrawn locale renders empty and comes back when the locale is offered again. Nothing written is changed. Without a list, `pickLocalized` and `getLocalized` behave exactly as before, so every other caller (packages, dev-seed, Edge Functions) is unchanged. SQL `get_localized` is unchanged (operator round Q3 ★).

## Operator round and hand-overs

- Every item at ★. Q3 ★ is applied here: `pickLocalized` and `getLocalized` take the offered locales; `translateObject` and the adapters pass the project's; SQL `get_localized` stays as it is. P2 ★: the targeted run is the whole suite (`--project perm-closed-project`).
- 268-03's hand-over was used as given: on a server the request's i18n scope holds `{defaultLocale, locales}`, and in the browser the root load applies `setProjectLocales(data.locales)` before any adapter is built. So `getProjectLocales()` in the adapter constructor reads the project's list.
- Standing decision (operator, 2026-12-16): E2E tests use only offered locales. The suite's project has `locales = NULL` and offers the whole pool (`en`, `fi`, `sv`). Every stored key in the E2E data is a pool locale, so every pick is unchanged, and the expected delta is 0 for every project.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The `locales` option in `pickLocalized` and `getLocalized` `[package]` | `0c30aed2d` | `pickLocalized.ts` and its test, `getLocalized.ts` and its test |
| 2 | `translateObject`, the adapter's offered locales and the three utilities | `5c4718acd` | `init.ts`, new `translateObject.locales.test.ts`, `utils.test.ts`, `supabaseAdapter.ts`, `.type.ts`, `.test.ts`, the three utilities and their tests, the writer test's i18n mock |
| 3 | The provider and writer call sites pass the project's locales | `163f3dbb1` | `supabaseDataProvider.ts` and its test, `supabaseDataWriter.ts` |

## Red first

- **Task 1:** all four new `pickLocalized` cases failed (4 of 37 in `@openvaa/core`): the last tier outside the list, the requested locale outside the list, a soft match outside the list, and `locales: []`. Both new `getLocalized` cases failed (2 of 18). After the change: core 37/37, app-shared 645/645. Every existing case passed unchanged.
- **Task 2:** all 7 new cases failed:
  - 2 in `translateObject.locales.test.ts`: got `'S'` where `undefined` was expected, and `'S'` where `'F'` was expected.
  - 1 each in `localizeRow`, `toDataObject` and `localizeCustomDataLists` (the field was resolved from `sv`).
  - 2 adapter cases (`locales` was `undefined`).
  - The pool case of `translateObject.locales.test.ts` was green on both sides by design. It pins today's answer.
- **Task 3:** the provider's existing test file builds rows from fixtures, so the plan's conditional case was added there: `leaves a name stored only in a locale the project does not offer empty, and shows it when every locale is offered`. Two providers are built from one `{ sv: 'Val' }` row, one inside a `['en','fi']` scope and one inside a scope without a list. To see it red I saved the provider's diff, restored `supabaseDataProvider.ts` with `git checkout -- <file>`, and ran the case: it failed (`expected 'Val' to be ''`). I then re-applied the diff, and the case and the whole adapter directory were green (28 files, 1029 tests).

## Call sites (acceptance)

`grep -n -A3 "getLocalized(\|localizeRow(\|toDataObject(\|localizeCustomDataLists(" supabaseDataProvider.ts supabaseDataWriter.ts`, with the call lines only. Each one carries a locales argument:

```
supabaseDataProvider.ts:347  getLocalized(notif.title, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:348  getLocalized(notif.content, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:379  getLocalized(stored.publisherName, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:391  getLocalized(val, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:401  getLocalized(faq.question, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:402  getLocalized(faq.answer, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:432  toDataObject(row as Record<string, unknown>, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:470  toDataObject(row as Record<string, unknown>, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:487  toDataObject(row as Record<string, unknown>, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:491  getLocalized(rawKeywords, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:578  toDataObject(nomRow, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:610  toDataObject(entityRow, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:731  toDataObject(row as Record<string, unknown>, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:790  toDataObject(row, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:804  toDataObject(row, locale, this.defaultLocale, [], this.locales)
supabaseDataProvider.ts:813  getLocalized(choice.label, locale, this.defaultLocale, this.locales)
supabaseDataProvider.ts:823  localizeCustomDataLists(…, locale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:524    localizeRow(entry, ['name', 'short_name'], effectiveLocale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:579    toDataObject(mappable, effectiveLocale, this.defaultLocale, [], this.locales)
supabaseDataWriter.ts:628    entityNominationOf(row, effectiveLocale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:784    getLocalized(localizedNames.name, effectiveLocale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:788    getLocalized(localizedNames.shortName, effectiveLocale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:861    nominationParentOptionOf(row, locale, this.defaultLocale, this.locales)
supabaseDataWriter.ts:981    localizeRow(row, ['election_name', 'constituency_name'], locale, defaultLocale, locales)
supabaseDataWriter.ts:983    localizeRow(row.parent, ['name', 'short_name'], locale, defaultLocale, locales)
supabaseDataWriter.ts:1129   localizeRow(row, ['name', 'short_name'], locale, defaultLocale, locales)
```

`hasDefaultLocaleName` (line 511) and the `effectiveLocale` fallbacks are not localization picks and are unchanged. No other file under `apps/frontend/src` calls `getLocalized`, `localizeRow`, `toDataObject`, `localizeCustomDataLists` or `pickLocalized`, except `translateObject` itself.

## Checks

All at `163f3dbb1`, each exit 0:
- `yarn test:unit` with `DENO_CERT` set: 27/27 tasks; frontend 533 files passed and 3 skipped (the integration files without their flags, as at baseline), 14241 tests.
- `yarn build`: 14/14 tasks.
- `yarn workspace @openvaa/frontend build`.
- `yarn typecheck`.
- `yarn lint:check`: warnings only, pre-existing (dev-seed's 15, the frontend's 1).
- `yarn format:check`.

## E2E

Before the run there was no `e2e-run.sh` or Playwright process, Supabase was up, local migrations 00001–00042 were all applied, and the `.env` keys equalled `supabase status`. The run was at `163f3dbb1` (the run dir's `head`). I compared per-project counts with `restack/E2E-EXPECTED.json` and titles with `268-05b-perm-closed-project`.

| Run dir | exit / wrapper-exit | void | expected / unexpected / skipped / flaky | delta | titles = 268-05b |
| --- | --- | --- | --- | --- | --- |
| `tests/e2e-runs/268-08-perm-closed-project` | 0 / 0 | no (no marker) | 1121 / 0 / 0 / 0 | 0 for every project (sum 1121 = the expected projects' sum) | yes (no title added or missing) |

The run took 64 min (01:39:44Z to 02:44:29Z), and the shared stack was restored (`restore: ok`). This is the whole suite (P2 ★): it covers `voter-journey`, `a11y-smoke`, `admin-contestants`, `contestant-a11y-scan` and `perm-localisation-positive` alongside every other project. It is now the last whole-suite run, superseding `268-05b-perm-closed-project`.

## Deviations from Plan

1. **[Rule 3] `toDataObject`'s `locales` is its fifth parameter, not its fourth.** The fourth is already `additionalLocalizedFields = []`, so the call sites pass `[]` before `this.locales` (see decisions).
2. **[Rule 1] The frontend `translate` unit test (`i18n/tests/utils.test.ts`) was rewritten with pool locales.** It used invented keys (`bar`, `foo-bar`, `empty`) as locales. Those are not offered locales, so the plan's filter now ignores them, and the exact-match assertion failed (`'Default'` instead of `'Bar'`). The test keeps every tier: exact, soft (`<locale>-XX` → `<locale>`), default, empty-string-to-default and nullish. It also gains a "not offered" assertion. The soft match of a stored regional key is still covered in `@openvaa/core`'s own test, without a list.
3. **[Rule 3] `supabaseDataWriter.test.ts`'s whole-module `#lib/i18n/index.ts` mock gains `getProjectLocales: () => ['en','fi','sv']`.** The adapter constructor now calls it, and without it all 346 writer cases failed at construction. No assertion changed.
4. **Files beyond the plan's list:**
   - `supabaseAdapter.type.ts`: the `SupabaseAdapter` interface's `locales` member, which the mixin's return type needs.
   - `supabaseAdapter.test.ts`: the two adapter cases the plan's behaviour asks for. The plan named no file for them.
   - `supabaseDataProvider.test.ts`: the Task 3 case, which the plan adds only when the file builds rows from fixtures, as it does.
5. The adapter cases build the adapter inside `runInI18nScope` (the server's request scope), since `getProjectLocales()` reads the scope at construction.

No auth gates. No package installed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model.
- T-268-27: the filter is in `pickLocalized`, and `translateObject` and every adapter pick apply it. Unit cases were seen red at each layer.
- T-268-28: reads only; nothing writes.
- T-268-29: accepted; SQL `get_localized` is unchanged.

## Pending for the operator

- One reversible choice was taken while the operator was offline: `toDataObject` takes `locales` as a fifth positional parameter after `additionalLocalizedFields`, rather than as a fourth one or an options object.
- Note, no decision needed: under a subset, a stored key that is not an exact offered code (a regional `en-GB` with only `en` offered) is no longer picked through the soft match. Stored data uses pool codes only, so nothing shown changes today.

## Self-Check: PASSED

- FOUND: commits `0c30aed2d`, `5c4718acd`, `163f3dbb1` on `origin/feat/multi-tenant-foundations`
- FOUND: `apps/frontend/src/lib/i18n/tests/translateObject.locales.test.ts`
- FOUND: `tests/e2e-runs/268-08-perm-closed-project` (exit 0, wrapper-exit 0, no VOID marker, results.json 1121 expected / 0 unexpected / 0 skipped / 0 flaky); `supabaseDataProvider.ts` restored to the committed change after the red check (`git status` clean)
