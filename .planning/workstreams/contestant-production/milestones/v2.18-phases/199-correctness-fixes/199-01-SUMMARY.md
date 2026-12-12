---
phase: 199-correctness-fixes
plan: 01
subsystem: contestant-app
tags: [sveltekit, depends, invalidate, afterNavigate, svelte5, playwright]

requires: []
provides:
  - "CONTESTANT_ENTITY_DEPENDENCY = 'app:contestant-entity' (apps/frontend/src/lib/contestant/utils/entityDependency.ts), registered by the entity-level load"
  - "Entity layout refresh: afterNavigate invalidates the key on every in-app navigation inside one entity (question to question included), not on enter, popstate or an entity change"
  - "Apply-if-changed guard (setDataRoot / userData.init only on changed data) and keep-last-good on a failing background refresh"
  - "contestantEntityPages.openQuestion(entity, questionExternalId) fixture step"
affects: [201 (can invalidate(CONTESTANT_ENTITY_DEPENDENCY) instead of invalidateAll), 202, 205, 207 (LOAD-06 measures the extra request per answer), 209, 200 (scan entries in perm-unnominated-entities)]

tech-stack:
  added: []
  patterns:
    - "SvelteKit dependency key on a server load plus afterNavigate -> invalidate(key) in the layout, never from beforeNavigate/onNavigate"
    - "Plain in-flight counter decremented one tick() after invalidate settles, read by a $derived to keep the last good data"
    - "Component test drives the real invalidate -> data -> settle order through a mocked invalidate that mutates a $state props holder"

key-files:
  created:
    - apps/frontend/src/lib/contestant/utils/entityDependency.ts
  modified:
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/+layout.server.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.tracking.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/layout.server.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/afterSave.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/layout.server.test.ts"
    - tests/tests/specs/perm/perm-unnominated-entities.spec.ts
    - tests/tests/fixtures/contestant/contestantEntityPages.fixture.ts
    - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts

key-decisions:
  - "A Back/Forward (popstate) navigation inside the entity does not refresh: it shows the page as the browser left it, which contestant-entity-selection pins ('Back to the home reads nothing from the server') for a user whose sign-out failed"
  - "The refresh skips entry, popstate and a navigation that changes or leaves the entity; no route filter otherwise (question -> question refreshes)"
  - "One --project perm-closed-project run (closure = the whole 758-test listing) covers all 27 derived projects instead of 27 separate runs"

patterns-established:
  - "afterNavigate refresh with apply-if-changed guard and keep-last-good counter (entity +layout.svelte)"

requirements-completed: [FIX-05]

duration: about 4 h 10 min (most of it on the shared E2E lock and five whole-closure runs)
completed: 2026-11-29
---

# Phase 199 Plan 01: Entity refresh on the next in-app navigation (FIX-05) Summary

**The entity-level load registers `app:contestant-entity`; the entity layout invalidates it from `afterNavigate` on every in-app navigation inside one entity (question to question included), applies only changed data, and keeps the last good data when that refresh fails. An administrator's nomination or answer change now shows on the candidate's next in-app navigation, without signing out.**

## Performance

- **Started:** 2026-11-28T21:15Z
- **Completed:** 2026-11-29T01:30Z
- **Tasks:** 3/3
- **Commits:** 9 task commits
- **Files:** 1 created, 12 modified

## Accomplishments

- FIX-05 holds. Four new `follow:` E2E tests cover the cases: a nomination added while the home is open, a nomination removed, an answers change (menu badge and home task count), and a nomination removed while a question is open, where the move to the next question leads home.
  - The tests were red twice against the stale layout: run `199-01-red` (the original test bodies) and run `199-01-red-2` (the final bodies).
  - They are green in the closure run `199-01-perm-closed-project-5`: 758 passed, 0 failed, 0 did not run.
- The entity load still reads no `url` property, no `route` and only the `entityType` and `entityId` params. The tracking test pins `depends(CONTESTANT_ENTITY_DEPENDENCY)` as a sixth guarantee.
- A refresh that brings identical data calls neither `setDataRoot` nor `userData.init`.
- A background refresh that fails keeps the page and logs the failure. A failed read on first entry, on an entity change or through `rereadPageData` still shows the read-failure view.

## Task Commits

1. **Task 1 RED:** tracking test for the dependency key, plus the constant module. `e7f61a659` (test)
2. **Task 1 GREEN:** `depends(CONTESTANT_ENTITY_DEPENDENCY)` and the two docblocks. `cf51aa9b6` (feat)
3. **Task 3 RED:** four `follow:` tests, plus the `follow:` header prefix. `2d0cdcc8d` (test)
4. **Task 2 RED:** component tests for the layout. `850cf91c4` (test)
5. **Task 2 GREEN:** `afterNavigate` refresh, guard, keep-last-good. `2287178d4` (fix)
6. **Deviation:** no refresh on popstate. `b2a8eaf0e` (fix)
7. **Deviation:** journey step-18 timeout. `eaa2f6be6` (test). Superseded by the next commit.
8. **Deviation:** the overview's page-load wait after a full load. `5d8795cb7` (test)
9. **Deviation:** fixes to the `follow:` tests' menu steps and question entry, plus `openQuestion`. `48e168510` (test)

## Evidence

### Task 1 (vitest)

- **RED:** `layout.tracking.test.ts` had 8/8 failing, on `the load takes depends, fetch, locals, params and parent from the event and nothing else: expected [ 'fetch', 'locals', 'params', …(1) ] to deeply equal [ 'depends', 'fetch', 'locals', …(2) ]`.
- **GREEN:** the four listed files pass, 60 tests.
- **Greps:**
  - `depends(CONTESTANT_ENTITY_DEPENDENCY)` occurs 1 time.
  - "not on a navigation between the pages of one entity" occurs 0 times.
  - "runs once per entry" occurs 0 times.

### Task 2 (vitest + svelte-check)

- **RED against the unmodified layout:** 6 of 14 failed.
  - The three "invalidates the entity key…" cases (home → nominations, question → question, same page and same params).
  - "applies identical data once, and changed data again".
  - The two keep-last-good cases. Both assert first that `invalidate` ran and that the failure data reached the layout, so they cannot pass vacuously.
  - The "does not invalidate" cases and the "settled refresh then failure shows the read-failure view" case passed before the fix as well. The plan requires red only for the new behaviour.
- **GREEN:**
  - The entity route directory passes: 20 files, 546 tests. That count includes the popstate case added later.
  - `yarn check` reports 0 errors and 0 warnings.
  - The full frontend vitest passes: 340 files, 8909 tests (33 skipped).
- **Greps:**
  - `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` occurs 1 time. `beforeNavigate|onNavigate|view-transition-name` occurs 0 times.
  - `const { setDataRoot, userData } = getContestantContext();` occurs 1 time.
  - `route.id` occurs 0 times. `await tick()` occurs 1 time. `let refreshing` occurs 0 times.
  - No keep-last-good test sets the in-flight count by hand.
- **Comment hygiene** of the added lines (`git diff 27ae30245 -- apps/frontend/src tests/tests | grep -E '<plan regex>'`): no output.

### Task 3 (E2E), every command exactly as run

The lock is the replacement `flock -o "$HOME/.openvaa-e2e-v2.lock"` (see Deviations). Each run is one locked shell that re-points the stack at this checkout.

**RED 1**, on HEAD 850cf91c4. That is after Task 1's commit. The layout source was untouched; only the test commit for the Task 2 component tests had landed.

```
cd /home/user/vaa-wt/p199 && date -u +%FT%TZ && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-red --no-db-reset --no-watch --project perm-unnominated-entities'
```

- Run dir `tests/e2e-runs/199-01-red`. Exit 1: **4 failed, 456 passed**. The 4 failures are exactly the four `follow:` tests, each on the stale view:
  - The added nomination: expected 1 card, received 0.
  - The removed nomination: expected 0 cards, received 1.
  - The answers change: badge expected "1", received "2".
  - The question case: URL stayed on question 2. The save itself was not refused, so the nomination form of the test was used, not the answers fallback.

**GREEN attempt 1**, on HEAD 2287178d4 with porcelain empty.

```
cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests; git rev-parse --short HEAD; date -u +%FT%TZ; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'
```

- Exit 1: 2 failed, 424 did not run, 332 passed.
- Both failures were contestant-entity-selection tests of a failed sign-out (lines 1516 and 1671), at "Back to the home reads nothing from the server".
- The trace shows the Back navigation sending `…/__data.json?x-sveltekit-invalidated=00010` and the redirect to login. Fixed in b2a8eaf0e (Deviation 1).

**GREEN attempt 2**, on HEAD b2a8eaf0e. The same command, with `--run-dir tests/e2e-runs/199-01-perm-closed-project-2`.

- Exit 1: 1 failed, 426 did not run, 331 passed.
- The failure was contestant-journey step 18. The overview was still `main: Loading…` 5 s after a full page load.
- The trace shows about 550 Vite module requests between the document and the client's first data request, about 5 to 6 s. Step 17's own wait took 4.7 s in the same run.

**GREEN attempt 3**, on HEAD eaa2f6be6, with `--run-dir tests/e2e-runs/199-01-perm-closed-project-3`.

- Exit 1: 1 failed, 426 did not run, 331 passed.
- The failure was contestant-journey step 17, where `expectContinuePrompt` has a 5 s timeout, on the same loading view. The fix moved into the fixture and journey (5d8795cb7, Deviation 2).

**GREEN attempt 4**, on HEAD 5d8795cb7, with `--run-dir tests/e2e-runs/199-01-perm-closed-project-4`.

- Exit 1: 4 failed, 218 did not run, 536 passed. The journey was green this time.
- The failures were this plan's own `follow:` tests, with bugs that RED 1 never reached because it failed earlier in each test:
  - Tests 1 and 2 opened the menu before `navMenu.goHome()`, which opens the menu itself, so the toggle could not be clicked.
  - Test 3 read the badge in an open menu and then called `goHome`.
  - Test 4: the refresh after the overview → question-1 navigation read the nomination removal before the save. It redirected home, and the choice click waited until the 180 s test timeout.
- Fixed in 48e168510 (Deviation 3).

**RED 2 and the final GREEN**, one locked shell on HEAD 48e168510. The red layout was restored by a trap before the green run, and the porcelain was checked empty between the two.

```
cd /home/user/vaa-wt/p199 && date -u +%FT%TZ && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && F="apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && ( trap "git checkout -- \"$F\"" EXIT; git show cf51aa9b6:"$F" > "$F" && echo "red layout swapped: $(git diff --stat HEAD -- "$F" | tail -1)" && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-red-2 --no-db-reset --no-watch --project perm-unnominated-entities; echo "red exit=$?" ) ; echo "after-red porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) at $(date -u +%FT%TZ)" && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-01-perm-closed-project-5 --no-db-reset --no-watch --project perm-closed-project'
```

- **RED 2** (`tests/e2e-runs/199-01-red-2`): **4 failed, 456 passed**, with the four final `follow:` bodies against the pre-Task-2 layout:
  - The added nomination: 0 cards, expected 1.
  - The removed nomination: 1 card, expected 0.
  - The answers change: badge "2", expected "1".
  - The question case: the URL stayed on question 2.
  - Afterwards: `after-red porcelain=[] head=48e168510 at 2026-11-29T00:39:29Z`.
- **GREEN** (`tests/e2e-runs/199-01-perm-closed-project-5`):
  - Started 2026-11-29T00:40:10Z with porcelain empty; the `head` file reads 48e168510d4e….
  - Exit 0: **758 passed (41.9 m)**. Unexpected 0, skipped 0, flaky 0, did not run 0, no `VOID-host-suspend.txt`. The restore printed `ok`.

### Project derivation (Task 3 step 2)

(a) `git ls-files 'apps/frontend/src/routes/contestant/(protected)/\[entityType=servedEntityType\]/\[entityId=uuid\]/**/+page.svelte'` lists 8 pages:
- `(nominated)/preview`, `(nominated)/profile`, `(nominated)/questions`, `(nominated)/questions/[questionId]`
- `nominations`, `nominations/(edit)/constituencies`, `nominations/(edit)/details`, `nominations/(edit)/elections`
- The entity home `+page.svelte` sits beside the layout.

(b) `git grep -lE "ContestantApp(Home|Profile|Questions|Question|Preview|Nominations|NominationEditor|Settings|Help|Privacy)|/contestant/" -- tests/tests/specs tests/tests/fixtures` matched:
- 27 fixtures, among them contestantEntityPages, contestantNominationsPage, contestantQuestionPage, contestantQuestionsOverviewPage, contestantProfilePage, headerLogout and identityProviderFlow.
- 34 spec files.
- The importers of each matching fixture were followed transitively through `fixtures/` and `utils/` to the specs (scratch script; the list is in the scratchpad `199-01/fixture-importers.txt`).

(c) `cd tests && npx playwright test --list --reporter=json --grep-invert @probe` maps the spec files to projects. It lists 758 tests: the 750 of 199-02's run, plus 4 from 199-03, plus 4 from this plan.

**Derived set: 27 projects**, with every project the plan names among them:
- admin-access, admin-account-flows
- cold-entry-dataroot, cold-entry-dataroot-contestant
- contestant-a11y-scan, contestant-code-registration, contestant-email-registration, contestant-entity-selection, contestant-entry-phone, contestant-entry-scan, contestant-identity-provider, contestant-journey, contestant-password-recovery, contestant-terms-gate-phone
- invitation-landing
- perm-access-disable, perm-answers-locked, perm-closed-project, perm-contestant-nominations, perm-disable-allow-open, perm-hide-hero, perm-localisation-positive, perm-organization-editing, perm-question-video, perm-startfromcg, perm-unnominated-entities
- voter-prefs-tracking

**Coverage:**
- `npx playwright test --list --grep-invert @probe --project perm-closed-project` prints `Total: 758 tests in 140 files`, the whole listing.
- `--project perm-unnominated-entities` prints 460. Its closure misses admin-access, cold-entry-dataroot, cold-entry-dataroot-contestant, contestant-identity-provider, invitation-landing, perm-closed-project, perm-contestant-nominations and voter-prefs-tracking.
- So the one `--project perm-closed-project` run covers all 27 derived projects (Deviation 4).

## Test-count deltas and title pins

Against the last listing (199-02's 750-test run) plus the sibling plans already in HEAD: 199-03 SUMMARY gives contestant-entry-phone +4.

- **perm-unnominated-entities: +4** (70 → 74). The four titles:
  - `follow: a nomination the administrator adds while the home is open is listed after the next in-app navigation`
  - `follow: a nomination the administrator removes while the home is open is gone after the next in-app navigation`
  - `follow: answers the administrator changes are counted after the next in-app navigation`
  - `follow: a nomination the administrator removes while a question is open leads home on the move to the next question`
- **0 in every other project.** contestant-journey stays at 3: two of its steps were edited, and no test was added or renamed.
- **Final run counts**, all matching expected:
  - admin-access 17, admin-account-flows 25, cold-entry-dataroot 3, cold-entry-dataroot-contestant 1
  - contestant-a11y-scan 35, contestant-code-registration 6, contestant-email-registration 17, contestant-entity-selection 48, contestant-entry-phone 28, contestant-entry-scan 42, contestant-identity-provider 44, contestant-journey 3, contestant-password-recovery 6, contestant-terms-gate-phone 2
  - invitation-landing 8
  - perm-access-disable 3, perm-answers-locked 6, perm-closed-project 22, perm-contestant-nominations 104, perm-disable-allow-open 3, perm-hide-hero 1, perm-localisation-positive 2, perm-organization-editing 47, perm-question-video 4, perm-startfromcg 6, perm-unnominated-entities 74
  - voter-prefs-tracking 26
  - Total 758.
- **Acceptance greps:**
  - `grep -c "test('follow:"` = 4.
  - `` `follow:` `` in the header = 1.
  - `expect.soft|page.locator|getByTestId` in the spec: 0 before, 0 after.
  - eslint passes on the spec and the fixture.

## Deviations from Plan

**1. [Rule 1 - Bug] A Back/Forward navigation does not refresh the entity** (b2a8eaf0e)
- **Found by:** GREEN attempt 1. contestant-entity-selection pins "Back to the home reads nothing from the server" after a sign-out that failed with its cookies cleared. The popstate refresh sent the user to login.
- **Fix:** `afterNavigate` also returns on `type === 'popstate'`. A component case covers it, and the docblock says so.
- **Reading of the plan:** DISC-05-A's strict reading ("every navigation inside one entity other than `enter`") did not consider history traversal. The existing suite, which the plan requires to stay green, forbids a server read on Back. **For the orchestrator:** FIX-05 now holds for in-app navigations (link, goto, form). A Back/Forward shows the browser's copy until the next in-app navigation.

**2. [Rule 1 - Bug, test] The questions overview gets a page-load wait after a full load** (eaa2f6be6, then 5d8795cb7)
- **Found by:** GREEN attempts 2 and 3.
- **Issue:** after `page.goto('/en/contestant/questions')`, contestant-journey asserted cards and the continue prompt with the 5 s default. The page shows `Loading…` until the client has loaded its modules and the question data, which took about 5 to 6 s in Vite dev mode on this shared host.
- **Fix:**
  - `expectPageVisible` in `contestantQuestionsOverviewPage.fixture.ts` waits `TIMEOUTS.slowPage` (10 s) instead of 5 s.
  - The journey's eight `page.goto('/en/contestant/questions')` calls now go through `contestantQuestionsOverviewPage.goToPage()`.
- **Not ruled out:** the per-navigation refresh may add server load that slows this. That is unmeasured here; Phase 207 (LOAD-06) measures it.

**3. [Rule 1 - Bug, test] Fixes to this plan's own `follow:` tests** (48e168510)
- **Menu steps:** tests 1 and 2 no longer open the menu before `navMenu.goHome()`, which opens it itself. Test 3 closes the menu with `navMenu.closeNav()` before `goHome`.
- **Question entry:** test 4 opens question 1 by a full page load with the new `contestantEntityPages.openQuestion` step, listed in the fixture's Surface docblock, instead of overview → Start. A refresh of an earlier in-app navigation can no longer read the administrator's change before the move to question 2.
- **Effect:** `contestantQuestionsOverviewPage` is no longer a fixture of that test.
- **Red evidence:** the tests were made red again in their final form (RED 2).

**4. Coverage by one closure run instead of one run per project**
- The prompt's lock rules say to use one run when one `--project` closure covers several projects.
- `--project perm-closed-project` lists all 758 tests and so covers the 27 derived projects. It ran four times red (attempts 1 to 4) and once green (attempt 5); no two whole-suite-sized runs were made for the same tree.
- It is not the phase's closing full run.

**5. Lock substitution**
- Every `flock "$HOME/.openvaa-e2e.lock" …` in the plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, in the orchestrator's one-shell form (`yarn db:stop`, `openvaa-stack-up`, then the wrapper).

**6. [Rule 3 - Blocking] Neighbouring test fakes extended**
- `layout.server.test.ts`, the entity one: its fake event carries `depends`.
- `(protected)/layout.server.test.ts`: it drives the entity load directly, so its fake event carries `depends`. That is the test file only; Phase 198 owns the load file and it is untouched.
- `nominations/(edit)/details/afterSave.svelte.test.ts`: it mounts the entity layout, so its `$app/navigation` mock exports `afterNavigate` and `invalidate`.
- Without these, the tests failed with `depends is not a function` or a missing mock export.

**7. Ordering**
- The RED E2E run made after Task 1 also had Task 2's component-test commit (850cf91c4) in HEAD. That commit holds tests only: the layout source was unchanged, and no file the dev server serves had changed.

## Issues Encountered

- About 1 h 15 min went to waiting on the shared lock behind Phase 200 runs.
- Each failed green attempt cascaded into "did not run" for the rest of the closure, so every fix needed a fresh 42-minute closure.

## Known Stubs

None.

## Threat Flags

None. T-199-01: every rerun re-runs membership and the RLS-bound reads, and the `(nominated)` redirect is followed (test 4). T-199-02: one background request per in-app navigation, no retry, and identical data is not re-applied.

## Self-Check: PASSED

- `apps/frontend/src/lib/contestant/utils/entityDependency.ts`: FOUND.
- Commits e7f61a659, cf51aa9b6, 2d0cdcc8d, 850cf91c4, 2287178d4, b2a8eaf0e, eaa2f6be6, 5d8795cb7 and 48e168510: all FOUND in `git log`.
- Run dirs `tests/e2e-runs/199-01-red`, `199-01-red-2` and `199-01-perm-closed-project{,-2,-3,-4,-5}`: present. Only `-5` is green, and it is the evidence.

## Orchestrator record

Record or tick these (not edited here, per the orchestrator's rule):
- **REQUIREMENTS.md:** tick **FIX-05**.
- **ROADMAP.md:** Phase 199, plan 199-01 complete (3/7 with 199-02 and 199-03).
- **STATE.md decisions:**
  - The entity layout refreshes the entity load (`invalidate(CONTESTANT_ENTITY_DEPENDENCY)`) on every in-app navigation inside one entity, question to question included. It does not refresh on enter, on a Back/Forward (popstate), or on a navigation that changes or leaves the entity.
  - Phase 201 can use `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` from `$lib/contestant/utils/entityDependency` instead of `invalidateAll()`.
  - The `contestantQuestionsOverviewPage.expectPageVisible` / `goToPage` wait is now `TIMEOUTS.slowPage`.
- **STATE.md metrics:** 199-01, about 250 min, 3 tasks, 13 files.
- **Test-count delta for the phase-closing run to sum:** perm-unnominated-entities +4 (titles above). 0 elsewhere.
- **Phase 200 overlap:** this plan added the `follow:` prefix to the header and four tests to `perm-unnominated-entities.spec.ts`. Phase 200's `UNLOCKED_SCANS` edit rebases onto it.
- **For Phase 207 (LOAD-06):** the answering flow now sends one background entity `__data.json` per question-to-question move. Full-load hydration of the questions overview measured about 5 to 6 s in dev mode on this box.
