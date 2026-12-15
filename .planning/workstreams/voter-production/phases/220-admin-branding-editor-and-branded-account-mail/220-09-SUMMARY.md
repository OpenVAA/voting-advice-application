---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 09
subsystem: frontend (admin branding editor, colours group; i18n catalogues)
tags: [branding, admin, i18n, contrast, a11y, wcag, svelte5]
status: complete
requires:
  - 220-01 (`evaluateTheme`, `ContrastResult`, `ContrastSchemeLabel`, `ThemeEvaluation`)
  - 220-06 (`themeInputFromFields`, `themeFormValues`, `themeFieldName`, `overrideFieldName`, `ThemeFieldError`, `ThemeFormValues`, `DarkMode`)
  - 220-08 (the route the page of plan 10 mounts these on; `BrandingActionFailure` names the refusal copy keys)
provides:
  - "`adminApp.branding` namespace in en, fi, sv, da, et, fr, lb, registered in `project.inlang/settings.json`, with the regenerated `TranslationKey` type"
  - "`#lib/admin/branding/components/index.ts`: `ContrastCheck` (`evaluation`, `summaryId`) and `ColourForm` (`values`, `hasStoredOverrides`, `pending`, `version`, `blockedReasonId?`, form attributes)"
affects: [220-10, 220-11, 220-13]
tech-stack:
  added: []
  patterns:
    - "A form that evaluates exactly what it posts: the browser builds the record the server reads from FormData and runs the same `themeInputFromFields` + `evaluateTheme`"
    - "Input `bind:error` through a function binding that merges the input's own refusal with a form-level reason (required)"
    - "Collapsed disclosure content still posted through hidden inputs carrying the committed values"
key-files:
  created:
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.branding.json
    - apps/frontend/src/lib/admin/branding/components/ContrastCheck.svelte
    - apps/frontend/src/lib/admin/branding/components/ContrastCheck.type.ts
    - apps/frontend/src/lib/admin/branding/components/ContrastCheck.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/ColourForm.svelte
    - apps/frontend/src/lib/admin/branding/components/ColourForm.type.ts
    - apps/frontend/src/lib/admin/branding/components/ColourForm.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/index.ts
  modified:
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
decisions:
  - "220-09: the three remove confirmations are `images.removeLightConfirm`, `images.removeDarkConfirm` and `images.removeLightWithDarkConfirm`, not `images.removeLight.confirm` etc.: `images.removeLight` is itself a message, and a key cannot be both a string and an object in the nested catalogue"
  - "220-09: `images.variants.light` / `images.variants.dark` added (lower-case variant words) for the `{variant}` placeholder of `images.previewAlt` and `images.removeVariant`; `images.light`/`images.dark` are sub-labels ('Dark (optional)') and do not fit inside a sentence"
  - "220-09: counts that reach 1 use the inlang variant form with `=1` and `*` (`contrast.failing`, `contrast.announceFailing`, `contrast.caption`, `font.current.upload`); `contrast.allPass` stays plain (always the full pair count)"
  - "220-09: ratios and minimums are formatted with `Intl.NumberFormat` in the current locale (2 decimals for the ratio, up to 1 for the minimum), so fi/sv/da/et/fr/lb show a decimal comma"
  - "220-09: `allPass {count}` is the pairs per scheme (42, `contrast.light.results.length`), matching 'in both schemes'; table row ids are `kind:foreground:background` because the text and non-text pairs of a colour on `base-100` share their key names"
  - "220-09: while waiting (a field in error) the tables keep the last evaluation instead of disappearing, so an open table does not collapse while a value is corrected"
  - "220-09: ColourForm keeps the overrides of a collapsed Advanced section posted as hidden inputs of the committed values, and collapsing drops any override entry its inputs refused, so the check never waits on a field that is not shown"
  - "220-09: the 14 strings that are the same word in a language (Logo, Favicon, Font, Serif, Style, Source, Images) are allowlisted in `translations.test.ts` `SAME_AS_BASE_LOCALE`, each with its reason"
metrics:
  duration: about 40 min plus a 59-min full E2E run
  completed: 2026-12-15
  tasks: 3 of 3
  files: 19
---

# Phase 220 Plan 09: Branding catalogues, ContrastCheck and ColourForm Summary

The editor's copy now exists for every group, in all seven catalogues: the namespace `adminApp.branding`, registered in `project.inlang` with the key type regenerated. The colours group has its two components. `ContrastCheck` renders one evaluation from app-shared `evaluateTheme`. Its summary says either that all pairs pass or lists every failing pair, with the scheme, key names, ratio, minimum and any overridden key. A visually hidden polite live region announces only a change in the failing count, after 500 ms without change. Each scheme has a collapsed `AdminTable` with five columns: pair (row header), aria-hidden sample, ratio, required minimum, and result. The result is the word Pass or Fails, bold when failing, so colour is not the only cue. `ColourForm` holds the fields in state and builds the record the action reads from `FormData`. It evaluates that record with `themeInputFromFields` and `evaluateTheme`, the same pair of functions the action uses. The form shows:
- the light brand inputs and tint
- a `RadioGroup` choosing Derived or Set myself, with the dark inputs or the derived note under the chosen option
- an Advanced `Expander` with an override field per `DERIVED_KEYS` entry
- the contrast check
- the base `Button` Save

Save stays focusable. While any pair fails, a field is in error, or `blockedReasonId` is given, it is `aria-disabled` and described by its reason, and pressing it moves focus to the first field in error, or else to the reason. The page that mounts the form is plan 10.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | `adminApp.branding` in seven catalogues | 97e9ded9e | `messages/*/adminApp.branding.json`, `project.inlang/settings.json`, `translationKey.ts`, `i18n/tests/translations.test.ts` |
| 2 | ContrastCheck | bc818cd04 (red), baf5a5e22 (green) | `ContrastCheck{.svelte,.type.ts,.svelte.test.ts}`, `index.ts` |
| 3 | ColourForm | 9df9f75fe (red), 4551e4e61 (green) | `ColourForm{.svelte,.type.ts,.svelte.test.ts}`, `index.ts` |

## Verification

- **RED:** ContrastCheck's test commit failed on the missing barrel (no tests ran). ColourForm's test commit failed all 13 of its tests with `Component is not a function`, while ContrastCheck's 6 stayed green.
- **Green:** ContrastCheck has 6 tests and ColourForm 14 (the 13 planned, plus one for a refused override entry dropped on collapse). Both run a jsdom axe scan with `expectNoAxeViolations`. Every evaluation comes from the real `evaluateTheme`, with no hand-built ratios.
- **Catalogues:**
  - The plan's parity script (same keys and placeholders per key in all seven locales) passes, and so does the README's cross-locale key parity check.
  - `yarn assert:i18n-catalog-namespaces` passes with 0 violations (adminApp.* 598 keys).
  - `generate:translation-key-type` leaves no diff.
  - `grep -c "Save colours"` in the fi catalogue is 0.
  - `paraglide:compile` succeeds, and the i18n tests pass (3410), including `compiledMessages` and the same-as-base-locale check.
- **Acceptance greps:**
  - `luminance|calcContrast|Math.pow` appears 0 times in ContrastCheck.
  - `evaluateTheme` appears 3 times and `themeInputFromFields` 3 times in ColourForm.
  - There are no context destructures of reactive accessors.
  - The hard-coded-English grep finds nothing.
- **Gates:**
  - `yarn build`, `yarn lint:check` (every assert in its chain), `yarn format:check` and `yarn assert:comment-hygiene` all exit 0.
  - Frontend `check` reports 0 errors and 0 warnings over 4101 files. Frontend lint passes.
  - `yarn test:unit` passes 27/27 tasks. The frontend has 452 files passed and 1 skipped, and 13128 tests passed and 33 skipped (+318 against 220-08: 20 component tests, and the rest are per-message i18n cases for the new keys).

## E2E

The plan expected no run, because no route mounts the components until plan 10. The catalogue is served, though: `#lib/i18n/wrapper.ts` imports every compiled message (`import * as m`), so the new messages reach every page of every project. Every project was therefore run once after the last code commit, as one full run.

- `tests/e2e-runs/220-09-full-1` at 4551e4e61: exit 0, no void marker, **1059/1059 passed** across 141 projects, 0 failed, 0 skipped, 0 flaky, 0 did not run. It took 3565 s.
- **Deltas against `tests/e2e-runs/219-full-2` (1059 tests, 141 projects): none.** The per-project counts are equal, and no test title was added or removed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] UI-SPEC confirmation keys collide with their parent message**
- **Found during:** Task 1
- **Issue:** `images.removeLight` ("Remove light image") and `images.removeLight.confirm` cannot coexist in a nested catalogue, and the same applies to `removeDark`.
- **Fix:** The confirmations are named `images.removeLightConfirm`, `images.removeDarkConfirm` and `images.removeLightWithDarkConfirm`. Plan 10 uses these names.
- **Commit:** 97e9ded9e

**2. [Rule 2 - Missing critical] `{variant}` had no translatable word**
- **Fix:** Added `images.variants.light` and `images.variants.dark` in all seven locales.
- **Commit:** 97e9ded9e

**3. [Rule 3 - Blocking] The same-as-base-locale gate**
- **Issue:** `translations.test.ts` refuses a non-English string equal to the English one unless it is allowlisted.
- **Fix:** Fourteen genuine same-word strings (Logo, Favicon, Font, Serif, Style, Source, Images) were added to `SAME_AS_BASE_LOCALE`, each with its reason. Nothing untranslated was allowlisted.
- **Commit:** 97e9ded9e

**4. [Rule 1 - Bug] Collapsed overrides would be dropped or would block forever**
- **Issue:** `Expander` does not render collapsed content, so collapsing Advanced would post no overrides, and a save would silently remove stored ones. A refused entry in a collapsed field would also leave the check waiting on a field the user cannot see.
- **Fix:** Hidden inputs post the committed override values while the section is collapsed, and collapsing clears that section's refusals. Two tests pin this.
- **Commit:** 4551e4e61

**5. [Rule 3 - E2E scope] A full run instead of no run**
- **Reason:** The catalogue is served on every page (see E2E above).
- **Run:** One full run, green, with delta 0.

## Known Stubs

None. The components are complete. The page that mounts them, the `FontForm` and `ImageSlot` components, and the image preview backgrounds are plan 10.

## Threat Flags

None beyond the plan's register.
- T-220-15b is mitigated: one `themeInputFromFields` plus `evaluateTheme` path is used, and the greps forbid any local contrast code.
- T-220-24 is mitigated: swatches use the resolved `#rrggbb` palette through Svelte `style:` directives.
- T-220-23 stays accepted (the server re-validates; plan 08).

## Self-Check: PASSED

- All 8 created source and test files, the 7 catalogues and the 3 modified files are present.
- Commits 97e9ded9e, bc818cd04, baf5a5e22, 9df9f75fe and 4551e4e61 are on `feat/voter-production-readiness`.
