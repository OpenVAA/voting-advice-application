---
phase: 199-correctness-fixes
plan: 03
subsystem: ui
tags: [svelte5, input, multiple-text, tailwind4, container-query, reflow, wcag-1.4.10, playwright]

requires: []
provides:
  - "MultipleTextPart rows wrap to two lines in a container narrower than 22rem; the field and buttons share one line at 22rem and wider"
  - "The hidden language label is sr-only: it takes no width and still names the field through aria-labelledby"
  - "Four phone tests in contestant-entry-phone that measure the base candidate's profile at 320 and 390 px, with the translations hidden and shown"
  - "contestantProfilePage.openQuestionTranslations(label) step"
affects: [200 (A11Y-09 edits rowInputClass in MultipleTextPart.svelte), 205 (UX), 206 (I18N-11 320 px sign-off)]

tech-stack:
  added: []
  patterns:
    - "Tailwind 4 container query on a form part: `@container` on the list, `basis-full @min-[22rem]:basis-0` on the growing field, `ms-auto` on the trailing button group"
    - "Visually hidden label kept in the DOM with `class:sr-only` so that the `aria-labelledby` ids still resolve"

key-files:
  created: []
  modified:
    - apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte
    - tests/tests/specs/contestant/contestant-entry-phone.spec.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts

key-decisions:
  - "Kept the `@min-[22rem]:` threshold. Measured: the 1280 px container is 576 px wide and stays on one line; the 390 px container is 350 px, just under 352 px, so it wraps. With the translations shown at 390 px, a one-line field would be 78 px wide, which is under 8rem."
  - "The multiple-text question's label `/\\[qu-info-multipleText\\]/` lives as a constant in the spec, matching how contestant-journey addresses the same question"
  - "One dependency-closure run (`--project perm-organization-editing`, 384 tests) covers all six derived projects, replacing three separate per-project runs"

requirements-completed: [FIX-07]

duration: 125min
completed: 2026-11-28
---

# Phase 199 Plan 03: Multiple-text row fits a 320 px profile (FIX-07) Summary

**At 22rem and wider, a multiple-text row keeps its field and three buttons on one line. In a narrower container the field takes a line of its own and the buttons wrap to the end of the next line. While the translations are hidden, the language label is `sr-only`, so its 84 px no longer push the row wider and it still names the field. The base candidate's profile now fits 320 and 390 px. Four phone tests pin this, and each was seen red first.**

## Performance

- **Duration:** about 125 min, most of it waiting on the shared E2E lock (about 50 min behind a sibling phase's 45-minute closure run)
- **Started:** 2026-11-28T19:10Z
- **Completed:** 2026-11-28T21:15Z
- **Tasks:** 2/2
- **Files modified:** 3

## Accomplishments

- FIX-07 holds. Before the fix, the base candidate's profile overflowed a 320 px viewport by 8 px, with the translations hidden and with them shown. After it, the overflow is 0 at 320, 390 and 1280 px in both states.
- The `aria-labelledby` ids of every row field resolve in both states. The probe read the accessible name parts `['[qu-info-multipleText] Info: keywords.', 'English']` at every width.
- Every row button keeps its touch size: the probe measured 56 × 44 at every width. `Button` and `shared.ts` are untouched.

## Task Commits

1. **Task 1: phone tests for the profile fit (RED)** - `0bc950ac5` (test)
2. **Task 2: two-line rows in narrow containers, sr-only hidden label (GREEN)** - `3751f458a` (fix)

## Evidence: every command exactly as run

All commands use the replacement lock that the orchestrator sanctioned (see Deviations).

### RED: `tests/e2e-runs/199-03-red`

Run on HEAD 0bc950ac5, with the tests committed and the fix not yet written:

```
cd /home/user/vaa-wt/p199 && date -u +%FT%TZ && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-red --no-db-reset --no-watch --project contestant-entry-phone' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/red.log 2>&1; echo exit=$?
```

- The stack start, `openvaa-stack-up`, runs inside this same locked shell, which is the orchestrator's wrapper form.
- Exit 1: **2 failed, 74 passed** (3.5m).
- Both failures are 320 px tests, `phone 320: the profile does not overflow` and `phone 320: the profile does not overflow with a multiple-text question's translations shown`. Each failed on `expectNoHorizontalOverflow` with **`"overflow": 8`**, the measured overflow.
- Every pre-existing test passed, and so did both 390 px tests.

### NEGATIVE CONTROL: `tests/e2e-runs/199-03-red-control`

This run covers the two 390 px tests, which were green in RED. A deliberate `min-w-[26rem]` on the rows list was applied, checked and reverted inside one locked shell:

```
cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests; ls tests/e2e-runs/ | grep 199-03; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && F=apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte && trap "git checkout -- $F" EXIT && sed -i "s/<div class=\"flex flex-col gap-4\">/<div class=\"flex flex-col gap-4 min-w-[26rem]\">/" $F && test "$(grep -c "min-w-\[26rem\]" $F)" = 1 && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-red-control --no-db-reset --no-watch --project contestant-entry-phone' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/control.log 2>&1; echo exit=$?; git diff HEAD --stat -- apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte; git status --porcelain -- apps packages tests
```

- Exit 1: **4 failed, 72 passed** (3.2m).
- All four new tests failed on horizontal overflow: `"overflow": 116` at 320 px and **`"overflow": 46` at 390 px**, in both states.
- Afterwards, `git diff HEAD -- …MultipleTextPart.svelte` was empty and the porcelain was empty. The regression was never committed.
- A first attempt at the same command ran with a 10-minute background limit. It was killed while it still waited on the lock, before it acquired it, so it made no edit and no run directory.

### 320/390/1280 MEASUREMENT PROBE: `tests/e2e-runs/199-03-probe`

This is a throwaway test, `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/probe.snippet.ts`, appended to the spec and restored inside the locked shell. It was never committed.

```
cd /home/user/vaa-wt/p199 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && S=tests/tests/specs/contestant/contestant-entry-phone.spec.ts && trap "git checkout -- $S" EXIT && cat /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/probe.snippet.ts >> $S && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-probe --no-db-reset --no-watch --project contestant-entry-phone' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/probe.log 2>&1; echo exit=$?; git status --porcelain -- apps packages tests
```

- Run on HEAD 3751f458a. Exit 0: 77 passed, the 76 tests plus the probe. The porcelain was empty afterwards.
- This run is a measurement, not green evidence, because the tree was dirty during it.
- Results, from the first row of the base candidate's `[qu-info-multipleText]` (boxes in px):

| Viewport | Translations | Rows-list width | Field (x, y, w) | Button group (x, y, w) | Field cy / group cy | Overflow |
|---|---|---|---|---|---|---|
| 1280 × 800 | hidden | 576 | 352, 1540, 402 | 756, 1540, 172 | 1562 / 1562 (one line) | 0 |
| 1280 × 800 | shown | 576 | 438, 238, 316 (label 362–426, cy 260) | 756, 238, 172 | 260 / 260 (one line) | 0 |
| 390 | hidden | 350 | 20, 1648, 350 | 198, 1694, 172 | 1670 / 1716 (two lines) | 0 |
| 390 | shown | 350 | 20, 172, 350 (label alone on line 1, y 148) | 198, 218, 172 | 194 / 240 | 0 |
| 320 | hidden | 280 | 20, 1895, 280 | 128, 1941, 172 | 1917 / 1963 (two lines) | 0 |
| 320 | shown | 280 | 20, 172, 280 (label alone on line 1, y 148) | 128, 218, 172 | 194 / 240 | 0 |

- At 1280 px the field and its button group share one line (vertical centres equal, 0 px apart), and `scrollWidth − clientWidth = 0`.
- At 1280 px with the translations hidden, the field now starts at the list's left edge (x 352). It used to start after the invisible label, at about x 438. This is the "left margin" the operator asked to remove.
- When the label is visible it reads first: label, then field, then buttons.
- With the translations hidden the label is `sr-only` (64 × 1, absolutely positioned) and every `aria-labelledby` id resolves.

### TARGETED GREEN after the last code commit: `tests/e2e-runs/199-03-perm-organization-editing`

Started on HEAD 3751f458a. Before the run and inside the lock, `git status --porcelain -- apps packages tests` printed nothing. No plan in this worktree had an open red window: 199-02 closed its window, and 199-03's RED and control runs had ended.

```
cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests; git rev-parse --short HEAD; date -u +%FT%TZ; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-03-perm-organization-editing --no-db-reset --no-watch --project perm-organization-editing' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-03/green.log 2>&1; echo exit=$?
```

- The lock was acquired at 2026-11-28T20:53:58Z, and the in-lock line reads `in-lock porcelain=[] head=3751f458a`.
- Exit 0: **384 passed** (19.0m), with 0 unexpected, 0 skipped and 0 flaky. There is no `VOID-host-suspend.txt`, and `restore: ok`.
- Per-project counts in `results.json`:

| Project | Count |
|---|---|
| contestant-entry-phone | 28 |
| contestant-journey | 3 |
| perm-organization-editing | 47 |
| contestant-a11y-scan | 35 (includes `cand-profile` light and dark) |
| perm-answers-locked | 6 |
| perm-localisation-positive | 2 |

- All four new titles passed.

### Static checks

- `cd apps/frontend && yarn check`: 2479 files, 0 errors, 0 warnings.
- `yarn vitest run src/lib/components/input/`: 13 files and 254 tests passed.
- eslint and prettier are clean on all three touched files (`cd tests && npx eslint …` exits 0).
- Acceptance greps:
  - `class:opacity-0` = 0
  - `class:sr-only={!isTranslationsVisible}` = 1
  - `@container` = 1
  - "the profile does not overflow" = 2
  - `openQuestionTranslations` = 2
  - `git diff --name-only 720601f2f` lists exactly the three planned files, with no `shared.ts`.
- The comment-hygiene grep of the plan's `<verification>` over `git diff 720601f2f -- apps/frontend/src tests/tests` prints nothing.

## Project derivation (Task 2 step 6)

- `git grep -l MultipleTextPart -- apps/frontend/src ':!*.test.ts' ':!**/__tests__/**'` returns:
  - `input/Input.svelte` (the only renderer)
  - `parts/MultipleTextPart.svelte`, `parts/MultipleTextPart.type.ts` and `parts/README.md` (documentation only)
  - The plan's `':!*test*'` would also have dropped every contestant path, so I used the same corrected form as 199-02.
- `git grep -lE "multipleText" -- packages/dev-seed/src/templates tests/tests/setup` returns `packages/dev-seed/src/templates/e2e/base.ts` and `packages/dev-seed/src/templates/defaults/questions-override.ts`. The second is the demo default template, which no E2E project seeds. So only the base dataset holds a multiple-text question.
- These specs open the contestant profile (`git grep -lE "createContestantProfilePage|ContestantAppProfile|/profile" -- tests/tests/specs`):
  - `contestant-entry-phone` (base) and `contestant-journey` (fills `[qu-info-multipleText]`): included.
  - `a11y/contestant-a11y` → **contestant-a11y-scan**, which scans the base candidate's `cand-profile`: added. Its axe scan covers the label's new `sr-only` state.
  - `perm-organization-editing`: named by the plan.
  - `perm-answers-locked` and `perm-localisation-positive` open profiles, but their datasets (`buildMinimal` and bespoke questions) hold no multiple-text question. They are excluded from the derivation, but the run covered them anyway.
- **Derived set:** contestant-entry-phone, contestant-journey, perm-organization-editing, contestant-a11y-scan. All are inside the closure of `--project perm-organization-editing` (`npx playwright test --list --grep-invert @probe --project perm-organization-editing`: 384 tests).

## Test-count deltas and title pins

- **contestant-entry-phone +4** (24 → 28). New titles:
  - `phone 320: the profile does not overflow`
  - `phone 320: the profile does not overflow with a multiple-text question's translations shown`
  - `phone 390: the profile does not overflow`
  - `phone 390: the profile does not overflow with a multiple-text question's translations shown`
- Every other project: 0.
- **Sibling plans in HEAD when the green run started:** 199-02 (`199-02-SUMMARY.md`: contestant-journey +0).
- **Expected counts:** the last listing, which 199-02's 750-test run took on its HEAD, plus this plan's +4. That gives contestant-entry-phone 28, contestant-journey 3, perm-organization-editing 47, contestant-a11y-scan 35, perm-answers-locked 6 and perm-localisation-positive 2. Every count matches. The closure total is 384, which equals the `--list` count at 3751f458a.

## Files Created/Modified

- `apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte`:
  - `@container` on the rows list, and `flex-wrap` on the row.
  - `min-w-0 basis-full @min-[22rem]:basis-0` on `rowInputClass`, and `ms-auto` on the button group.
  - The label's `class:opacity-0` and `transition-opacity` are replaced by `class:sr-only`, and the label's comment says it still names the field.
- `tests/tests/specs/contestant/contestant-entry-phone.spec.ts`:
  - Two tests per width in `signed in, ${width}px wide`.
  - A `MULTIPLE_TEXT_QUESTION_LABEL` constant.
  - The header now describes the profile measurement, and the sessions paragraph notes that nothing on the profile is saved.
- `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts`: an `openQuestionTranslations(label)` step, listed in the Surface docblock.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] The plan's derivation grep `':!*test*'` excludes every `contestant` path.**
- **Fix:** used `':!*.test.ts' ':!**/__tests__/**'`, as 199-02 did.

**2. [Rule 3 - Blocking] eslint `simple-import-sort` on the spec's new import.**
- **Fix:** `eslint --fix` before the Task 1 commit.

### Orchestrator-sanctioned changes

**3. The E2E lock was replaced.**
- Every `flock "$HOME/.openvaa-e2e.lock" …` in the plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, in the orchestrator's one-shell form (`yarn db:stop` and `openvaa-stack-up`, then the wrapper).
- The old lock file is held by dockerd and is never used.

**4. One dependency-closure run instead of three per-project runs.**
- The plan asks for `contestant-entry-phone`, then `contestant-journey`, then `perm-organization-editing`.
- `perm-organization-editing` sits in the perm chain behind `PERM_CHAIN_ANCHOR`, so its closure of 384 tests already contains all of `contestant-entry-phone` (28), `contestant-journey` (3) and `contestant-a11y-scan` (35).
- One run, `199-03-perm-organization-editing`, therefore covers the whole derived set. This follows the orchestrator's note to choose the smallest set of runs.
- It is not a whole-suite run, and it is not the phase's closing full run.

**5. The plan's step-5 measurement was a separate probe run on a dirty tree.**
- The 1280 px probe had to run against a dev server scoped to the E2E project, which only the wrapper provides.
- I therefore appended the throwaway probe to the spec inside one locked shell (trap restore) and ran it once, measuring 320, 390 and 1280 px together.
- The clean green evidence is the separate run in deviation 4.

**6. Order inside Task 1.** The tests were committed (`0bc950ac5`) before the RED run, so the RED run's HEAD names exactly the tests it ran.

**7. Commands ran from `/home/user/vaa-wt/p199`.** The plan's `<verify>` blocks name `/home/user/voting-advice-application`. As the orchestrator instructed, every command ran in this worktree instead.

---

**Total deviations:** 2 auto-fixed and 5 process deviations, all sanctioned by the orchestrator or required by the worktree setup. There was no scope creep.

## Issues Encountered

- About 50 minutes of lock waiting behind sibling phases. One background wait was killed by its 10-minute limit before it acquired the lock, so nothing changed (see the NEGATIVE CONTROL section).
- A transient ` M` that `git status` showed on `MultipleTextPart.svelte` right after the control run was only a stat-dirty index. `git diff` was empty and the status cleared on refresh.

## Known Stubs

None.

## Next Phase Readiness

- Phase 200 A11Y-09 can add its border to `rowInputClass`. The class string now begins `input input-sm input-ghost grow min-w-0 basis-full @min-[22rem]:basis-0 …`.
- Phase 206 I18N-11 inherits a profile that fits 320 px with a multiple-text question.
- Sibling `MultilingualTextPart.svelte` still uses `opacity-0` on its hidden label, by design (DISC-07). No overflow has been measured there.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte, tests/tests/specs/contestant/contestant-entry-phone.spec.ts, tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
- FOUND commits: 0bc950ac5, 3751f458a
- FOUND run dirs: tests/e2e-runs/199-03-red (exit 1, 2 failed on overflow 8), tests/e2e-runs/199-03-red-control (exit 1, 4 failed on overflow), tests/e2e-runs/199-03-probe (exit 0, measurement), tests/e2e-runs/199-03-perm-organization-editing (exit 0, 384 passed)

## Orchestrator record

- **REQUIREMENTS.md:** tick FIX-07 (plan 199-03 complete).
- **ROADMAP.md:** phase 199, mark plan 199-03 complete.
- **STATE.md:**
  - Record plan 199-03 done, about 125 min, 2 tasks, 3 files.
  - Add the decision: "FIX-07: MultipleTextPart rows use a container query (`@container`, `basis-full @min-[22rem]:basis-0`, buttons `ms-auto`); the hidden language label is `sr-only` (kept in the DOM for aria-labelledby). shared.ts untouched."
- **Test-count deltas for sibling plans to sum:** contestant-entry-phone +4, with the four titles above. 0 in every other project.
- **Green at 3751f458a:** the closure of `--project perm-organization-editing`, 384/384, which contains contestant-entry-phone, contestant-journey and contestant-a11y-scan.
- **Phase 200 pre-flight gate:** 200-03 and 200-04 wait on 199-03, which is now complete.
