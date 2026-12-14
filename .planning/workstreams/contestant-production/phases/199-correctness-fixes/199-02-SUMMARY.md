---
phase: 199-correctness-fixes
plan: 02
subsystem: ui
tags: [svelte5, input, select-multiple, effect, playwright, pageerror]

requires: []
provides:
  - "Input select-multiple effect safe after a spread parent resets `value` to undefined; unknown ids dropped"
  - "Component test with a spread harness (ordered + unordered prop reset, unknown id)"
  - "contestant-journey pageerror assertion across the profile steps 12-13"
affects: [205-ux (UX-04 extends this input), 200 (A11Y-09 edits Input.svelte classes)]

tech-stack:
  added: []
  patterns:
    - "Test-only harness that spreads a $derived props object into a component, reproducing QuestionInput's <Input {...allProps} />"
    - "E2E pageerror collector scoped to a step range with page.on/page.off and one hard assertion"

key-files:
  created:
    - apps/frontend/src/lib/components/input/__tests__/SpreadInputHarness.svelte
    - apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/input/Input.svelte
    - tests/tests/specs/contestant/contestant-journey.spec.ts

key-decisions:
  - "Guard in the effect with a local `ids` array (no `$bindable([])` default, no write to `value`), keeping the bindable contract other callers rely on"
  - "The pageerror listener reaches Playwright (red seen on it), so the console-listener fallback was not needed"

patterns-established:
  - "Spread harness: `__tests__/SpreadInputHarness.svelte` for prop-reset reproduction of spread-mounted inputs"

requirements-completed: [FIX-06]

duration: 107min
completed: 2026-11-28
---

# Phase 199 Plan 02: Select-multiple prop-reset guard (FIX-06) Summary

**`Input`'s select-multiple effect now reads `value` through a local array, empty when a spread parent has reset it to `undefined`, and drops unknown ids. A spread-harness component test and a journey `pageerror` assertion pin the fix; both were seen red first.**

## Performance

- **Duration:** about 107 min, most of it waiting on the shared E2E lock (a deadlock, see Deviations) and the 45-minute GREEN run
- **Started:** 2026-11-28T17:29Z
- **Completed:** 2026-11-28T19:16Z
- **Tasks:** 2/2
- **Files modified:** 4 (2 created, 2 modified)

## Accomplishments

- FIX-06 holds. A candidate whose profile has an ordered multiple-choice info question with no answer can upload a portrait and save without an unhandled `reading 'map'` error. In the journey run without the fix the error surfaced as a `pageerror` from `$effect in Input.svelte in QuestionInput.svelte`.
- An id in `value` that no option carries is dropped from the selected list instead of becoming an `undefined` entry. The false comment "We can be sure all ids are valid…" and the non-null `!` are removed.
- `Input.svelte` changes only inside the select-multiple `$effect` (+4/−2). Markup and class strings are untouched, so the Phase 200 A11Y-09 overlap is clean.

## Task Commits

1. **Task 1 RED: spread-harness component test** - `f39e9c340` (test)
2. **Task 1 GREEN: guard the select-multiple effect** - `3888caa26` (fix)
3. **Task 2: journey pageerror assertion** - `5796cb70a` (test)

## Evidence

### Task 1 (vitest)

- **RED** against the unmodified `Input.svelte`: `yarn vitest run src/lib/components/input/Input.selectMultiple` gave 2 failed and 1 passed.
  - ordered: `TypeError: Cannot read properties of undefined (reading 'map') in $effect in Input.svelte in SpreadInputHarness.svelte`
  - unordered: `TypeError: Cannot read properties of undefined (reading 'includes')`, with the same stack
  - The unknown-id case passed before the fix as well, because `ensureValue` already filters ids at init. The plan requires red only for the two prop-change cases.
- **GREEN:** `yarn vitest run src/lib/components/input/` passes, 13 files and 254 tests. `yarn check` reports 0 errors and 0 warnings. eslint and prettier are clean on the touched files.
- **Acceptance greps:** `grep -c "we checked it above"` = 0; `grep -c "Array.isArray(value)"` = 3.

### Task 2 (E2E), every command exactly as run

All E2E commands use the replacement lock that the orchestrator sanctioned (see Deviations).

**RED**, run on HEAD 5796cb70a with the effect from f39e9c340 put back and restored inside the same locked shell:

```
cd /home/user/vaa-wt/p199 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && git show f39e9c340:apps/frontend/src/lib/components/input/Input.svelte > apps/frontend/src/lib/components/input/Input.svelte && trap "git checkout -- apps/frontend/src/lib/components/input/Input.svelte" EXIT && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-02-red --no-db-reset --no-watch --project contestant-journey'
```

- Run dir: `tests/e2e-runs/199-02-red`. Exit 1: 1 failed, 2 did not run, 4 passed.
- The failure is the new assertion in step 13 (`expect(received).toEqual(expected)`). It received `"Cannot read properties of undefined (reading 'map') in $effect in Input.svelte in QuestionInput.svelte in MainContent.svelte in +page.svelte …"`.
- The 2 "did not run" are the two serial tests after the journey test, a cascade of the red step.
- Listener used: `page.on('pageerror')`.
- After the run, `git diff HEAD -- apps/frontend/src/lib/components/input/Input.svelte` is empty and `git status --porcelain -- apps packages tests` is empty.

An earlier attempt at the same red command, under the old lock `flock "$HOME/.openvaa-e2e.lock" bash -c '…'`, waited on the deadlocked lock and was killed before it acquired it. It never swapped the file and produced no evidence.

**GREEN**, started 2026-11-28T18:22:17Z on HEAD 5796cb70a with an empty `git status --porcelain -- apps packages tests`:

```
cd /home/user/vaa-wt/p199 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-02-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'
```

- Run dir: `tests/e2e-runs/199-02-perm-closed-project`. Exit 0.
- **750 passed (44.8m)**: unexpected 0, skipped 0, flaky 0, no `VOID-host-suspend.txt`.
- The run's `head` file reads 5796cb70a0b9…, and the dev-server log has 0 `reading 'map'` lines.
- The stack restore printed `ok`.

### Project derivation (Task 2 step 2)

**(a) Importers of `Input`.**

Command:

```
git grep -lE "components/input['/]|<Input[ >]|QuestionInput" -- apps/frontend/src ':!*.test.ts' ':!**/__tests__/**'
```

Real importers of the barrel, confirmed with `git grep -lE "from '\$lib/components/input['/]"`:
- EmailField, PasswordSetter
- PasswordSignIn, RegistrationCodeField, RegistrationModeSelector
- IdentityProviderGate, EntitySelector
- `routes/admin/login`
- contestant `(nominated)/profile`, `(nominated)/questions/[questionId]`, `nominations/(edit)/details`, `(protected)/settings`, `register`

The pattern also matched files it should not have:
- NumberScaleInput, OpinionQuestionInput, QuestionChoices, EntityOpinions, the voter `questions/+layout`, `multiChoiceValidity.ts` and the contestant questions overview. They match only on the substring "QuestionInput" in a name or comment, or on `OpinionQuestionInput`, and none of them imports the Input barrel.

Walking component importers up to routes (scratch script `walk.py`, then `git grep` for the names reached through barrels) adds:
- contestant `forgot-password`, `password-reset`, `login/email`, `register/code/email`, `register/code/sign-in`
- admin `forgot-password`, `password-reset`
- the gate views in `contestant/(protected)/+layout.svelte` (set-password gate, identity-provider gate) and `admin/(protected)/+layout.svelte` (admin set-password gate)

**(b) Specs reaching those routes.** A scan of each spec for the route constants (`ContestantAppProfile|…Question|…LoginEmail|…Register*|…Settings|…ForgotPassword|…ResetPassword|…NominationDetails|AdminAppLogin|AdminAppForgotPassword|AdminAppResetPassword`), the page fixtures that drive them (`contestantLoginPage`, `contestantProfilePage`, `contestantQuestionPage`, `contestantSetPasswordGate`, `contestantIdentityProviderGate`, `contestantNominationEditor`, `adminLoginPage`, …) and literal paths. Each hit was then checked by reading the spec.

**(c) Spec files to projects.** `cd tests && npx playwright test --list --reporter=json --grep-invert @probe` (750 tests).

**Derived set (21 projects).** This includes every project the plan names.

| Project | Tests | Project | Tests |
|---|---|---|---|
| admin-access | 17 | contestant-password-recovery | 6 |
| admin-account-flows | 25 | invitation-landing | 8 |
| contestant-a11y-scan | 35 | perm-answers-locked | 6 |
| contestant-code-registration | 6 | perm-closed-project | 22 |
| contestant-email-registration | 17 | perm-contestant-nominations | 104 |
| contestant-entity-selection | 48 | perm-disable-allow-open | 3 |
| contestant-entry-phone | 24 | perm-localisation-positive | 2 |
| contestant-entry-scan | 42 | perm-organization-editing | 47 |
| contestant-identity-provider | 44 | perm-startfromcg | 6 |
| contestant-journey | 3 | perm-unnominated-entities | 70 |
| | | voter-prefs-tracking | 26 |

**Excluded, each with the derivation line that excludes it:**
- **bank-auth:** has no browser; it POSTs to the Edge Function directly.
- **perm-access-disable:** only asserts the `/contestant` entry screen, which renders no Input.
- **invitation-contract:** makes no navigation to any route listed above.
- **cold-entry-dataroot-contestant:** visits only `ContestantAppQuestions` (the overview), which does not import the barrel.
- **a11y-smoke, the voter-* projects and the perm display projects:** their specs reach only voter routes.

### Test-count deltas and title pins

- `contestant-journey` +0: the assertion sits inside the existing `full contestant journey end-to-end` test, so no title changes.
- 0 in every other derived project.
- No sibling plan's SUMMARY was in HEAD when the GREEN run started, so the expected counts equal the `--list` counts above. The GREEN run matches them in every project, with 750 in total.

## Files Created/Modified

- `apps/frontend/src/lib/components/input/__tests__/SpreadInputHarness.svelte`: a test-only harness that spreads a `$derived` props object into `Input`, with a label setter for prop changes.
- `apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts`: the ordered and unordered prop-reset cases and the unknown-id case. It checks both a `flushSync()` throw and a `window` `error` listener.
- `apps/frontend/src/lib/components/input/Input.svelte`: the select-multiple effect reads a local `ids` array; the ordered branch uses a type-guard filter.
- `tests/tests/specs/contestant/contestant-journey.spec.ts`: a `pageerror` collector from before step 12, asserted and removed at the end of step 13.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] `.svelte-kit` missing in the worktree.**
- **Found during:** Task 1.
- **Issue:** vitest failed at startup with "Tsconfig not found".
- **Fix:** `npx svelte-kit sync` in `apps/frontend`. Nothing was committed for this.

**2. [Rule 1 - Bug] Two problems in the new files.**
- **Found during:** Task 1 verification.
- **Issue:** svelte-check rejected a local named `props` in the harness (`$props` used before its declaration). eslint `func-style` rejected the arrow-function listener in the test.
- **Fix:** renamed the local to `inputProps` and made the listener a function declaration.
- **Commit:** 3888caa26.

**3. [Rule 1 - Bug] The plan's derivation grep drops every contestant path.**
- **Found during:** Task 2 step 2.
- **Issue:** the exclusion `':!*test*'` also excludes every path containing "con**test**ant".
- **Fix:** used `':!*.test.ts' ':!**/__tests__/**'` instead.

### Orchestrator-sanctioned changes

**4. The E2E lock was replaced.**
- **What happened:** `dockerd` (PID 11819) and `containerd` were started by an `openvaa-stack-up` running under `flock "$HOME/.openvaa-e2e.lock"`. They inherited the lock's descriptor (fd 3) and held the lock indefinitely, which deadlocked every queued run. I reported this as a checkpoint.
- **Resolution:** with the user's approval the orchestrator killed the stale waiters and switched every lock to `flock -o "$HOME/.openvaa-e2e-v2.lock" …`. With `-o`, children such as a cold-started dockerd don't inherit the lock. Every evidence run above used it.

**5. One dependency-covering GREEN run instead of 21 per-project runs.**
- **Why:** measured with `npx playwright test --list --reporter=json --grep-invert @probe --project <p>`. `perm-closed-project` runs after every leaf of the suite, so its own `--project` run pulls in all 750 tests and all 21 derived projects. No smaller run can cover `perm-closed-project`.
- **Other closures measured:** `voter-prefs-tracking` 586 tests and 17 derived projects; `contestant-identity-provider` 632 and 18; `admin-access` 605 and 18; `perm-unnominated-entities` 452 and 15; `contestant-journey` 7 and 1.
- **Result:** one run, `tests/e2e-runs/199-02-perm-closed-project`, covered all 21 derived projects with the counts in the table above, all passed. The orchestrator allowed this.
- **Status:** it is a targeted run whose dependency closure equals the suite. It is **not** the phase's closing full run.

**6. Scratch file name collision.** Another executor overwrote `list.json` in the shared scratchpad. I regenerated the listing as `199-02-list.json`. No effect on the evidence.

---

**Total deviations:** 3 auto-fixed (1 blocking, 2 bugs) and 3 process deviations sanctioned by the orchestrator. There was no scope creep.

## Issues Encountered

The shared lock deadlock (deviation 4) cost about 35 minutes of waiting and one checkpoint round-trip.

## Known Stubs

None.

## Next Phase Readiness

- Phase 205 (UX-04) can extend the select-multiple input on top of the guarded effect.
- Plan 199-04 (wave 2) edits `contestant-journey.spec.ts` next. The `pageerror` block sits immediately before the `Step 12` comment and closes at the end of step 13.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/components/input/__tests__/SpreadInputHarness.svelte
- FOUND: apps/frontend/src/lib/components/input/Input.selectMultiple.svelte.test.ts
- FOUND commits: f39e9c340, 3888caa26, 5796cb70a
- FOUND run dirs: tests/e2e-runs/199-02-red (exit 1 on the new assertion), tests/e2e-runs/199-02-perm-closed-project (exit 0, 750 passed)

## Orchestrator record

- **REQUIREMENTS.md:** tick FIX-06 (plan 199-02 complete).
- **ROADMAP.md:** phase 199, mark plan 199-02 complete.
- **STATE.md:**
  - Record plan 199-02 done, about 107 min, 2 tasks, 4 files.
  - Add the decision: "FIX-06: select-multiple effect guarded with a local `ids` array and a type-guard filter; no `$bindable([])` default, no write to `value`."
  - Add a convention note: E2E lock is now `flock -o "$HOME/.openvaa-e2e-v2.lock"`. The old lock was deadlocked because dockerd inherited it.
- **Test-count deltas for sibling plans to sum:** contestant-journey +0. All 21 derived projects are green at HEAD 5796cb70a: 750/750 in `tests/e2e-runs/199-02-perm-closed-project`.
- **For the phase-closing full run:** this plan's GREEN run already exercised all 750 tests at 5796cb70a. It is not the closing full run, but it is a clean baseline with 0 `reading 'map'` lines in the dev-server log.
