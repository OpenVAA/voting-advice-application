PLAN_BASE=1622c553d364b5a09fcb17fcecbbaa2adb98b05d

---
phase: 200-accessible-component-patterns-and-scan-coverage
plan: 04
subsystem: tests / a11y scan coverage
tags: [a11y, axe, wcag-1.4.11, logout-modal, unsaved-changes, docs, e2e]
status: complete
requires:
  - "199-01 and 199-03 in HEAD (pre-flight passed)"
  - "200-01, 200-02, 200-03 complete"
provides:
  - "cand-profile-unsaved-logout and cand-question-unsaved-logout scans (contestant-a11y-scan), both themes"
  - "nomination-details-unsaved-logout scan (perm-contestant-nominations), both themes"
  - "nominated-questions-empty scan (perm-unnominated-entities), both themes"
  - "profile field edge contrast test on an unshaded page (contestant-a11y-scan)"
  - "headerLogout.holdClockStill(), contestantProfilePage.getQuestionField(), contestantEntityPages.expectQuestionsStart()"
  - "regenerated component docs; five todos closed"
  - "the phase's closing full run: tests/e2e-runs/200-full, 773/773 green at 3954fabd3"
affects:
  - "Phase 206 manual sitting starts from these axe-passed surfaces"
tech-stack:
  added: []
  patterns:
    - "An unsaved-logout reach holds the clock still and routes the sign-out to a failure before the press, so a red reach never signs out a stored session"
key-files:
  created: []
  modified:
    - tests/tests/specs/a11y/contestant-a11y.spec.ts
    - tests/tests/fixtures/shared/headerLogout.fixture.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
    - tests/tests/specs/perm/perm-contestant-nominations/scans.spec.ts
    - tests/tests/specs/perm/perm-unnominated-entities.spec.ts
    - tests/tests/fixtures/contestant/contestantEntityPages.fixture.ts
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/** (7 pages)
    - .planning/todos/completed/ (5 todos moved from pending)
    - .planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/200-VALIDATION.md
decisions:
  - "The profile's dirtying question and the measured field are `[qu-info-text-link]` (free text, single-line Input row, not locked for the base candidate)"
  - "The question page's reach asserts `expectInfoEditable()` before `commitInfo`, so a question without an open answer fails loudly instead of scanning a clean page"
  - "The questions-start assertion is a new `contestantEntityPages.expectQuestionsStart()` (no existing step asserted the start button); no `page.goto` in the spec"
  - "One green `--project perm-contestant-nominations` run covers all three projects of this plan: its dependency closure contains contestant-a11y-scan and perm-unnominated-entities"
  - "The closing full run's baseline is the 750-test full suite (199-02's whole-suite run at 5796cb70a); Phase 199's +8 is cross-checked against its own closing run 199-full (758 at ffe330b0e)"
metrics:
  completed: 2026-11-29
  tasks: 3
  commits: 5
---

# Phase 200 Plan 04: Scan coverage, profile edge, docs and todos Summary

The logout modal in its unsaved-changes state is now scanned by axe in both themes over the three routes that register the navigation guard: a dirtied profile and a dirtied question page in `contestant-a11y-scan`, and the dirtied nomination-details editor in `perm-contestant-nominations`. The questions empty-state intro is scanned in `perm-unnominated-entities` through that spec's runtime answer wipe, with no dataset change. A profile field's edge measures 5.15 (light) and 5.59 (dark) against the unshaded profile page. The native `window.confirm` of `PreventNavigation` is recorded in the `contestant-a11y.spec.ts` docblock as a stated limit no axe scan can reach, beside the behaviour tests that cover it. Every new test was seen red first, the red controls never signed out a stored session, and one targeted run covering all three projects is green (579/579). The docs are regenerated and the five todos closed. The phase's one complete full-suite run, `tests/e2e-runs/200-full` at 3954fabd3, is green: 773 passed, 0 unexpected, 0 flaky, 0 skipped, not void, and its count reconciles per project with the baseline plus Phase 199's and this phase's deltas.

**Status: complete.** The plan first stopped at a checkpoint before the closing full run, because Phase 197 (PERF-05) was then open. Phase 197 was closed on evidence by operator decision on 2026-11-29, the orchestrator made the closing run, and this record was finalized from that run's artifacts (§ Closing full run).

## Pre-flight (before any edit)

```
$ d=.planning/workstreams/contestant-production/phases/199-correctness-fixes; for p in 199-01 199-03; do test -f "$d/$p-SUMMARY.md" || { echo "missing $p-SUMMARY.md"; exit 1; }; n=$(git log HEAD --format=%H -E --grep="^[a-z]+\($p\)" | wc -l); test "$n" -gt 0 || { echo "no $p commits in HEAD history"; exit 1; }; echo "$p commits in HEAD history: $n"; done; echo preflight=pass
199-01 commits in HEAD history: 10
199-03 commits in HEAD history: 3
preflight=pass
```

The current files were re-read at HEAD 1622c553d: 199-01's four `follow:` tests and title prefixes in `perm-unnominated-entities.spec.ts`, and 199-03's `openQuestionTranslations` in `contestantProfilePage.fixture.ts`, are kept as they are.

**Listing check:** `cd tests && npx playwright test --list --reporter=json` at PLAN_BASE lists 764 non-probe tests (plus `_probes` 2), as the orchestrator stated. It was measured after Task 1's edit as 769 non-probe (contestant-a11y-scan 41), so 769 - 5 = 764 at PLAN_BASE.

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | 44650090a | test(200-04): scan the unsaved-changes logout modal over the profile and a question, and measure a profile field edge |
| 2 | 49d9c8041 | test(200-04): scan the unsaved-changes logout modal over the nomination details and the questions empty state |
| 3 | 0872e9942 | docs(200-04): regenerate the component docs and close the phase's five todos |
| 3 | 3954fabd3 | docs(200-04): record the scan-coverage work and the closing run gated on Phase 197 |
| 3 | (this commit) | docs(200-04): record the green closing full run and complete the phase |

The last code commit is 49d9c8041.

## What was built

- **`headerLogout.holdClockStill()`:** `page.clock.setFixedTime(new Date())`, with TSDoc. It is listed in the docblock surface list and the `@returns` list (`grep -c holdClockStill` = 3).
- **`contestantProfilePage.getQuestionField(label)`:** returns the control `commitQuestion` fills, without asserting anything. It is listed in the docblock.
- **`contestantEntityPages.expectQuestionsStart()`:** asserts that `contestant-questions-start` is visible. It is listed in the docblock and the `@returns` list.
- **`contestant-a11y.spec.ts`:**
  - Entry `cand-profile-unsaved-logout`. Route `ContestantAppProfile`, anchor `testIds.shared.header.logout`, marker `testIds.contestant.profile.identity`. Reach: `profilePage.open()`, `commitQuestion(/\[qu-info-text-link\]/, 'https://example.com/an-unsaved-link')`, `holdClockStill()`, `failSignOut()`, `pressExpectingDialog()`, `expectModalSaysUnsavedAlone()`, `expectNoSignOutRequest()`.
  - Entry `cand-question-unsaved-logout`. Route `ContestantAppQuestions`, same anchor, `cand-question`'s marker. Reach: the `cand-question` walk to question 0, `expectInfoEditable()`, `commitInfo(…)`, then the same five logout steps.
  - Test `a profile field has an edge of at least 3:1 contrast in the light and the dark theme`, built like the terms-checkbox test with `measureControlBoundaryContrast`.
  - Docblock: nineteen surfaces (38 scans). It records two non-scan tests, a paragraph on why the unsaved scans keep the session, and "ALL NINETEEN dark twins". The questions-intro and `PreventNavigation` rows are removed from Known gaps. A stated-limit paragraph names the three behaviour tests that cover the native confirm (profile leave-through-menu in `perm-organization-editing.spec.ts`, the question page's prompt test in `contestant-entity-selection.spec.ts`, and the `leave:` tests of `save-and-leave.spec.ts`), and names the three unsaved-logout scans. The `e2e/base` "every candidate carries answers" sentence is gone.
  - `grep -c "failSignOut()"` = 2, each before `pressExpectingDialog()`. `grep -c logOutInModal` = 0.
- **`perm-contestant-nominations/scans.spec.ts`:**
  - Entry `nomination-details-unsaved-logout` in `EDIT_CANDIDATE_SCANS`. Route `ContestantAppNominations`, anchor `testIds.shared.header.logout`, marker `testIds.contestant.nominationEditor.card`. Reach: `startFrom(…,'seeded')`, `setAnswers(…, EVERYTHING_ANSWERED)`, `continueToDetails`, `expectCards([EDIT_CANDIDATE_LIST_CARD])`, `typeSymbol({ election: LIST_ELECTION_NAME.en }, CHANGED_SYMBOL)`, then the five logout steps. These state steps were enough as planned: the modal said the unsaved sentence alone.
  - Header: fourteen states → fifteen. `failSignOut()` count went from 0 to 1. `logOutInModal` count stayed 0.
- **`perm-unnominated-entities.spec.ts`:**
  - Entry `nominated-questions-empty` in `UNLOCKED_SCANS`. Route `ContestantAppQuestions`, anchor `contestant-questions-intro`, marker `contestant-questions-start`. Reach: `nominated-home`'s three state steps, `contestantEntityPages.open(…, 'questions')`, `expectOnQuestions(…)` (the intro), `expectQuestionsStart()`.
  - Header: seven → eight states, naming the questions list. `page.goto` count stays 0.

## E2E evidence

Every command below runs under `flock -o "$HOME/.openvaa-e2e-v2.lock"` (see Deviations). The scratch-edit scripts it calls are `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-a11y-edit.sh`, `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-perm-edit.py` and `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-nominations-edit.sh`.

### Red 1: `200-04-red-a11y` (Task 1 change uncommitted)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && S=/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/200-04-a11y; mkdir -p "$S"; cp tests/tests/specs/a11y/contestant-a11y.spec.ts "$S/"; trap "cp \"$S/contestant-a11y.spec.ts\" tests/tests/specs/a11y/contestant-a11y.spec.ts" EXIT; bash /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-a11y-edit.sh && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-04-red-a11y --no-db-reset --no-watch --project contestant-a11y-scan'
```

- **Scratch edit:** deletes exactly the `commitQuestion(...)` line and the `commitInfo(...)` line, and keeps every other line of both reaches, `holdClockStill()` and `failSignOut()` included. It also adds `page.addStyleTag({ content: '.vaa-control-edge { border-color: transparent }' })` to the edge test's `open`. The script's two grep counts printed `0` and `1`.
- **Result:** wrapper exit 1, **5 failed, 46 passed**. After the shell exited, `diff` against the saved copy was empty.
- **`results.json` check** (the plan's node command) printed only:
  ```
  axe accessibility scan — cand-profile-unsaved-logout
  axe accessibility scan — cand-question-unsaved-logout
  a profile field has an edge of at least 3:1 contrast in the light and the dark theme
  axe accessibility scan — cand-profile-unsaved-logout (dark)
  axe accessibility scan — cand-question-unsaved-logout (dark)
  ```
- **Error lines:**
  - The four logout entries: `Error: expect(locator).toBeVisible() failed` / `Locator: getByRole('dialog')` / `Error: element(s) not found`. That is the dialog assertion of `pressExpectingDialog()`.
  - The edge test: `Error: the edge contrast of a profile field in the light theme` / `Expected: >= 3` / `Received: 1.1156629975273284` (annotations light=1.12, dark=1.12).
  - No failing error names the login page.
- **Session survival:** every test after the reds passed, including the later scans under the project's session. So the press, with no guard registered, was answered by the failure route and never signed out the stored session.

### Red 2: `200-04-red-perm` (Task 2 change uncommitted)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && S=/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/200-04-perm; mkdir -p "$S"; cp tests/tests/specs/perm/perm-unnominated-entities.spec.ts "$S/"; trap "cp \"$S/perm-unnominated-entities.spec.ts\" tests/tests/specs/perm/perm-unnominated-entities.spec.ts" EXIT; python3 /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-perm-edit.py && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-04-red-perm --no-db-reset --no-watch --project perm-unnominated-entities'
```

- **Scratch edit:** changes only the new entry's answer step to `setAnswers(UNNOMINATED_CANDIDATE_EDITOR.grant, { requiredInfo: true, opinions: 'all' })`. `'all'` is a value `AnswersState.opinions` accepts.
- **Result:** wrapper exit 1, **2 failed, 469 passed** (24.4 min). `diff` afterwards was empty.
- **Failing tests:** `axe accessibility scan — nominated-questions-empty` and `… (dark)`, each with `Error: expect(locator).toBeVisible() failed` / `Locator: getByTestId('contestant-questions-start')` / `Error: element(s) not found`.

### Red 3: `200-04-red-nominations` (Task 2 change uncommitted)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && S=/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/200-04-nominations; mkdir -p "$S"; cp tests/tests/specs/perm/perm-contestant-nominations/scans.spec.ts "$S/"; trap "cp \"$S/scans.spec.ts\" tests/tests/specs/perm/perm-contestant-nominations/scans.spec.ts" EXIT; bash /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/200-04/red-nominations-edit.sh && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-04-red-nominations --no-db-reset --no-watch --project perm-contestant-nominations'
```

- **Scratch edit:** deletes only the `typeSymbol(...)` line of the new reach. The grep printed `0`.
- **Result:** wrapper exit 1, **2 failed, 577 passed** (30.4 min). `diff` afterwards was empty.
- **`results.json` check** printed only `axe accessibility scan — nomination-details-unsaved-logout` and `… (dark)`. Both failed with `Error: expect(locator).toBeVisible() failed` / `Locator: getByRole('dialog')`, the dialog assertion of `pressExpectingDialog()`. No failing error names the login page.
- **Session survival:** every later scan under `EDIT_CANDIDATE_EDITOR.storageStatePath` passed, so the editor's session survived.
- In the same run, `nominated-questions-empty` (real change) and Task 1's committed contestant-a11y-scan entries passed.

### Green: `200-04-perm-contestant-nominations` (HEAD 0872e9942, clean tree)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-04-perm-contestant-nominations --no-db-reset --no-watch --project perm-contestant-nominations'
```

- **Result:** wrapper exit 0, **579 passed**, 0 failed, 0 flaky, 0 skipped (30.0 min). It was not void (no `VOID-host-suspend.txt`). The tree check printed nothing and HEAD was `0872e9942`. No sibling plan of this phase had an open red window.
- **Coverage:** this run's dependency closure (`npx playwright test --list --project perm-contestant-nominations`) contains contestant-a11y-scan and perm-unnominated-entities. So it is this plan's one targeted green run for all three projects (see Deviations).
- **Per project:** contestant-a11y-scan 41/41, perm-unnominated-entities 76/76 (199-01's four `follow:` tests included), perm-contestant-nominations 106/106.
- **Title pins, all passed:**
  - `axe accessibility scan — cand-profile-unsaved-logout` and its `(dark)` twin
  - `axe accessibility scan — cand-question-unsaved-logout` and its `(dark)` twin
  - `a profile field has an edge of at least 3:1 contrast in the light and the dark theme` (light=5.15, dark=5.59)
  - `axe accessibility scan — nominated-questions-empty` and its `(dark)` twin
  - `axe accessibility scan — nomination-details-unsaved-logout` and its `(dark)` twin
- Every test after them passed, so the stored sessions survived.

### Test-count deltas of this plan (against PLAN_BASE's listing, 764 non-probe)

| Project | PLAN_BASE | 200-04 delta | Now (listing and green run) |
|---|---|---|---|
| contestant-a11y-scan | 36 | +5 (4 scans, 1 contrast) | 41 |
| perm-unnominated-entities | 74 | +2 | 76 |
| perm-contestant-nominations | 104 | +2 | 106 |
| every other project | — | 0 | — |
| total non-probe | 764 | +9 | 773 |

## Task 3 status

- **Docs:**
  - `yarn workspace @openvaa/docs generate:docs` exited 0, and `yarn workspace @openvaa/docs validate:links` exited 0 with `Total findings: 0`.
  - The diff lies only under the generated components folder: the Tabs and Expander pages, plus five pages whose docstrings changed in earlier commits without a regeneration (EmailEntry, ModalContainer, TermsOfUse, EmailSentScreen, ForgotPasswordScreen). All of it was committed in 0872e9942.
  - **`.claude/skills/components/SKILL.md`: unchanged.** Re-checked against its checklist: it makes no statement about the Expander's checkbox or the Tabs markup (its two "checkbox" mentions are the TermsOfUseForm label and the constituency fieldset), and the generated listing's total did not change.
- **Todos:** the five todos are moved with `git mv` to `.planning/todos/completed/`. Each carries `completed: 2026-11-29` and `resolved: 2026-11-29` in its frontmatter and a `## Resolution` section. The pending-name grep count is 0.
  - The prevent-navigation todo cites A11Y-10 as amended on 2026-11-28.
  - The empty-answer todo records the runtime wipe and that `nominated-home-logout-dialog` was already scanned.
  - The expander todo records that no remainder is open.
- **Validation map:** every row of `200-VALIDATION.md` is ✅, row 200-04-03 included, from the plans' run evidence and the closing run. `status: complete`, `wave_0_complete: true`, `nyquist_compliant: true` (grep count 1; the sign-off line that repeated the literal now reads "`nyquist_compliant` set to true in frontmatter"), every sign-off ticked, and the Approval line records the closing run.
- **Full-run gate: MET.** At the checkpoint (HEAD 3954fabd3) the gate was not met: no `197-VERIFICATION.md`, ROADMAP row `Not started`. Phase 197 (PERF-05) was then closed on evidence by operator decision on 2026-11-29. The evidence is on branch `gsd/v2.18-phase-197` at 073a52cf2: `197-07-SUMMARY.md` (complete), `197-VALIDATION.md` (`status: complete`, no pending row), `197-DIAGNOSIS.md` § Operator decision (commit 8d843c8e7), and the completed slow-first-load todo with its `## Resolution`. That branch is not merged into this one, and this branch's ROADMAP and REQUIREMENTS copies still show 197 open; the orchestrator owns those files.

### Reconciliation as prepared at the checkpoint

The baseline is the last complete green full run, 750 non-probe tests (named in `phases/199-correctness-fixes/evidence/199-07-full-run.md`: "the last full-listing count of 758 (750 + 199-03 +4 + 199-01 +4)"). § Closing full run below names the run and checks every row.

| Project | Baseline delta source | Phase 200 delta | Merged phases since the baseline (source) | Expected at close |
|---|---|---|---|---|
| a11y-smoke | — | +2 (200-01-SUMMARY) | 0 | baseline +2 |
| contestant-a11y-scan | — | +6 (200-02 +1, 200-04 +5) | 0 | baseline +6 (= 41) |
| contestant-entry-scan | — | +3 (200-03-SUMMARY) | 0 | baseline +3 |
| perm-unnominated-entities | — | +2 (200-04) | +4 (199-01-SUMMARY) | baseline +6 (= 76) |
| perm-contestant-nominations | — | +2 (200-04) | 0 | baseline +2 (= 106) |
| contestant-entry-phone | — | 0 | +4 (199-03-SUMMARY) | baseline +4 |
| every other project | — | 0 | 0 (199-02, 199-04, 199-05, 199-06 SUMMARYs) | baseline |
| **total non-probe** | 750 | +15 | +8 | **773** (matches today's listing) |

Phase 197 merges and any phase merged after this record add their own named deltas.

## Closing full run (Task 3)

Made by the orchestrator under the lock, from a clean tree, after the Phase 197 gate was met. No stack, `yarn db:*` or E2E command was run while finalizing this record; the figures below are read from the run directory.

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-full --no-db-reset --no-watch'
```

- **Run dir:** `tests/e2e-runs/200-full` (git-ignored). `head` = `3954fabd398e6187cfbb371a536d3217db26faaa`, `worktree-status.txt` empty (clean tree), `started` 2026-11-29T14:15:01Z (wrapper), Playwright `startTime` 2026-11-29T14:15:29Z, `ended` 15:03:38Z.
- **Result:** `results.json` stats `{"expected":773,"skipped":0,"unexpected":0,"flaky":0}`, duration 47.4 min. `stdout.log` ends `773 passed (47.4m)`. `exit` and `wrapper-exit` are both `0`. No `VOID-host-suspend.txt`. A walk of every test in `results.json` finds none whose status is not `expected`, so no test failed, was flaky or did not run.
- **Restore:** `restore.txt` shows `yarn db:stop` and `yarn db:start` exit 0, the edge runtime running and all three functions answering `OPTIONS` 200.
- **Tree-state rule:** the run's own clean-tree check passed, and no plan of this or a sibling phase had an open red window (200-01..03 and Phase 199 are complete; 200-04's reds were restored and its fix commits precede the run).
- **Lock:** `flock -o "$HOME/.openvaa-e2e-v2.lock"` in place of the plan's `flock "$HOME/.openvaa-e2e.lock"`, per the orchestrator ruling recorded in Deviations 1.

### Reconciliation

The baseline is the 750-test full suite last run green as a whole by `tests/e2e-runs/199-02-perm-closed-project` (worktree p199, HEAD 5796cb70a, 750/750, 0 flaky; its `--project perm-closed-project` closure is the whole suite, per 199-02-SUMMARY). Phase 199 is merged into this branch; its closing full run `tests/e2e-runs/199-full` (worktree p199, HEAD ffe330b0e, an ancestor of this HEAD) is 758/758 and confirms its +8. The per-project figures come from the three `results.json` files; all 129 projects were compared, and only the six below differ.

| Project | Baseline (199-02 run) | Phase 200 delta (source) | Merged phases since baseline (source) | Expected | Actual (200-full) |
|---|---|---|---|---|---|
| a11y-smoke | 18 | +2 (200-01-SUMMARY) | 0 | 20 | 20 |
| contestant-a11y-scan | 35 | +6 (200-02-SUMMARY +1, 200-04 +5) | 0 | 41 | 41 |
| contestant-entry-scan | 42 | +3 (200-03-SUMMARY) | 0 | 45 | 45 |
| contestant-entry-phone | 24 | 0 | +4 (199-03-SUMMARY; 199-full shows 28) | 28 | 28 |
| perm-unnominated-entities | 70 | +2 (200-04) | +4 (199-01-SUMMARY; 199-full shows 74) | 76 | 76 |
| perm-contestant-nominations | 104 | +2 (200-04) | 0 | 106 | 106 |
| every other project (123) | 457 | 0 | 0 (199-02, 199-04..06 SUMMARYs; 197 and 198 are not merged into this branch) | 457 | 457 |
| **total** | **750** | **+15** | **+8** | **773** | **773** |

No mismatch.

### Title pins (all passed in 200-full)

- 200-04: `axe accessibility scan — cand-profile-unsaved-logout`, `… — cand-question-unsaved-logout`, `… — nominated-questions-empty`, `… — nomination-details-unsaved-logout`, each once with its `(dark)` twin, and `a profile field has an edge of at least 3:1 contrast in the light and the dark theme`.
- 200-01 to 200-03: the a11y-smoke tab keyboard tests, the contestant-a11y-scan expander keyboard test and the three contestant-entry-scan contrast tests are inside the per-project counts above, which match exactly.

### Planning-id gate (final)

Re-run at HEAD 3954fabd3 after the closing run (no code commit since 0872e9942): `git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E '…'` printed nothing (grep exit 1). `git status --short apps/docs` lists nothing. The pending-todo grep count is 0 and each of the five completed todos has one `## Resolution` heading.

## Planning-id gate

`git diff "$PLAN_BASE"..HEAD -- apps tests | grep -E '^\+' | grep -v '^+++' | grep -E 'Phase [0-9]|D-[0-9A-Z]|CR-[0-9]|A11Y-[0-9]|DISC-[0-9]|\.planning/|(^|[^0-9A-Fa-f-])[0-9]{3}(\.[0-9]+)?-[0-9]{2}([^0-9]|$)'` printed nothing (grep exit 1), measured at HEAD 0872e9942.

## Static checks

- `yarn typecheck:tests`: exit 0, after each task.
- `yarn assert:a11y-scan-wiring`: 0 violations.
- `yarn assert:comment-hygiene`: 0 violations.
- eslint on the six touched test files: 0 errors. The one warning is pre-existing (`headerLogout.fixture.ts` `no-force-option`).
- prettier `--check`: clean.

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution.** Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock" …` was run as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`. The old lock fd is held permanently by dockerd, and `-o` keeps the fd out of any daemon a command starts. Each run was also one locked shell that first re-points the stack at this checkout (`yarn db:stop` then `openvaa-stack-up`), as the orchestrator's shared_stack_rules prescribe. The commands are quoted above exactly as run.
2. **[Rule 6 of shared_stack_rules] One green run for three projects.** The plan's three per-project green runs were replaced by one `--project perm-contestant-nominations` run, whose dependency closure contains contestant-a11y-scan and perm-unnominated-entities (shown by `npx playwright test --list --project perm-contestant-nominations`). The red runs stayed separate, because a red dependency project would skip its dependents.
3. **[Rule 3] Question opener step.** No fixture step asserted the questions list's start button, so `contestantEntityPages.expectQuestionsStart()` was added, as the plan allows. The opener itself is the existing `contestantEntityPages.open(entity, 'questions')`.
4. **Commit attribution slip.** The five todo renames (`git mv`, staged while Red 2 ran) went into Task 2's commit 49d9c8041 as pure renames. Their frontmatter and Resolution edits are in 0872e9942. The content is correct. History was not rewritten, because rebase is out of bounds in this worktree.
5. **Docs scope.** Besides Tabs and Expander, the regeneration updated five pages whose components' docstrings had changed earlier without a regeneration. They were committed together, all under the generated folder.
6. **[shared_artifacts] STATE/ROADMAP/REQUIREMENTS are not edited.** See the Orchestrator record.

## Carried to Phase 206's manual sitting

- The visual acceptability of the secondary-derived control edge (`--control-edge-color`) in both themes, on shaded and unshaded pages.
- The stale opt-in `visual-regression` baselines: `voter-results-*`, `contestant-preview-*`, and every baseline that contains a form control.
- The native `window.confirm` of `PreventNavigation`, a stated limit for axe; its keyboard and screen-reader behaviour is part of the manual walk.

## Known Stubs

None.

## Threat Flags

None. The new surface is test-only. T-200-10 to T-200-12 are mitigated as planned: clock held, sign-out failed before every press, `logOutInModal` not used, draft-only edits, and `restoreAfterScan` after each nominations scan. T-200-13 is mitigated: the closing run was made under the lock, void is decided by the wrapper's marker alone (absent), no test did not run, and the count is reconciled against the named baseline plus every merged phase's named deltas.

## Self-Check: PASSED

- The commits 44650090a, 49d9c8041 and 0872e9942 are present in `git log`.
- The run dirs `tests/e2e-runs/200-04-red-a11y`, `200-04-red-perm`, `200-04-red-nominations` and `200-04-perm-contestant-nominations` exist, each with a `results.json`.
- The five todos are in `.planning/todos/completed/` and none is in `pending/`.
- The closing run dir `tests/e2e-runs/200-full` exists with `results.json` (773 expected, 0 unexpected, 0 flaky, 0 skipped) and `wrapper-exit` 0, and no VOID marker.
- `200-VALIDATION.md` has `status: complete`, no pending row, and one `nyquist_compliant: true`.

## Orchestrator record

The orchestrator owns STATE.md, ROADMAP.md and REQUIREMENTS.md, which this plan does not edit. Phase 200 is complete; please record:

- **REQUIREMENTS.md, tick all four of the phase's requirements**, each proved by its plan's red-first tests and targeted runs and by the green closing run `tests/e2e-runs/200-full` (773/773 at 3954fabd3):
  - **A11Y-09** (plans 200-03 and 200-04): form-control edges meet 3:1 in both themes, on the shaded entry screens (the three contestant-entry-scan contrast tests, 200-03) and on the unshaded profile page (`a profile field has an edge of at least 3:1 contrast in the light and the dark theme`, light 5.15, dark 5.59, 200-04).
  - **A11Y-10, as amended on 2026-11-28** (plan 200-04): the logout modal's unsaved-changes state is scanned by axe in both themes over the dirty profile (`cand-profile-unsaved-logout`), the dirty question (`cand-question-unsaved-logout`) and the dirty nomination-details editor (`nomination-details-unsaved-logout`). The empty-answer candidate states are covered by the questions empty-state intro scan (`nominated-questions-empty`) and the existing `nominated-home-logout-dialog` scan. The native `window.confirm` of PreventNavigation is recorded as a stated limit in the `contestant-a11y.spec.ts` docblock, covered by the behaviour tests.
  - **A11Y-11** (plan 200-01): Tabs follow the APG tabs pattern (roles, roving tabindex, Arrow/Home/End, automatic activation), shown by the jsdom tests and the two a11y-smoke keyboard tests.
  - **A11Y-12** (plan 200-02): the Expander is a native disclosure button, shown by the jsdom test and the contestant-a11y-scan Enter/Space keyboard test.
- **ROADMAP.md:** Phase 200 has 4/4 plans complete. Success criteria 1-4 hold, criterion 2 as amended on 2026-11-28. The closing full run is 773/773.
- **STATE.md decisions:**
  - "Unsaved-logout scans hold the page clock still and route the sign-out to a failure before every press, so a red reach never signs out a stored session".
  - "A11Y-10 as amended: the native `window.confirm` of PreventNavigation is a stated limit; the logout modal's unsaved state is scanned over profile, question and nomination details".
- **STATE.md, last full run:** `tests/e2e-runs/200-full`, 773 non-probe tests green at 3954fabd3 on `gsd/v2.18-phase-200`. The next phase-close reconciliation starts from 773 on this branch. Phases 197 and 198 are not merged into this branch, so their deltas are not in it.
- **STATE.md, session:** 200-04 complete; Phase 200 ready for verification.
- **Carried to Phase 206:** see § Carried to Phase 206's manual sitting.
- **Not done here:** this branch's copies of ROADMAP.md and REQUIREMENTS.md still show Phase 197 `Not started` and PERF-05 unticked; the 197 close lives on `gsd/v2.18-phase-197` (073a52cf2).
