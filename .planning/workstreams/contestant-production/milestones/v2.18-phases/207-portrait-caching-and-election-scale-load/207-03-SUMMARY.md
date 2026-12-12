---
phase: 207-portrait-caching-and-election-scale-load
plan: 03
subsystem: contestant-answers
tags: [LOAD-05, D-86, autosave, write-queue, UX-02]
requires:
  - "207-01 (wave order only; no shared file)"
provides:
  - "EntityUserDataState.answerSaver(): a saver bound to the entity and draft loaded when it is taken; saveAnswers = answerSaver()(ids)"
  - "entityUserDataState #answeredVersions: the version each entity's row answered the store's last stored write, by draft key, used by a write queued for an entity that has been left or replaced"
  - "createAnswerAutosave: per-question targets bound at stage() and saveAgain(); still one running write and one follow-up per question"
affects: [207-02, 207-07]
tech-stack:
  added: []
  patterns:
    - "bind-now, enqueue-later saver handle (answerSaver) beside the call-time binding of save/saveAnswers"
key-files:
  created:
    - apps/frontend/src/lib/contestant/utils/answerAutosave.teardown.svelte.test.ts
    - apps/frontend/src/lib/contestant/utils/__tests__/EntityLayoutHarness.svelte
    - apps/frontend/src/lib/contestant/utils/__tests__/AutosavedTextHarness.svelte
  modified:
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
    - .planning/todos/completed/2026-12-02-205-autosave-retry-after-leaving-the-entity.md (moved from pending)
decisions:
  - "207-03: the fix is RESEARCH Pattern 3: answerSaver() takes #savedData and #draft untracked now and returns a function that enqueues #saveAnswersOf(saved, draft, ids); saveAnswers = (ids) => this.answerSaver()(ids) keeps every other caller binding when called"
  - "207-03: setAnswer stays bound at stage time; a layout-shaped harness over the real store and the real textarea Input shows the input's destroy-time flush stages before the layout's leaveEntity cleanup runs"
  - "207-03: a write queued for an entity that has been left or replaced carries the later (compareVersions) of the version it was asked with and the version the store's last stored write of that entity answered (#answeredVersions, by draft key, cleared on reset); without it the follow-up after a leave carried the pre-write version and the OV007 guard refused it as changed"
metrics:
  duration: "about 30 min"
  completed: 2026-12-06
  tasks: 2
  files: 11
---

# Phase 207 Plan 03: The autosave follow-up writes to the entity the text was staged on (D-86) Summary

The answer store now hands out `answerSaver()`, a saver bound to the entity and draft loaded when it is taken, and the autosave keeps one such saver per question, taken at each `stage()` and `saveAgain()`. The one follow-up write after a running write therefore goes to the entity the text was typed on, even when the candidate left that entity or loaded another before the running write ended. Once the follow-up is stored, the sent answer is cleared from that entity's draft. Because the running write's answered version is no longer held once its entity is left, the store also keeps the last answered version per entity, so the follow-up carries the version the backend expects and is not refused by the OV007 guard.

## Decisions recorded (from the plan)

- The fix is the research's minimal one (RESEARCH Pattern 3). `answerSaver()` captures `#savedData` and `#draft` untracked and returns a function that enqueues `#saveAnswersOf(saved, draft, questionIds)`. `saveAnswers = (ids) => this.answerSaver()(ids)` keeps every other caller unchanged. The rejection message `'saveAnswers called before user data loaded'` is the same for both.
- `setAnswer` binding at stage time: a test checks it (`answerAutosave.teardown.svelte.test.ts`). A harness shaped like the entity layout (an `$effect` cleanup that leaves the entity, with the page under `{#if}`) mounts the real textarea `Input` with `commitOn="input"`, typed text pending, over the real store and autosave. Unmounting it gives the order `['stage', 'leave']`, and the write targets the typed-on entity. So `stage` does not run after `leaveEntity`, and `setAnswer` stays unbound.

## Tasks

| Task | Commit | What |
|---|---|---|
| 1 (RED) | `348dc5c34` | The autosave fake records the entity of each write (`saveAnswers` binds at call, `answerSaver` at bind). There are 3 autosave cases (B loaded, entity left, saveAgain binds), 4 store cases (after `leaveEntity`, carries the answered version, after `init` of another entity, rejects with nothing loaded), and the teardown-order test with its two harnesses. |
| 2 (GREEN) | `858b527a7` | `answerSaver` / `#saveAnswersOf` / `saveAnswers` in the store; `#answeredVersions` with `#versionAtTurn` / `#recordVersion` / `reset`; `answerSaver` with TSDoc in the type. The autosave gains `'answerSaver'` in the `Pick`, a `targets` map set in `stage()` / `saveAgain()` and used by `attempt()`, and present-tense TSDoc. The two page tests' store mocks gain `answerSaver: () => saveAnswers`. One more guard store case was added. |
| 2 (todo) | `e9d6c8a95` | The todo moved to `.planning/todos/completed/` with a `resolved:` line naming the commits. |

## Red run (at `348dc5c34`, before the implementation)

`npx vitest run src/lib/contestant/utils/answerAutosave.svelte.test.ts src/lib/contexts/contestant/entityUserDataState.svelte.test.ts`:

```
     × makes the write after a running one to the entity the text was staged on, though another entity is loaded by then
     × makes the write after a running one to the entity the text was staged on, though that entity was left, and says saved
     × binds the write of saveAgain to the entity loaded when saveAgain is asked
       × writes the entity it was taken on after that entity is left, and clears the sent answer from its draft
       × carries the version the write before it answered, though the entity was left before that write ended
       × writes the entity it was taken on after another entity is loaded, and merges nothing into that one
       × rejects, as saveAnswers does, when it was taken with no entity loaded
AssertionError: expected "vi.fn()" to be called 2 times, but got 0 times
AssertionError: expected [ 'A' ] to deeply equal [ 'A', 'A' ]          (the follow-up rejected: entity left)
TypeError: store.answerSaver is not a function
      Tests  7 failed | 110 passed (117)
```

Every case that existed before passes. The teardown-order test passes at red too: it guards the ordering the fix relies on and does not pin the defect.

An intermediate run, after `answerSaver` was added but before `#answeredVersions`, left one store case red: "carries the version the write before it answered". The follow-up carried `v0` instead of the first write's answered version. That run is the evidence for the deviation below.

## Checks

| Check | Result |
|---|---|
| Both plan test files + teardown test | green (`src/lib/contestant/utils/` + `src/lib/contexts/contestant/`: 21 files, 606 passed) |
| `yarn workspace @openvaa/frontend test:unit` | exit 0: 410 files passed, 1 skipped; 11723 passed, 33 skipped (207-01's 11714 + 9 new) |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings (2642 files) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| `yarn assert:comment-hygiene` | 0 violations |
| Acceptance greps | `answerSaver`: autosave test 6, store test 4, store 2, type 2; `#saveAnswersOf` 2; `targets` 4; `userData.saveAnswers(` 0; the todo is in completed/ and gone from pending/ |

The first package-wide run failed 6 cases in the profile and question page tests: their store mocks had no `answerSaver`. Those mocks were fixed in the GREEN commit (deviation 2).

## E2E

This plan makes no E2E run of its own (phase E2E budget). Browser proof is **pending 207-02**. Plan 02's covering `--project perm-closed-project` run covers `perm-candidate-editing`, `contestant-journey` and every other project that drives the Contestant App's questions and profile. Before that run, plan 02 records `git diff --stat 858b527a7 HEAD -- <this plan's files>`. Per-project test-count deltas against `209-full-2` (973) plus the phase 206 deltas (1016) are **+0 everywhere**, with no title changes. Cumulative for phase 207 so far: 207-01 +0, 207-06 +0, 207-03 +0.

## Deviations from Plan

1. **[Rule 1 - Bug] The follow-up after a leave carried a stale version.** Found in Task 2, when the bound saver alone was not enough.
   - **The problem:** `#recordVersion` holds a write's answered version only while its entity is loaded. Take a candidate who leaves while write 1 is in flight: write 1's version is dropped. The follow-up then carries the version its saver was taken with, the version before write 1. On the real backend the OV007 guard refuses that write as `changed`, so the plan's truth ("after that follow-up write succeeds …") would not hold in the browser.
   - **The fix:** `#answeredVersions: Map<draftKey, version>` is set by every stored write whether or not its entity is still loaded, and cleared on `reset()` (logout). When the entity is no longer loaded, `#versionAtTurn` uses the later of the saver's version and the answered version, compared with `compareVersions`. A version that is not a timestamp falls back to the saver's version, which was the earlier behaviour.
   - **Tests:** the red case "carries the version …" now uses timestamp versions; it was edited in the GREEN commit and is red on the pre-fix code either way. A guard case covers the other direction: a refresh read after the store's own write holds a later version, and that later version wins.
   - **Commit:** `858b527a7`.
2. **[Rule 3 - Blocking] The page tests' store mocks lacked `answerSaver`.** The profile and question page tests mock the store with a `saveAnswers` spy, so the autosave threw `userData.answerSaver is not a function`. Each mock now has `answerSaver: () => saveAnswers`, so their assertions about `saveAnswers` still count the autosave's writes. These files were not in `files_modified`. Commit: `858b527a7`.
3. **Teardown-order check added as files outside `files_modified`:** `answerAutosave.teardown.svelte.test.ts` and two harnesses under `apps/frontend/src/lib/contestant/utils/__tests__/`, following the repository's `__tests__/*Harness.svelte` precedent. The plan asked for the check; it named no file for it.
4. **Commit type:** the GREEN commit is `fix(207-03)` rather than `feat(...)`, because the change repairs a defect. See TDD Gate Compliance.

## TDD Gate Compliance

- RED: `test(207-03)` `348dc5c34`, 7 failing.
- GREEN: `fix(207-03)` `858b527a7`, after RED, all green. It is typed `fix` because it repairs the defect; it plays the `feat` gate's role.
- No REFACTOR commit was needed.

## Operator decisions

None. There is no entry in `207-OPERATOR-DECISIONS.md`.

## Notes for later plans

- **207-02:** add `apps/frontend/src/lib/contexts/contestant/` and `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts` to the diff-stat record (base `858b527a7`). The served change is in the Contestant App's question and profile autosave. Projects that exercise it: `perm-candidate-editing`, `contestant-journey`, and any project that types open answers or long text. A red there with an `OV007`/`changed` status line after navigation traces here.
- **207-07 (candidate journey):** the cadence is unchanged: at most one running write and one follow-up per question. A follow-up made after the candidate leaves the question now still issues one `upsert_answers` for the left entity, carrying the version the previous write answered. So a model counting "writes per autosaved text" is unaffected; such a write is no longer lost or refused.
- LOAD-05 is left unchecked in REQUIREMENTS.md: `requirements.mark-complete` checked it, and it was reverted, because the load test itself is measured in later plans (07–09), as 207-01 and 207-06 left it.
- `#answeredVersions` lives for the store's lifetime (per signed-in session), one entry per edited entity, and is cleared on logout.

## Known Stubs

None.

## Self-Check: PASSED

- Files: `entityUserDataState.svelte.ts`, `entityUserDataState.type.ts`, `answerAutosave.svelte.ts`, `answerAutosave.teardown.svelte.test.ts`, both harnesses, and the completed todo are all present. The pending todo is absent.
- Commits: `348dc5c34`, `858b527a7`, `e9d6c8a95` are all in `git log`.
