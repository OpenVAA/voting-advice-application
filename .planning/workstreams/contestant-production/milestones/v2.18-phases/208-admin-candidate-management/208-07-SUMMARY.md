---
phase: 208-admin-candidate-management
plan: 07
subsystem: frontend, e2e
tags: [contestant, autosave, version-guard, changed-elsewhere, svelte5, playwright, i18n]
requires:
  - 208-05 (the row-version guard; `{ type: 'changed' }` from saveAnswers and save(), draft kept, entity reloaded)
  - 208-06 (its covering run 874 is the run this plan's counts follow)
provides:
  - AutosaveState 'changed' and AnswerAutosave.saveAgain(questionId)
  - AutosaveStatus 'changed' line (polite status) and a save-again button outside the live region (onSaveAgain)
  - profile, questions/all and questions/[questionId] pages: a `changed` save stays on the page, keeps every staged value and shows `changedElsewhere` in the role="alert" region (data-testid contestant-save-changed)
  - catalogue keys contestantApp.common.autosave.changed, .autosave.saveAgain, .changedElsewhere in all seven locales
  - testIds contestant.save.changed, contestant.autosaveSaveAgain
  - perm-candidate-editing bumpEntityVersion() state step and version-guard.spec.ts (4 tests)
affects: [208-08, 208-09, 208-10, 208-11, 206 (native review of fi/sv)]
tech-stack:
  added: []
  patterns:
    - "A refused stale write is a third autosave outcome: it is not retried on its own (not even for stages made while it ran); saveAgain, the next stage or the page's Save stores the kept draft"
    - "A live status region holds only the sentence; the action that answers it sits outside, so only the sentence is announced"
key-files:
  created:
    - tests/tests/specs/perm/perm-candidate-editing/version-guard.spec.ts
  modified:
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte.test.ts
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/contestantApp.common.json
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte (+ page.svelte.test.ts)
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/+page.svelte (+ page.svelte.test.ts)
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte (+ page.svelte.test.ts)
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/perm-candidate-editing.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
    - tests/tests/specs/perm/perm-organization-editing.spec.ts
decisions:
  - "The `changed` message is role=\"alert\"-announced on the three save pages (the pages' existing alert region, data-outcome=\"changed\") and aria-live polite in the autosave status line (role=\"status\", as the line already announces); the save-again button is outside the status region"
  - "An autosave write refused as `changed` is not repeated automatically, even when the field was staged again while it ran; the contestant's explicit saveAgain / next stage / page Save stores it (T-208-31: no silent overwrite of an admin fix with a fresh version)"
  - "perm-organization-editing's first save after the admin confirmation now expects `changed` (it expected `failed`, 208-06's interim mapping); the second save through the re-read still expects `name-refused`"
  - "New contestant-facing text (autosave.changed, autosave.saveAgain, changedElsewhere): en authoritative; fi and sv are best drafts and join Phase 206's native review; da, et, fr, lb are machine-quality translations, as those catalogues carry for other keys"
metrics:
  duration: "~3 h wall (22:17Z–01:20Z, including a container restart); covering run 42.8 min"
  completed: 2026-12-03
  tasks: 3
  files: 30
---

# Phase 208 Plan 07: Contestant "changed elsewhere" UX and version-guard proof Summary

A contestant whose entity row was written elsewhere (for example by an administrator confirming it) now sees a distinct "changed elsewhere" state instead of a generic failure, on every save surface. Their draft is kept and one action re-saves it. The autosave status line offers a Save again button, and the profile and both question pages put an alert above Save. A new `perm-candidate-editing` spec proves this in the browser. The covering `perm-closed-project` run is green at 878/878.

## Tasks

**Task 1: Autosave `changed` state, status UI, strings** (`61387e3f7` RED, `e5c961c12` GREEN)
- `AutosaveState` gains `'changed'`. `attempt` returns `'saved' | 'failed' | 'changed'`, and the write loop stops on `changed`. `saveAgain(questionId)` stores the kept draft once.
- `AutosaveStatus` gains a `changed` sentence in its `role="status"` line and an `onSaveAgain` prop. While the status is `changed`, a secondary Button (`contestant-autosave-save-again`) is rendered outside the live region. The `failed` state is unchanged.
- The three keys are in all seven catalogues, and `translationKey.ts` was regenerated.
- RED re-verified here: with the three source files at `61387e3f7`, 5 tests fail (3 autosave, 2 status) and 14 pass. At HEAD they all pass.

**Task 2: The three save pages** (`d8a4f1b71`)
- On a `changed` result, the profile, all-questions and question pages stay put, keep every staged value and show `t('contestantApp.common.changedElsewhere')` in their alert region (`data-testid="contestant-save-changed"`). The next successful save clears it, and Save stays enabled. The profile's outcome attribute is `changed`, and no load is run again: the store has already reloaded the entity.
- Autosaved fields pass `saveAgain` to their status line.
- Each page's component test gained a `changed` case. `testIds.ts` gained `contestant.save.changed` and `contestant.autosaveSaveAgain`.

**Task 3: Version-guard spec, red, covering green** (`058189edd`)
- Fixture: the `bumpEntityVersion()` state step (service role writes `first_name` unchanged, so `updated_at` moves) is listed in the header surface. The profile-page fixture gained the `changed` save outcome and autosave status, and `saveAutosaveAgain`.
- `version-guard.spec.ts`: `dataset:` plus three `version:` tests (titles below).
- `perm-organization-editing.spec.ts`: two assertions changed from `failed` to `changed` (see Deviations).

## Acceptance check (re-verified in this session)

- `grep -c "'changed'" answerAutosave.svelte.ts` = 6. `contestant-save-changed` appears once on each of the three pages.
- Frontend `yarn vitest run`: **10197 passed**, 33 skipped. `yarn workspace @openvaa/frontend check`: **0 errors, 0 warnings** (2539 files).
- `npx eslint` on the spec, both fixtures and the organization spec: exit 0. `yarn assert:i18n-catalog-namespaces`: 0 violations.
- Comment-hygiene grep over `git diff 9b5faaded -- apps tests`: no output.

## E2E

### Red runs (an honest account)

- **`tests/e2e-runs/208-07-red`** (`208-07-red.sh`, HEAD `058189edd`, 22:28–22:50Z, wrapper exit 1). The script reverted the three pages, `answerAutosave.svelte.ts` and the AutosaveStatus files, and kept 05's guard. It ran `--project perm-candidate-editing --grep 'dataset:|version:'`. **Not a valid red for this plan.** The serial perm chain runs its dependency projects whole, past `--grep`, and `perm-organization-editing` comes before `perm-candidate-editing`. Commit `058189edd` had already changed that organization spec to expect `changed`, and the reverted pages answer `failed`. So it failed 3 tests there (`profile: a name edited before a confirmation is refused by name` and both themes of the `org-profile-name-refused` scan: expected `changed`, received `failed`). 248 tests did not run, including all of the version-guard spec, and 406 passed. These failures are the same missing behaviour, but in a neighbouring project, so the run never reached the new tests.
- **`tests/e2e-runs/208-07-red-2-killed`** (second form: the organization spec's one-commit change reverted too, so the chain reaches `perm-candidate-editing`). It started at 22:51:0xZ and was killed at 23:21:06Z (exit 143, SIGTERM, restore only started). That is exactly 30 minutes, the agent tool's default limit for a background command. The run was not stopped by any result: there was no failure by test 568/657, and it had not yet reached `perm-candidate-editing`. The directory was renamed `-killed` and is kept, but it is not evidence. Its script, `208-07-red-2.sh`, was then repointed at the next run dir, so it is byte-identical to `208-07-red-3.sh`.
- **`tests/e2e-runs/208-07-red-3`** (`208-07-red-3.sh`, the same second form, 23:21–23:56Z, wrapper exit 1, no void marker). **2 failed, 655 passed, 0 did not run.** It is the valid red, and it fails for the right reason:
  - `version: an autosave over a newer entity row shows the changed state, …`: `contestant-autosave-status` `data-status` expected `changed`, received `failed`.
  - `version: a profile save over a newer row says so, …`: `profile-save-message` `data-outcome` expected `changed`, received `failed`.
  - `dataset:` and `version: the contestant's own consecutive autosaves are all stored` passed, as did every other project in the chain.
  - The trap restored the files afterwards. `git status` is clean.

### Interrupted covering run

- **`tests/e2e-runs/208-07-perm-closed-project`** (HEAD `058189edd`, started 23:56Z, clean tree). The container restarted at about 00:29Z, which killed the run at test 629/878 (exit 143, restore only started). It had no failure up to that point. **Incomplete, so it is not evidence.** The directory is kept.

### Covering run, green

- Before the run, the stack was brought up under the lock with `PUBLIC_PROJECT_ID` exported (`functions/.env` was present). `208-db-check.sh` exited 0, with migrations 00001..00015 applied.
- 208-05 commit check: `git log --oneline fe12c23db..HEAD -- <208-05's 25 key-files>` printed **nothing**, so no plan touched 05's files after its last code commit. The organization spec that drives 05's path was changed only by 208-06's `fb35e9fb6` and this plan's `058189edd`.
- **`tests/e2e-runs/208-07-perm-closed-project-2`**: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'export PUBLIC_PROJECT_ID=…01; bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-07-perm-closed-project-2 --no-db-reset --no-watch --project perm-closed-project'`.
  - HEAD `058189edd`, clean tree (`worktree-status.txt` empty), 00:36:44Z–01:20:13Z (playwright 42.8 min).
  - Wrapper exit 0, **878 passed**, 0 failed, 0 flaky, 0 skipped, 0 did not run, no void marker, restore ok.
- **Reconciliation against `merge-kit3-full` (872)**, computed from both `results.json` files (136 projects each): `admin-contestants` 0 → 2 (208-02) and `perm-candidate-editing` 28 → 32 (this plan). Every other project is +0. 872 + 2 + 4 = **878**. Against 208-06's covering run (874), the only change is `perm-candidate-editing` +4.
- Title pins (new, in `perm-candidate-editing: writes over a row changed elsewhere`):
  - `dataset: the editor signs in to the candidate's home`
  - `version: an autosave over a newer entity row shows the changed state, keeps the text and saves on the second press`
  - `version: a profile save over a newer row says so, keeps the draft, and the next save stores it`
  - `version: the contestant's own consecutive autosaves are all stored`
- `perm-organization-editing`'s two edited tests keep their titles.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `perm-organization-editing` asserted the interim `failed` mapping of `changed`**
- **Found during:** Task 3
- **Issue:** 208-06 rewrote the name-refused test and its scan to expect `failed` on the first save after the admin confirmation, because that was how `changed` was shown until this plan. With Task 2 in place, that save shows `changed`.
- **Fix:** both assertions now expect `changed`. Nothing else in either test changed, and no assertion was loosened.
- **Files modified:** `tests/tests/specs/perm/perm-organization-editing.spec.ts` (not in the plan's file list)
- **Commit:** `058189edd`

**2. [Rule 3 - Blocking] The plan's single-form red run could not reach the new tests**
- **Found during:** Task 3, red step
- **Issue:** `--grep` does not filter the serial perm chain's dependency projects, so the change from deviation 1 turned `perm-organization-editing` red under the reverted pages, and `perm-candidate-editing` never ran (run `208-07-red`).
- **Fix:** a second form of the red script also reverts the organization spec's one-commit change (`208-07-red-2.sh` / `-3.sh`). `208-07-red-3` is the valid red.

**3. Additions beyond the plan text:** the `contestant.autosaveSaveAgain` test id and the `saveAutosaveAgain` / `changed` additions to `contestantProfilePage.fixture.ts`, which the spec needed.

## Known Stubs

None.

## Hand-off

- **Phase 206 native review:** the fi and sv text of `contestantApp.common.autosave.changed`, `contestantApp.common.autosave.saveAgain` and `contestantApp.common.changedElsewhere` are drafts.
- The admin-side counterpart of the `changed` state is plan 09's (and plan 10's for the contestant page).

## Self-Check: PASSED

- Commits `61387e3f7`, `e5c961c12`, `d8a4f1b71` and `058189edd` are present on `feat/v2.18-contestant-production`.
- `version-guard.spec.ts` is committed; the red scripts and the run dirs (under the git-ignored `tests/e2e-runs/`, local only) `208-07-red`, `208-07-red-2-killed`, `208-07-red-3`, `208-07-perm-closed-project` (interrupted) and `208-07-perm-closed-project-2` (green, 878) are present.
