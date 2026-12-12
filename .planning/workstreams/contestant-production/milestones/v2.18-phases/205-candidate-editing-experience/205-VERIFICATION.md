---
phase: 205-candidate-editing-experience
verified: 2026-12-02T12:10:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
deferred:
  - truth: "How a screen reader voices the move announcement (UX-04) and the autosave status line (UX-02)"
    addressed_in: "Phase 206"
    evidence: "Phase 206 SC3: the whole candidate entry flow (... profile, answers ...) is walked by keyboard alone and with a screen reader; 205-VALIDATION.md manual row carries it to that sitting"
---

# Phase 205: Candidate Editing Experience Verification Report

**Phase Goal:** A candidate fills in their profile and answers quickly and without losing work.
**Verified:** 2026-12-02 (worktree `/home/user/vaa-wt/merge`, branch `gsd/v2.18-wave-b-merge`, HEAD `bc2bc3db3`)
**Status:** passed (with two advisory warnings, below)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth (roadmap SC) | Status | Evidence |
|---|---|---|---|
| 1 | Info questions of the profile grouped under their categories (UX-01) | VERIFIED | `profile/+page.svelte` derives `editableInfoGroups` from `contestantCtx.infoQuestionCategories` through `lib/contestant/utils/infoQuestionGroups.ts` (headings only with two or more categories, operator decision 2026-11-30). E2E `profile: the info questions are grouped under their categories, in order` and `profile: a save from the grouped profile stores its answers` passed in `waveB-final-full`. |
| 2 | Long text saved as typed; navigating away mid-sentence and returning shows the text, no extra save step (UX-02) | VERIFIED | `Input.svelte` `commitOn="input"` for both textarea kinds: report after `TEXTAREA_COMMIT_DELAY_MS` (1000), on `change`, and flushed `onDestroy` to the `onChange` captured at the keystroke. `answerAutosave.svelte.ts` stages through `userData.setAnswer` and stores through `userData.saveAnswers([id])`. Profile long-text (`commitOn="input"`, `autosave.stage`) and the question page's open answer (`infoChangeFor(question.id)`) are wired. E2E: `a long biography is stored once typing pauses, with no Save`, `a biography left mid-sentence through the menu is stored, nothing is asked, and it is shown on return`, `a refused write keeps the biography and says it is not saved`, both open-answer tests — all passed. |
| 3 | Every opinion question answered in one view and saved (UX-03) | VERIFIED | New route `questions/all/+page.svelte` (ROUTE `ContestantAppQuestionsAll`, entity-page matcher, pageview entry), one Save over `userData.save()`, validity gate, locked display mode, leave guard; entry button on the overview. The wave's fix `0f54f56b8` (validity bound through a getter/setter so `bind:valid` never receives `undefined`) is an ancestor of HEAD, with a red-first unit case. E2E: the four `all:` tests and four scans passed. |
| 4 | Ordered multiple-choice values reordered by pointer and keyboard, order saved (UX-04) | VERIFIED | `Input.handleMoveOption` + Move up/Move down buttons in `SelectMultiplePart.svelte`, focus kept, polite live announcement. E2E: `reordered by pointer, and the order is saved`, `reordered by keyboard, with focus kept`, single-value and 320 px tests, two scans — passed. Pointer = clicking the buttons (operator decision D-04, drag-and-drop not required). |

**Score:** 4/4 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Screen-reader voicing of the move announcement and the autosave status line | Phase 206 | SC3 screen-reader walk of the profile and answers; `205-VALIDATION.md` manual-only row |

### Required Artifacts

| Artifact | Status | Details |
|---|---|---|
| `apps/frontend/src/lib/contestant/utils/infoQuestionGroups.ts` | VERIFIED | Pure helper, used by the profile page |
| `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts` | VERIFIED | Used by profile and question pages |
| `apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte` | VERIFIED | `role="status"` line, rendered under each autosaving field |
| `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts` (`#enqueue`, `saveAnswers`, `resetUnsaved({ keep })`, `#written`) | VERIFIED | Wired through `userData` in all three pages |
| `apps/frontend/src/lib/components/input/Input.svelte` (textarea commit, `handleMoveOption`) | VERIFIED | Barrel-used by every form |
| `.../(nominated)/questions/all/+page.svelte` | VERIFIED | Route, matcher, overview entry all present |
| `packages/dev-seed/src/templates/e2e/perm/perm-candidate-editing.ts` + triad + 4 specs | VERIFIED | 28 tests + setup + teardown in the full run |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| profile long-text `QuestionInput` | `autosave.stage` → `userData.saveAnswers` | `commitOn="input"` + `onChange` | WIRED |
| question page open answer | `autosave.stage(questionId, …)` | `infoChangeFor(question.id)`, gated by `openAnswerAutosavesFor` | WIRED |
| profile/question leave guard, Save label, Cancel | `autosave.handles` / `resetUnsaved({ keep: autosave.keptIds })` | `PreventNavigation` + handlers | WIRED |
| questions overview | `questions/all` | `contestant-questions-answer-all` button | WIRED |
| `questions/all` Save | `userData.save()` | `handleSubmit` | WIRED |
| entity layout | `userData.init` / `leaveEntity` | layout `$effect`s (unchanged) | WIRED |

### Autosave behaviour (requested check)

- **Entity captured per save:** `saveAnswers` and `save` take `#savedData` and the draft handle untracked at call time and read the drafted contents when their queue turn comes; the reply merges only when `#isLoaded(key)` still holds, and `#removeSentUnchanged` acts on the captured handle. The first write of a stage is issued synchronously inside `stage()`, so it targets the entity loaded at the keystroke's report. No path sends one entity's draft to another entity: every write reads the draft of the entity it targets.
- **Failure handling:** an unverified reply or a throw resolves/catches as `failed`; the draft is kept (also in `localStorage`); the log carries the question id and the error kind only, never the text; the next stage or Save stores it. Unit `it.each` (failure, throws) and E2E `a refused write keeps the biography…` cover it.
- **WARNING (advisory, not a goal failure):** the coalesced rerun in `answerAutosave.write()` calls `userData.saveAnswers([id])` again after the first write settles, so the rerun captures whatever entity is loaded *then*, not the one staged for. If the candidate leaves the entity layout while a write and a pending rerun are in flight, the rerun is rejected (`saveAnswers called before user data loaded`) and the latest text stays only in that entity's `localStorage` draft: not lost, but on return it shows as an ordinary unsaved change needing Save (the new page instance's `handles()` is false). If another entity is already loaded, the rerun reads that entity's own draft of the question (no cross-entity write). No unit test pins the rerun-after-entity-change case. Suggest: capture the target per stage (e.g. a `saveAnswers` variant bound to the stage-time entity/draft) and add a test.
- **WARNING (info):** `Input.textareaCommit.svelte.test.ts:32` emits Svelte `state_referenced_locally` during the test transform (test file only).

### Svelte context rules (CLAUDE.md)

All phase pages destructure only stable references (`getRoute`, `t`, `translate`, `userData`) from `contestantCtx`; reactive accessors are read as `contestantCtx.infoQuestions`, `.infoQuestionCategories`, `.answersLocked`, `.taskState`, `.locale`, `contestantCtx.dataRoot.getQuestion(...)`; `appSettings` is `$derived(contestantCtx.appSettings)` (a tracked re-read, not a destructure). No `dataRoot` alias. `const { locales, t } = ctx` in `Input.svelte`/`MultilingualTextPart.svelte` predates the phase (`66a93520c`). Compliant.

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| profile grouped list | `editableInfoGroups` | `contestantCtx.infoQuestions/infoQuestionCategories` (layout `provideQuestionData`) | yes | FLOWING |
| `AutosaveStatus` | `autosave.status(id)` | `$state` set by write loop over `updateAnswers` | yes | FLOWING |
| `questions/all` inputs | `userData.current.entity.answers` | `getEntityUserData` via layout `init` | yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Phase unit/component tests | `yarn vitest run` over autosave, groups, AutosaveStatus, Input reorder/textareaCommit, entityUserDataState, the `(nominated)` routes | 15 files, 295 passed | PASS |
| Phase tree code equals run tree code | `git diff --stat 5eeccd496 HEAD -- apps packages tests` | empty | PASS |
| `0f54f56b8` in tree | `git merge-base --is-ancestor 0f54f56b8 HEAD` | ancestor | PASS |

### Probe / E2E Execution

E2E not run (instruction). Evidence: `tests/e2e-runs/waveB-final-full` — `exit` 0, no `VOID-host-suspend.txt`, `results.json` expected 872 / unexpected 0 / flaky 0 / skipped 0, `head` `f76480489` (code = `5eeccd496` = HEAD code). `perm-candidate-editing` 28/28 + setup + teardown passed; `contestant-a11y-scan` `cand-question-unsaved-logout` (rewritten reach) and dark passed. Red-first browser runs of the perm chain: not shown, per operator ruling `.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` § 5; their unit/component tests were seen red first (SUMMARYs).

### Requirements Coverage

| Requirement | Plans | Status | Evidence |
|---|---|---|---|
| UX-01 | 205-01 | SATISFIED | Truth 1 |
| UX-02 | 205-04, 05, 06 | SATISFIED | Truth 2 (warning above) |
| UX-03 | 205-03 | SATISFIED | Truth 3 |
| UX-04 | 205-02 | SATISFIED | Truth 4 |

No orphaned requirements. `REQUIREMENTS.md` still shows UX-01..04 `Pending` / unticked — bookkeeping for the orchestrator.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `answerAutosave.svelte.ts` | `write()` loop | rerun target taken at rerun time | Warning | Edge case: text kept locally but not stored if entity left mid-rerun |
| `Input.textareaCommit.svelte.test.ts` | 32 | `state_referenced_locally` | Info | Test-only compiler warning |

No TBD/FIXME/XXX/TODO/HACK in phase files; planning-id hygiene grep over the phase diff clean.

### Human Verification Required

None for this phase (screen-reader voicing deferred to Phase 206).

### Gaps Summary

No blocking gaps. All four success criteria are implemented, wired and green in the complete wave B full run. One advisory: the autosave's coalesced rerun does not carry the stage-time entity, which can leave a last edit only in the local draft when the candidate leaves the entity during an in-flight write; operator to decide whether to fix now or in Phase 207 (which reads autosave save frequency).

---

_Verified: 2026-12-02T12:10:00Z_
_Verifier: Claude (gsd-verifier)_
