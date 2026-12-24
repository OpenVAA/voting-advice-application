---
phase: 221-video-audit-and-player-rework
plan: 06
subsystem: frontend/video
tags: [video, state-machine, tdd, playback]
requires: ["221-02 (VideoStartMode)", "221-05 (verdict: native)"]
provides: ["videoPlayback.ts: PLAYBACK_PHASES, PlaybackPhase, PLAY_REJECTION_KINDS, PlayRejectionKind, PlaybackState, PlaybackEvent, INITIAL_PLAYBACK_STATE, transition, classifyPlayRejection, LoopEnvironment, readLoopEnvironment, loopEnvironmentAllowed, showsPlayButton, showsLoop"]
affects: ["221-09", "221-10 (wire the reducer into the shell)"]
tech-stack:
  added: []
  patterns: ["pure reducer returning the same reference when unchanged", "load token guards stale async results", "closed vocabularies as `as const` tuples"]
key-files:
  created:
    - apps/frontend/src/lib/components/video/videoPlayback.ts
    - apps/frontend/src/lib/components/video/videoPlayback.test.ts
  modified: []
decisions:
  - "A media `playing` event moves to `playing` only from `paused`/`ended`; from `poster`/`starting-main` only the play() promise decides"
  - "Exported an extra `LoopEnvironment` type for the `{ reducedMotion, saveData }` shape (additive to the contract)"
metrics:
  duration: ~6 min
  completed: 2026-12-13
  tasks: 2
  files: 2
---

# Phase 221 Plan 06: Playback state machine Summary

A pure, table-tested `transition(state, event)` reducer over eight voter-visible phases (idle, loop, loop-paused, poster, starting-main, playing, paused, ended). It makes the start decision from loop, kill switch, start mode and environment, and handles press-play, the loop toggle and play() rejections, with a load token that turns stale async results into no-ops.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Full phase × event matrix | 242d4dc6c | videoPlayback.test.ts |
| 2 (GREEN/REFACTOR) | Implement videoPlayback.ts | d22114e03 | videoPlayback.ts, videoPlayback.test.ts (prettier only) |

## Verification

- RED: the test run failed because `./videoPlayback` could not be resolved (Test Files 1 failed, no tests).
- GREEN: `yarn workspace @openvaa/frontend test:unit src/lib/components/video/videoPlayback.test.ts` gave 160 passed.
- Test file: 282 lines, 20 `it.each` (one per event type and phase, plus the load, staleness, token, classify, environment and predicate tables), and one scenario test.
- `yarn eslint` on both files was clean, `prettier --check` was clean, `yarn assert:comment-hygiene` found 0 violations, and `yarn workspace @openvaa/frontend check` found 0 errors and 0 warnings.
- The grep gates passed: 14 `^export` lines (≥12), and 0 `any` or planning-id matches.
- No E2E run, because no served code imports the module yet. Project test-count deltas are 0.

## TDD Gate Compliance

The RED `test(221-06)` commit (242d4dc6c) comes before the GREEN `feat(221-06)` commit (d22114e03). Prettier reformatted the test file, and that change went into the GREEN commit because no logic changed. There was no separate refactor commit, since the PRESSABLE, LOOP_PHASES and PLAY_BUTTON_PHASES sets were in place from the start.

## Deviations from Plan

- **[Additive] `LoopEnvironment` type exported.** It names the `{ reducedMotion, saveData }` shape that `readLoopEnvironment` and `loopEnvironmentAllowed` share. The functions take exactly the parameters and return exactly the values the contract specifies.

Otherwise the plan was executed as written. STATE.md, ROADMAP.md and REQUIREMENTS.md were not touched: the orchestrator handles them, and VIDEO-02/04/05 do not close here.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/components/video/videoPlayback.ts
- FOUND: apps/frontend/src/lib/components/video/videoPlayback.test.ts
- FOUND: 242d4dc6c, d22114e03
