---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 01
subsystem: frontend/admin-kit
tags: [admin, kit, a11y, i18n, svelte5]
requires: []
provides:
  - P241/scripts/e2e-hold.sh (the phase's only E2E entry point)
  - P241/scripts/project-pins.mjs, P241/scripts/testid-diff.sh
  - adminApp.kit.json in 7 locales (all kit keys)
  - FormField, CheckboxGroup (formField/), LocalizedField (localizedField/), ErrorSummary (errorSummary/)
affects: [241-02..241-10]
tech-stack:
  added: []
  patterns: [kit component dir shape of AdminTable, rest props to the control, $props.id() ids]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/scripts/e2e-hold.sh
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/scripts/project-pins.mjs
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/scripts/testid-diff.sh
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.kit.json
    - apps/frontend/src/lib/admin/components/formField/{FormField,CheckboxGroup}.{svelte,type.ts,svelte.test.ts}, index.ts
    - apps/frontend/src/lib/admin/components/localizedField/{LocalizedField.svelte,LocalizedField.type.ts,index.ts,LocalizedField.svelte.test.ts}
    - apps/frontend/src/lib/admin/components/errorSummary/{ErrorSummary.svelte,ErrorSummary.type.ts,index.ts,ErrorSummary.svelte.test.ts}
  modified:
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "FormField typing: one attribute intersection (HTMLAttributes<input|select|textarea> plus the shared form attributes picked from HTMLInputAttributes), not a discriminated union on kind"
  - "FormField gains labelClass; LocalizedField passes labelClass=\"font-normal\" for its 400-weight per-locale labels"
  - "Kit scroll region (CheckboxGroup) and ErrorSummary carry role=\"group\" so their aria-labelledby names a role that allows naming"
metrics:
  duration: ~25 min
  completed: 2026-12-13
  tasks: 3
  files: 30
---

# Phase 241 Plan 01: Admin kit foundations Summary

Phase E2E hold script plus evidence helpers, the kit's `adminApp.kit.json` in seven locales (pager and localized-label texts copied verbatim), and the four form kit components `FormField`, `CheckboxGroup`, `LocalizedField` and `ErrorSummary`, each with a unit test ending in `expectNoAxeViolations`.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | Worktree precondition; `e2e-hold.sh`, `project-pins.mjs`, `testid-diff.sh` | 7b4c9acbc |
| 2 | `adminApp.kit.json` ×7, inlang path entry, `TranslationKey`; `FormField`, `CheckboxGroup` + tests | eac400c41 |
| 3 | `LocalizedField`, `ErrorSummary` + tests | dcb6d41d1 |

Precondition (Task 1): top level `/home/user/wt-241`, branch `wt/241`, HEAD equal to `origin/feat/admin-content-editing`, clean tree, `.env` present, stack up (`yarn db:status`), so no stack command ran.

Helper self-tests: `bash -n` on both shell scripts; `e2e-hold.sh` with no argument exits 2 and with an existing run directory exits 2; `project-pins.mjs .../242-01-admin-contestants admin-contestants` exits 0 with `delta: +0` (47/47); `testid-diff.sh HEAD <contestants page>` prints nothing, and against the root commit prints `ADDED` lines (positive control). `e2e-hold.sh` was not run (no E2E in this plan).

## Final prop contracts

- **FormField** — as planned: `kind`, `label`, `hint?`, `error?`, `required?`, `id?` (default `$props.id()`), `value?` bindable (`string | number | null`; a `number` control binds a number; unused by `file`/`checkbox`), `checked?` bindable (checkbox), `selectOnFocus?`, `containerProps?`, `children?` (select options), `'aria-describedby'?` (caller ids first). **Added:** `labelClass?: string` (merged after `font-bold` via `cn`, caller wins). Every other prop goes to the control; the rest type is `HTMLAttributes<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>` & `Pick<HTMLInputAttributes, name | form | disabled | readonly | maxlength | minlength | min | max | step | pattern | placeholder | accept | multiple | autocomplete>`. A caller's `onfocus` runs after the select-on-focus. `aria-required="true"` on `select` and `textarea` only. `aria-invalid`/`aria-required`/`value`/`checked` are not accepted as rest props.
- **CheckboxGroup** — as planned (`legend`, `options`, `selected?` bindable default `[]`, `name?`, `selectAll?`, `scrollable?`, `hint?`, `error?`, `id?`, `onChange?`, `legendClass?`, rest to fieldset). Select-all checks or clears the non-disabled options only, leaving disabled options' values as they are, and is disabled when no option is enabled.
- **LocalizedField** — as planned. Input ids are `{id}-{locale.code}` (so an `ErrorSummary` entry for a localized field names `{id}-{defaultLocaleCode}`). `hint`/`error` sit below the legend, referenced by the fieldset's `aria-describedby` (the per-locale inputs carry no `aria-invalid`).
- **ErrorSummary** — as planned (`errors`, `id?`, `focusOnMount?` default `true`, rest to the outer div). Heading id `{id}-heading`.

## Deviations from Plan

### Auto-fixed / adjusted

1. **[Rule 2 - a11y] `role="group"` on the two `aria-labelledby` containers.** UI-SPEC K2's scroll region and K4's outer element are plain `div`s named by `aria-labelledby`; ARIA 1.2 prohibits naming the generic role, so both carry `role="group"` (axe passes either way in jsdom; the role makes the name valid for real assistive technology). Files: `CheckboxGroup.svelte`, `ErrorSummary.svelte`.
2. **[Rule 3 - lint] `func-style`.** The focus handler in `FormField` is a function declaration rather than a typed arrow constant, as the project's ESLint rule requires.
3. **TDD order.** Tasks 2 and 3 are `tdd="true"`; the components and their tests were written in the same commit per task rather than as separate RED/GREEN commits (the plan's commit list names one commit per task). Every behaviour bullet has its test.

No `max-height: 50vh` compiled-CSS assertion was added to the unit test: the vitest environment loads no Tailwind, and the plan assigns the generated-CSS proof to the production-build grep in 241-09.

## Known Stubs

None. The kit components are not yet used by any route (later plans of the phase migrate the pages); the new `adminApp.kit.*` keys are unused until then, as the plan states.

## Verification

- `yarn workspace @openvaa/frontend test:unit src/lib/admin` — 25 files, 276 tests passed; `src/lib/i18n` — 10 files, 3138 tests passed (`translations.test.ts` included)
- `yarn workspace @openvaa/frontend check` — 0 errors, 0 warnings
- `yarn lint:check` — exit 0
- `grep` for `bordered|font-semibold|font-medium|font-mono|{@html` in the kit `.svelte` files — 0 each; `ErrorSummary.svelte` has no `role="alert"`
- No E2E run (none planned: no route imports a kit component yet)

## Self-Check: PASSED

- All listed files exist; commits 7b4c9acbc, eac400c41, dcb6d41d1 are on `origin/feat/admin-content-editing`.
