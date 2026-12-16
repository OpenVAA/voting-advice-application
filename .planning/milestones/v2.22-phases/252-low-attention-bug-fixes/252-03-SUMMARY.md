---
phase: 252-low-attention-bug-fixes
plan: 03
subsystem: frontend
tags: [constituency-selector, sort_order, drawer, i18n-overrides, logging]

requires:
  - phase: 252-02
    provides: tests/e2e-runs/251-final as the reference full run (1029/1029)
provides:
  - byOrderThenName(locale, nameOf, idOf?) in lib/utils/sorting.ts (order, then collator name, then id)
  - MultiConstituencySelector and SingleGroupConstituencySelector order by sort_order, then name
  - Drawer opens on mount only when isOpen is true
  - getOverride logs an unformattable override with log.warn and its key, never the params
affects: [252-06 todo closure]

tech-stack:
  added: []
  patterns:
    - "an override's parse error is logged with its message (it describes the template only); a format error only by name and code, since its message may quote an argument value"

key-files:
  created:
    - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte.test.ts
    - apps/frontend/src/lib/components/modal/drawer/Drawer.svelte.test.ts
  modified:
    - apps/frontend/src/lib/utils/sorting.ts
    - apps/frontend/src/lib/utils/sorting.test.ts
    - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte
    - apps/frontend/src/lib/components/constituencySelector/SingleGroupConstituencySelector.svelte
    - apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte (doc only)
    - apps/frontend/src/lib/components/constituencySelector/*.type.ts (doc only)
    - apps/frontend/src/lib/components/modal/drawer/Drawer.svelte
    - apps/frontend/src/lib/i18n/overrides.ts
    - apps/frontend/src/lib/i18n/tests/overrides.test.ts
    - apps/docs generated component pages for the three selectors and Drawer (doc lines only)

key-decisions:
  - "byOrderThenName compares order with < and >, so two Infinity orders are equal and fall through to the name"
  - "getOverride splits parse and format into two try blocks: a parse error's message is logged, a format error's only its name and formatjs code, because intl-messageformat's InvalidValueError quotes the value and a param's own conversion error may too"

requirements-completed: [SC-3, SC-6]

duration: about 1 h 45 min wall clock (about 50 min of it E2E)
completed: 2026-12-14
---

# Phase 252 Plan 03: constituency sort_order, Drawer mount, override warn Summary

**The constituency selectors order by `sort_order`, then by localized name, then by id; `Drawer` opens on mount only when `isOpen` is true; and an unformattable translation override is logged with `log.warn` naming its key and never its params.**

## Branch check (SC6)

After `git fetch`, `git diff HEAD...origin/<b>` over `lib/utils/sorting*`, `components/constituencySelector`, `components/modal/drawer`, `i18n/overrides.ts`, `i18n/tests/overrides.test.ts` and the generated docs pages touched here is empty for `feat/voter-production-readiness`, `feat/admin-content-editing`, `akita-ship-wip` and `feat/v2.18-contestant-production`.

## Task Commits

1. **Task 1: selectors by sort_order, then name**: `a4fe1028f`
2. **Task 2: Drawer mount; override at warn**: `eee6ec4ed`
3. **Task 3: gates and targeted E2E**: no code commit (evidence below)

## Red, then green

- **D-09.** `sorting.test.ts` failed at load at HEAD (`byOrderThenName is not a function`); `MultiConstituencySelector.svelte.test.ts` failed `expected [ 'Alpha', 'Beta', 'Gamma' ] to deeply equal [ 'Beta', 'Gamma', 'Alpha' ]` (its `disableSorting` case passed, as it should). The comparator cases cover C, B, a, Ä in `fi` (also from the reversed input), same order by name, and the id tie-break. After: 8/8.
- **D-10.** With the fly transition's `Element.prototype.animate` stubbed (jsdom has none), the `isOpen: false` and default cases failed `expected true to be false` at HEAD; the `isOpen: true` case passed. After `if (isOpen)` in onMount: green. `ModalContainer` never writes `isOpen` before the drawer's onMount (only `handleOpen`/`handleClose` do).
- **D-11.** Three cases: a parse error (`'{count, plural, one {x}'`, params `{ secret }`), a format error (`'{when, date}'` with the secret as value), and a format error whose message carries the value (a `{x, number}` argument whose `valueOf` throws `TypeError('Cannot read <secret>')`). All three red at HEAD (warn called 0 times). With the plan's sketched `error: err.message` in the format catch, the third case stays red (the secret reaches the log), hence the split described under Deviations. After: 21/21; modal + i18n suites 3141/3141.

## Gates

`yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. Frontend `test:unit`: 455 files, 12210 passed, 33 skipped. `yarn lint:check` exit 0. `yarn format:check` clean.

## Targeted E2E (against tests/e2e-runs/251-final)

Projects that drive either selector (the voter `/constituencies` page or the contestant nomination constituency step): voter-journey, voter-journey-mobile, a11y-smoke (scans `/constituencies`), perm-startfromcg, perm-not-located-2e2cg, perm-2e-asymmetric, perm-2e-shared, perm-disable-election-2co, perm-disable-election-1co, perm-disjoint-1co, perm-1e1cg1co, perm-hide-if-missing-answers, perm-disable-allow-open, perm-contestant-nominations, contestant-entity-selection, admin-nomination-review. Override datasets: perm-localisation-positive, candidate-mail. Drawer has no in-app consumer, so no E2E project serves it. `contestant-identity-provider-matrix`'s chain (119 projects, listed with `playwright test --list`) contains all of these except voter-journey-mobile and a11y-smoke, so three runs cover them; visual-regression is opt-in and was not run.

| Run dir | Project | wrapper-exit | Result | Delta | Title pins |
|---|---|---|---|---|---|
| 252-03-contestant-identity-provider-matrix | contestant-identity-provider-matrix (119 projects) | 0 | 903/903 expected, 44.8 min, restore ok | 0 for all 119 projects | identical for all 119 |
| 252-03-a11y-smoke | a11y-smoke (+setup, teardown) | 0 | 28/28 expected (26 in the project) | 0 per project | identical |
| 252-03-voter-journey-mobile | voter-journey-mobile (+setup, teardown) | 0 | 3/3 expected (1 in the project) | 0 per project | identical |

Per target project (all expected, delta 0): voter-journey 3, perm-startfromcg 6, perm-not-located-2e2cg 5, perm-2e-asymmetric 1, perm-disable-election-2co 1, perm-disjoint-1co 2, perm-2e-shared 2, perm-1e1cg1co 1, perm-disable-election-1co 1, perm-hide-if-missing-answers 1, perm-disable-allow-open 3, perm-contestant-nominations 164, contestant-entity-selection 48, admin-nomination-review 47, perm-localisation-positive 2, candidate-mail 3, a11y-smoke 26, voter-journey-mobile 1. No void marker in any run.

## Deviations from Plan

**1. [Rule 2 - Security, T-252-05] The format-stage log carries no error message**
- **Found during:** Task 2
- **Issue:** the plan's `error: err.message` leaks params: intl-messageformat's `InvalidValueError` message is `Invalid values for "<name>": "<value>"`, and an argument's own conversion error is logged verbatim (the third test case shows the secret in the log).
- **Fix:** the constructor (parse) and the formatting run in separate try blocks. A parse error is logged as `name: message` (it describes the admin's template, no params exist yet); a format error as its name plus the formatjs `code` when present. Both via `warnUnformattable(key, error)`, context `{ key, error }`.
- **Commit:** `eee6ec4ed`

**2. Doc lines beyond the listed files.** `ConstituencySelector.svelte` and the three `*.type.ts` files carry the same `disableSorting` wording, and the docs site's generated pages for the three selectors and Drawer repeat the component doc blocks; their lines were updated to match. Drawer's usage example now passes `isOpen`, since without it the drawer no longer opens.

**3. Drawer test stubs `Element.prototype.animate`.** The `fly` transition calls it on mount (also with `intro: false`), and jsdom lacks it. The stub is restored in `afterAll`.

**4. Three E2E runs instead of one per project.** The matrix chain runs every listed project but two in full.

## Known Stubs

None.

## Self-Check: PASSED
