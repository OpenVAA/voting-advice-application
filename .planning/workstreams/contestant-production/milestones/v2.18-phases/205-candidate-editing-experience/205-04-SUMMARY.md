---
phase: 205-candidate-editing-experience
plan: 04
subsystem: components/input, contexts/contestant
tags: [UX-02, input, autosave-foundation, write-queue]
requires: [205-02, 205-03]
provides:
  - Input commitOn 'input' for textarea and textarea-multilingual (TEXTAREA_COMMIT_DELAY_MS = 1000)
  - answer store write queue, saveAnswers(ids), resetUnsaved({ keep }), same-entity re-merge of written answers
affects: [205-05, 205-06]
tech-stack:
  added: []
  patterns: [promise-chain write queue, report captured at the keystroke, pendingText as typed]
key-files:
  created:
    - apps/frontend/src/lib/components/input/Input.textareaCommit.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/input/Input.svelte
    - apps/frontend/src/lib/components/input/Input.type.ts
    - apps/frontend/src/lib/components/input/shared.ts
    - apps/frontend/src/lib/components/input/parts/MultilingualTextPart.svelte
    - apps/frontend/src/lib/components/input/parts/MultilingualTextPart.type.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
decisions:
  - "Textareas that commit while typing report after a 1 s pause, at once on change, and on destroy; a pending report goes to the onChange read at the keystroke (destroy-flush contract, checker B2)"
  - "The input keeps the typed text (pendingText) and reports a new value object; the field shows the pending text (checker W4)"
  - "One write queue per store; save() and saveAnswers() remove only sent-and-unchanged drafts (checker W5); written answers are re-laid over a same-entity init, cleared on leaveEntity or another entity (checker W6)"
  - "save() and saveAnswers() take the entity and its draft handle when called and read the draft's contents when their turn comes"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 04: Autosave foundations Summary

`Input`'s `commitOn: 'input'` now covers both textarea kinds: typing keeps the text in `pendingText` and schedules one report after `TEXTAREA_COMMIT_DELAY_MS` (1000 ms), a native `change` reports at once, and `onDestroy` flushes a pending report; the report goes to the `onChange` captured at the keystroke and carries the typed text as a new value. The answer store serialises its writes through one promise chain, gains `saveAnswers(ids)` and `resetUnsaved({ keep })`, removes only sent-and-unchanged drafts after a write, and lays the answers it wrote over a same-entity `init`.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 07ba1543b | feat(205-04): let a textarea report its text while the user types |
| 2 | 4e55513d5 | feat(205-04): queue the answer store's writes and store single answers |
| 3 | — | (record only; this SUMMARY) |

Last code commit: `4e55513d5`.

## Fast verification

- `Input.textareaCommit.svelte.test.ts`: 5 behaviour tests red before (pause, destroy flush, replaced `onChange`, multilingual pause report, typed text over a replaced value); the change-commit, default-mode and three caller-`oninput` cases passed before and pin unchanged behaviour (the multilingual `oninput` cases guard the new forward that replaces the spread one). 11/11 green; all 272 tests under `src/lib/components/input/` green.
- Store: 8 new behaviour tests red before (queue order, `saveAnswers` scope, typing during a write, unverified reply, rejected write not blocking, `save` keeps changed/new drafts (W5), same-entity refresh (W6), `resetUnsaved({ keep })`), green after; all 209 tests under `src/lib/contexts/contestant/` green. Three existing tests (a save in flight while another entity is loaded or the entity is left) failed with the first queue version, which read the entity at its turn; fixed by taking the entity, draft handle and staged properties when `save` is called (deviation 1).
- Whole frontend unit suite at `4e55513d5` with a clean tree: 355 files, 9878 passed, 33 skipped, 0 failed.
- `yarn workspace @openvaa/frontend check`: 0 errors. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- Acceptance greps: `SAVE_INTERVAL_MS|Periodical onChange` 0; `TEXTAREA_COMMIT_DELAY_MS` present; `restProps.oninput` 2; `#enqueue` 3; no `this.resetAnswers()` in `#save`; the `Input.svelte` diff touches no select-multiple line. Planning-id grep: clean.

## Deferred covering run (to 205-05, then the orchestrator)

- Derivation: `Input` is reached through the `components/input` barrel by every contestant and admin form, and `userData.save()` serves every contestant save (profile, question page, one-view page, nomination-free saves); the derived set is every contestant and admin spec project, i.e. the gate suite, whose one run is `--project perm-closed-project`.
- Deferred to 205-05's covering run (the change is invisible until 205-05 uses it; one ~45 min run saved). Check before that run: `git log --oneline 4e55513d5..HEAD -- apps packages tests` lists only 205-05's (and, with the wave B deferral, 205-06's) commits.
- Delta: +0 in every project.

## Deviations from Plan

1. **[Rule 1] The queue takes its target when a write is asked for.** The plan's `save = () => this.#enqueue(() => this.#save())` read the loaded entity at the write's turn, so a save asked for entity A and queued behind nothing still ran one microtask later and wrote entity B if B was loaded meanwhile (three existing tests caught it). `save` and `saveAnswers` now capture the saved data, the draft handle (and `save` the staged properties) synchronously and read the drafted answers when their turn comes.
2. A save's sent answers are compared by a JSON copy taken when its turn comes; `#written` records only keys the reply holds.

## Self-Check: PASSED
