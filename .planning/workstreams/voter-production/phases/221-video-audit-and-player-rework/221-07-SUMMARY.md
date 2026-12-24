---
phase: 221-video-audit-and-player-rework
plan: 07
subsystem: frontend/video
tags: [video, sizing, transcript, pure-helpers, tdd]
requires:
  - "221-02: VIDEO_ALIGNMENTS / VideoAlignment in @openvaa/app-shared"
  - "221-05: native player verdict"
provides:
  - "videoSizing.ts: OBJECT_POSITION, objectPosition, VideoSizingMode, sizingMode, FITTED_HEIGHT, RATIO_MAX_HEIGHT, RATIO_MIN_WIDTH"
  - "videoCues.ts: END_EPS, buildTranscript, findCue, stripQueryAndFragment, getVideoType, isAtEnd"
affects: ["221-08 (Video.svelte shell imports videoCues)", "221-13 (sizing modes)"]
tech-stack:
  added: []
  patterns: ["static lookup table behind a membership check for values reaching inline styles", "array-of-arrays it.each tables"]
key-files:
  created:
    - apps/frontend/src/lib/components/video/videoSizing.ts
    - apps/frontend/src/lib/components/video/videoSizing.test.ts
    - apps/frontend/src/lib/components/video/videoCues.ts
    - apps/frontend/src/lib/components/video/videoCues.test.ts
  modified: []
decisions:
  - "RATIO_MIN_WIDTH keeps the contract's exact `min(100%, ...)` expression (no cqw); the box's width bound is relative to its containing block, and only the two height expressions use cqw"
metrics:
  duration: "~10 min"
  completed: 2026-12-13
  tasks: 2
  files: 4
---

# Phase 221 Plan 07: Video sizing and cue helpers Summary

Two pure, table-tested modules: `videoSizing.ts`, with the ratio/fitted sizing mode, a nine-point `object-position` table that only a `VIDEO_ALIGNMENTS` member can index (anything else gives `center`), and container-query (`cqw`) size expressions with no measured-ratio input (D-18); and `videoCues.ts`, with the transcript, cue lookup, URL stripping, source typing and end check moved unchanged from `Video.svelte` and given their inputs as parameters.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | videoSizing.ts with its table test | 678e815a1 | videoSizing.ts, videoSizing.test.ts |
| 2 | videoCues.ts moved out of Video.svelte, with tests | f7e41b6b5 | videoCues.ts, videoCues.test.ts |

Each task ran red first: the test file failed to import its missing module, then went green after the implementation. Test and implementation went into one commit per task, as the plan asked for one commit per task.

## Verification

- `test:unit videoSizing.test.ts videoCues.test.ts`: 2 files, 55 tests passed
- eslint and prettier on the four files: clean
- `yarn assert:comment-hygiene`: 0 violations
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- Acceptance greps: `100vw` 0, `cqw` 3, `VIDEO_ALIGNMENTS` 2, exported `measured` 0, `^export (function|const)` in videoCues 6; `Video.svelte` unchanged
- No E2E run: these modules are not imported by served code yet. Project test-count deltas: 0.

## Deviations from Plan

1. **The contract and a behaviour row disagree on `RATIO_MIN_WIDTH`.** The Task 1 behaviour row says all three expressions contain `cqw`, but the interface fixes `RATIO_MIN_WIDTH = 'min(100%, calc(36rem * var(--video-aspectRatio)))'`, which has none. I kept the interface's exact string. The test asserts that none of the three contains viewport units, that the two heights contain `cqw`, and pins all three exact strings. The file-level grep still finds `cqw` 3 times.
2. **Test row correction (my own test).** In the `isAtEnd` table, `10 - END_EPS` fails on floating point, because `10 - 9.95` is slightly above `0.05`. That is how the code behaves today and the plan does not ask for a change, so I swapped the row for `9.96`.
3. The transcript's expected strings for continuation cues come from running the current logic, which keeps its spacing: `'<p> This goes  on and on</p>'` and `'<p> Unfinished </p>'`. Plan 08 or a later plan may want to normalise that whitespace. This plan only moves the functions and does not change their behaviour.

`objectPosition` also has an extra test row, `'toString'`, which shows that an inherited object key cannot slip past the membership check.

## Threat Model

- T-221-04: an injection-shaped alignment string returns `center` (test row).
- T-221-01: a test shows that `sanitizeHtml` strips an `onerror` payload and a `<script>` from the raw transcript.

## Known Stubs

None. The modules are complete, but `Video.svelte` does not use them until plan 08.

## Self-Check: PASSED

- All four created files exist; commits 678e815a1 and f7e41b6b5 are in `git log`.
