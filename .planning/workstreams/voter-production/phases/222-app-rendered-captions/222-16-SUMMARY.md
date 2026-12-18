---
phase: 222-app-rendered-captions
plan: 16
subsystem: testing
tags: [e2e, ci, webkit-video, phase-gate, VIDEO-06, VIDEO-07, VIDEO-08]
requires:
  - 222-15 the walk fixes
provides:
  - "The phase's full-suite runs and CI evidence, findings C1-C14 in 222-WALK.md"
affects: [phase 222 verification]
tech-stack:
  added: []
  patterns: [tests make service-role clients when they run, never at module load; video helpers follow currentTime]
key-files:
  modified:
    - .planning/workstreams/voter-production/phases/222-app-rendered-captions/222-WALK.md
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/modal/ModalContainer.svelte
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/
key-decisions:
  - "A video whose currentTime advances counts as playing: Linux WebKit keeps readyState at 2 while playing after a seek"
  - "The client error reporter drops what the window raises for 1 s after beforeunload: cancelled module loads of a page being left are not errors"
  - "Two follow-ups filed instead of fixed here: turbo cache hits hiding CI-only unit failures, and the e2e-tests job near its 70-minute limit"
metrics:
  completed: 2026-12-18
---

# Phase 222 Plan 16: Phase-end full run and CI webkit-video evidence Summary

The phase closes green. Fourteen CI findings (C1-C14 in 222-WALK.md) were fixed one evidence run at a time; most were test or CI-environment faults (unit tests that leaned on the root `.env`, a missing test timeout, test races in Linux WebKit), and four were app fixes: the main layout's width (cb403b66e8), the error reporter's beforeunload window (f4e2718562), advancing time counting as playing (4613b9f34f) and a modal's initial-focus timer cleared on close (bd08a67b58).

## Re-check of the plan-15 fixes

The operator re-walked on the iPhone after the macOS fixes and found I1-I4; those fixes were re-proved by the full run 222-full-6, the macOS WebKit run 222-15-wk-iphone-4 and CI run 50254231058, not by another device walk.

## Evidence

| Run | Head | Result |
| --- | ---- | ------ |
| 222-full-5 | daea6e89ea | 1110 passed, not void |
| CI 50210216491 (`-12`) | daea6e89ea | all twelve jobs success |
| 222-full-6 | e6c9da57f4 | 1111 passed, not void |
| CI 50254231058 (`-14`) | 85c3871da6 | all twelve jobs success; webkit-video 594, e2e-tests 1111 + 7 |
| 222-15-wk-iphone-4 | 88ed88e421 | macOS WebKit 594 passed |

Against 220-full-3 (1085): +26 at head, of which +19 is this phase (all in perm-question-video, 18 -> 37: plans 07 +2, 08 +4, 10 +5, 11 +3, 12 +4, 15 +1; voter-prefs-tracking stays 26) and +7 came with the akita-ship-wip base in the restack (see 222-VERIFICATION.md). 88ed88e421 changes only the perm-question-video spec, whose Chromium and WebKit projects each passed 37 of 37 in 222-15-wk-iphone-4.

## Follow-ups

- `.planning/todos/pending/2026-12-18-turbo-cache-hides-ci-only-test-failures.md`
- `.planning/todos/pending/2026-12-18-ci-e2e-job-near-timeout.md`
