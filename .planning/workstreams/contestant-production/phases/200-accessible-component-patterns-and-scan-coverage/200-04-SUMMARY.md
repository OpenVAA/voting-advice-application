PLAN_BASE=1622c553d364b5a09fcb17fcecbbaa2adb98b05d

---
phase: 200-accessible-component-patterns-and-scan-coverage
plan: 04
subsystem: tests / a11y scan coverage
tags: [a11y, axe, wcag-1.4.11, logout-modal, unsaved-changes, docs, e2e]
status: checkpoint — Tasks 1-2 and the Task 3 work before the closing full run are complete; the phase's closing full run waits for Phase 197 (PERF-05)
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
metrics:
  completed: null
  tasks: "2 of 3 complete; Task 3 complete up to the gated full run"
  commits: 3
---

# Phase 200 Plan 04: Scan coverage, profile edge, docs and todos Summary (checkpoint before the closing full run)

The logout modal in its unsaved-changes state is now scanned by axe in both themes over the three routes that register the navigation guard: a dirtied profile and a dirtied question page in `contestant-a11y-scan`, and the dirtied nomination-details editor in `perm-contestant-nominations`. The questions empty-state intro is scanned in `perm-unnominated-entities` through that spec's runtime answer wipe, with no dataset change. A profile field's edge measures 5.15 (light) and 5.59 (dark) against the unshaded profile page. The native `window.confirm` of `PreventNavigation` is recorded in the `contestant-a11y.spec.ts` docblock as a stated limit no axe scan can reach, beside the behaviour tests that cover it. Every new test was seen red first, the red controls never signed out a stored session, and one targeted run covering all three projects is green (579/579). The docs are regenerated and the five todos closed.

**Not complete:** the phase's one complete full-suite run is gated on Phase 197 (PERF-05), which is not green (no `197-VERIFICATION.md`; ROADMAP row `| 197. Slow First Route Load Fixed | A | 0/0 | Not started | - |`). Per the orchestrator's shared_stack_rules rule 5 this plan stops before that run.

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
- **Validation map:** `200-VALIDATION.md` rows 200-01-01 to 200-04-02 are ✅ from the plans' run evidence. `wave_0_complete: true`, the Wave 0 list and the red-first and latency sign-offs are ticked, and `nyquist_compliant: true` is kept. Row 200-04-03 stays pending ("docs and links green; the full run waits for Phase 197"), and `status: executing`, not `complete`.
- **Full-run gate: NOT MET.** `phases/197-slow-first-route-load-fixed/197-VERIFICATION.md` is absent (the directory holds only the 197 plans, PATTERNS, RESEARCH and VALIDATION), and the ROADMAP Progress row reads `Not started`. No full run was made.

### Reconciliation prepared for the closing full run

The baseline is the last complete green full run, 750 non-probe tests (named in `phases/199-correctness-fixes/evidence/199-07-full-run.md`: "the last full-listing count of 758 (750 + 199-03 +4 + 199-01 +4)"). The executor of the closing run names its run dir and HEAD.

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

None. The new surface is test-only. T-200-10 to T-200-12 are mitigated as planned: clock held, sign-out failed before every press, `logOutInModal` not used, draft-only edits, and `restoreAfterScan` after each nominations scan. T-200-13 (the full run) is outstanding with the full run itself.

## Self-Check: PASSED

- The commits 44650090a, 49d9c8041 and 0872e9942 are present in `git log`.
- The run dirs `tests/e2e-runs/200-04-red-a11y`, `200-04-red-perm`, `200-04-red-nominations` and `200-04-perm-contestant-nominations` exist, each with a `results.json`.
- The five todos are in `.planning/todos/completed/` and none is in `pending/`.
- Plan completion is not claimed: the closing full run is outstanding.

## Orchestrator record

Record now:

- Decisions:
  - "Unsaved-logout scans hold the page clock still and route the sign-out to a failure before every press, so a red reach never signs out a stored session".
  - "A11Y-10 as amended: the native `window.confirm` of PreventNavigation is a stated limit; the logout modal's unsaved state is scanned over profile, question and nomination details".
- Session: 200-04 is at a checkpoint. Tasks 1-2 and Task 3's docs, todos and validation work are complete. The phase's closing full run waits for Phase 197 (PERF-05).
- Requirements A11Y-10 and A11Y-09: implemented and green in targeted runs. Tick them in REQUIREMENTS.md only when the phase's closing full run is green, per the plan.
- ROADMAP Phase 200 progress: plans 01-03 complete, 04 at checkpoint (not complete).

Record once Phase 197 is green:

- Run (under the lock, clean tree): `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p200 && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/200-full --no-db-reset --no-watch'`.
- Reconcile it against the table above.
- Set `200-VALIDATION.md` row 200-04-03 and `status: complete`.
- Mark 200-04 complete and tick A11Y-09/A11Y-10 (and A11Y-11/A11Y-12 if they wait for the same close).
