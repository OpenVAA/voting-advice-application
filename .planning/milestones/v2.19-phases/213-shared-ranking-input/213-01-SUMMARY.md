---
phase: 213-shared-ranking-input
plan: 01
subsystem: frontend
tags: [input, select-multiple, ordered-selection, svelte5, runes]
requires:
  - "Phase 211: PreferenceOrderQuestion, getEffectiveRankingBounds in @openvaa/data"
  - "Spike 043: input-rebuild.patch"
provides:
  - "apps/frontend/src/lib/utils/orderedSelection.svelte.ts: OrderedSelection with max, full, clear()"
  - "Input select-multiple running on OrderedSelection"
affects:
  - "Plan 213-02: the ranking input is the class's second consumer"
tech-stack:
  added: []
  patterns: ["controlled rune class (getters in, onChange out) shared by multi-item inputs"]
key-files:
  created:
    - apps/frontend/src/lib/utils/orderedSelection.svelte.ts
    - apps/frontend/src/lib/utils/orderedSelection.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/input/Input.svelte
    - .planning/spikes/044-preference-order-demo/source/RankingButtons.svelte
    - .planning/spikes/044-preference-order-demo/source/RankingGrab.svelte
    - .planning/spikes/044-preference-order-demo/source/RankingPool.svelte
    - .planning/spikes/044-preference-order-demo/source/sortable.svelte.ts
decisions:
  - "213-01: OrderedSelection lives in apps/frontend/src/lib/utils; Input's select-multiple holds no selection arrays of its own"
  - "213-01: max refuses add on every path (append and drop index); addAll fills only up to max; full is false when no max; clear() ignores removable"
  - "213-01: the spike route was already stashed under .planning/spikes/044-preference-order-demo/source by Phase 211; the class was moved from there and the stash's importers re-pointed to #lib"
metrics:
  duration: 67min
  completed: 2026-12-10
  tasks: 3
  files: 8
requirements-completed: [INPUT-04]
---

# Phase 213 Plan 01: Shared OrderedSelection Summary

`OrderedSelection` moved into `apps/frontend/src/lib/utils/` with a `max` option, a `full` getter and `clear()`, and `Input`'s `select-multiple` rebuilt on it from spike 043's patch; the three INPUT-04 test files pass unedited and both ordered multiple-choice E2E projects are green at +0.

**Plan base:** `af8faf50e3e475afa84884511c8160bc513d4115`

## Precondition (Task 1)

- `212-02-SUMMARY.md` exists and records `212-full` (8 mentions).
- `yarn build --filter=@openvaa/data`: exit 0 (FULL TURBO).
- `@openvaa/data` exports: `PreferenceOrderQuestion:function isPreferenceOrderQuestion:function getEffectiveRankingBounds:function`.
- `preferenceOrderQuestion.ts` has `get effectiveMin`, `get effectiveMax`, `get requiresCompleteRanking`.
- `QuestionInput.svelte` `INPUT_TYPES`: `[QUESTION_TYPE.PreferenceOrder]: undefined`.

## E2E baselines (plan base)

| Project | `--list` Total at plan base |
|---|---|
| perm-candidate-editing | 820 (dependency chain included) |
| contestant-journey | 7 |

Listings in `tests/e2e-runs/213-01-base/<p>.list`.

## Tasks

| # | Task | Commit |
|---|---|---|
| 1 | select-multiple runs on the lib OrderedSelection | `646613f7b` |
| 2 | OrderedSelection gains max, full and clear() (RED / GREEN) | `a196b84e1` (test), `dbb9d9aae` (feat) |
| 3 | Plan-close gates and targeted E2E runs | no code change; recorded here |

## Task 2: red then green

RED (`a196b84e1`, against the class as moved): `Tests 4 failed | 7 passed (11)`

- `refuses an add beyond max, ordered and unordered, also at an index` — `AssertionError: expected 2 to be -1`
- `fills addAll only up to max, in pool order` — `expected [ 'a', 'b', 'c', 'd' ] to deeply equal [ 'a', 'b' ]`
- `reports full only when max is set and reached` — `expected undefined to be false`
- `clears every chosen item, also when items are not removable` — `TypeError: s.selection.clear is not a function`

GREEN (`dbb9d9aae`): `yarn workspace @openvaa/frontend test:unit src/lib/utils/orderedSelection src/lib/components/input/Input.reorder src/lib/components/input/Input.selectMultiple` — `Test Files 4 passed (4), Tests 32 passed (32)`.

## Gates

- Task 1 subset (`src/lib/utils/orderedSelection src/lib/components/input src/lib/components/questions`): 26 files, 368 tests passed.
- INPUT-04 guard: no commit since `e92bfc452` and no working-tree change in `Input.reorder`, `Input.selectMultiple`, `Input.selectMultipleKeyboard` test files.
- Frontend `test:unit` (whole workspace): 424 files passed, 1 skipped; 12055 tests passed, 33 skipped.
- `typecheck`: 0 errors, 0 warnings. `lint`: exit 0 (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`, untouched). `assert:comment-hygiene`: 0 violations. `prettier --check` on the touched files: clean.

## E2E runs (after the last code commit `dbb9d9aae`)

| Project | Run dir | Wrapper exit | total | passed | failed | flaky | skipped | didNotRun | Base total | Delta | Titles |
|---|---|---|---|---|---|---|---|---|---|---|---|
| perm-candidate-editing | `tests/e2e-runs/213-01-perm-candidate-editing` | 0 | 820 | 820 | 0 | 0 | 0 | 0 | 820 | +0 | equal |
| contestant-journey | `tests/e2e-runs/213-01-contestant-journey` | 0 | 7 | 7 | 0 | 0 | 0 | 0 | 7 | +0 | equal |

Neither run was void; both restores ended `ok`. The plan's second verify block passes as written.

## Deviations from Plan

**1. [Rule 3 - Blocking] The spike route no longer exists under `apps/frontend/src/routes/spike/preference-order/`**
- **Found during:** Task 1
- **Issue:** Phase 211 (`f456d2cc4`) removed the route and stashed its source in `.planning/spikes/044-preference-order-demo/source/`, so the plan's source paths and the `src/routes/spike` unit-test filter did not exist.
- **Fix:** `git mv` the class and its test from the stash into `apps/frontend/src/lib/utils/`; re-pointed the stash's four importers (`RankingButtons.svelte`, `RankingGrab.svelte`, `RankingPool.svelte`, `sortable.svelte.ts`) to `#lib/utils/orderedSelection.svelte.ts`; dropped `src/routes/spike` from the unit filter. The "spike route keeps no copy" truth holds: the stash has none. Plan 213-02's trimming of the spike route has nothing left to trim in `apps/`.
- **Commit:** `646613f7b`

**2. Acceptance check `grep -rln '\.\./\.\./\.\./routes' apps/frontend/src/lib` is not empty**
- It matches three files that were already there at the plan base (`requireAdminIdentity.test.ts`, `emailSentLoad.test.ts`, `getUserRoundTrip.test.ts`, which import route loads for testing). `Input.svelte`, the guard's target, has no such import. Nothing changed.

## Known Stubs

None.

## Self-Check: PASSED
