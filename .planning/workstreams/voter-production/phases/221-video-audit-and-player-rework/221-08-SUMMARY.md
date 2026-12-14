---
phase: 221-video-audit-and-player-rework
plan: 08
subsystem: frontend/video
tags: [video, tracking, watchdog, runes-class, tdd, split]
requires:
  - "221-04: served media for perm-question-video (5 tests)"
  - "221-07: videoCues.ts (END_EPS, buildTranscript, findCue, stripQueryAndFragment, getVideoType, isAtEnd)"
provides:
  - "useVideoTracking.svelte.ts: VideoTrackingSnapshot, VideoTracking { start(); end(); add(data | updater) }"
  - "useVideoErrorWatchdog.svelte.ts: VIDEO_BUFFER_STATUSES, VideoBufferStatus, VideoErrorWatchdogInput, VideoErrorWatchdog { status; errorDismissed; setShouldPlay(); markBuffering(); markPending(); markNormal(); dismissError(); stop() }"
  - "component-stores.svelte.ts: VideoPreferences type; textTracksHidden/transcriptVisible start undefined"
affects: ["221-09", "221-10 (wires the playback reducer into the shell)", "221-11 (error panel)"]
tech-stack:
  added: []
  patterns: ["runes class reading component state through an accessor", "idempotent stop() clearing a ReturnType<typeof setInterval>"]
key-files:
  created:
    - apps/frontend/src/lib/components/video/useVideoTracking.svelte.ts
    - apps/frontend/src/lib/components/video/useVideoTracking.svelte.test.ts
    - apps/frontend/src/lib/components/video/useVideoErrorWatchdog.svelte.ts
    - apps/frontend/src/lib/components/video/useVideoErrorWatchdog.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/component-stores.svelte.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "The tracking snapshot carries `hasContent`, so start() keeps today's rule of opening no event for an empty player"
  - "An updater passed to VideoTracking.add() is merged into the event data instead of replacing it, so a jump or transcript toggle no longer drops the start fields"
  - "The watchdog owns the error panel's dismissal (`errorDismissed`, `dismissError()`), reset when checking starts, and has `markNormal()` for the media `canplay`/`playing` events"
  - "Checking started by setShouldPlay(true) always watches; it no longer depends on the autoPlay prop"
metrics:
  duration: "~35 min (22 of them the E2E run)"
  completed: 2026-12-13
  tasks: 3
  files: 7
---

# Phase 221 Plan 08: Tracking and error watchdog split Summary

Two tested runes classes have replaced the inline tracking and error detection in `Video.svelte`. `VideoTracking` opens, adds to and sends the `video` analytics event and records whether captions were really shown. `VideoErrorWatchdog` uses a `ReturnType<typeof setInterval>` cleared with `clearInterval` and names its statuses `normal | buffering | error-pending | error`. The shell now imports its cue helpers from `videoCues.ts`, and the captions and transcript preferences start `undefined`, so the `showCaptions` and `showTranscript` props take effect again. Audit rows A11, A25, A27 and A32 are closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Failing tests for both classes | be200429d | useVideoTracking.svelte.test.ts, useVideoErrorWatchdog.svelte.test.ts |
| 1 (GREEN) | VideoTracking and VideoErrorWatchdog | bce3ac113 | useVideoTracking.svelte.ts, useVideoErrorWatchdog.svelte.ts (+ prettier on tests) |
| 2 | Shell delegates; preferences start undefined; audit rows closed | afded3b9b | Video.svelte, component-stores.svelte.ts, 221-AUDIT.md |
| 3 | Gates and targeted perm-question-video run | (runs only) | - |

## Verification

- RED: both test files failed to import their missing modules (2 files failed, no tests). GREEN: 2 files, 33 tests passed.
- `test:unit src/lib/components/video src/lib/contexts/layout src/lib/layouts/main`: 8 files, 267 tests passed. `VideoController.svelte.test.ts` and `Layout.svelte.test.ts` were not changed.
- `yarn test:unit` exit 0 (frontend: 438 files passed, 1 skipped). `yarn lint:check` exit 0. `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn assert:comment-hygiene`: 0 violations.
- Acceptance greps on `Video.svelte`: inline helper functions 0; `from './videoCues'` 1; `new VideoErrorWatchdog|new VideoTracking` 2; the seven exported functions 7; `{@html` 1 (unchanged, T-221-01). The file has 704 lines (was 917). On the watchdog: `clearInterval` 1, `clearTimeout|NodeJS.Timeout` 0, `'buffering'` 2, `'waiting'` 0. On the store: `textTracksHidden: undefined` and `transcriptVisible: undefined` 2.
- T-221-03b: a unit test sends `?token=secret#t=10` and asserts that the tracked `src` has neither part.

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-08-perm-question-video` | `afded3b9b` (last code commit) | 0 | **483 passed**, 0 failed, 0 flaky, 0 skipped/did not run, no VOID marker (24.1 min). The wrapper's restore ended `ok`. |

- perm-question-video ran 5 tests, all passed: the q1/q3/q5 visibility matrix, q1 loading metadata from the served media, q1 on mobile, and the two `hideVideo` candidate-editor tests.
- **Delta vs 218-full:** perm-question-video has 5 tests (4 + 1 from plan 04). This plan adds 0, and no other project changed. Title pins are unchanged, and no test was added or renamed.
- No new E2E test, so there was no red-first run.
- Coverage: the player renders its content only on pages that load a video, and perm-question-video is the project whose pages do. `Layout.svelte` is unchanged.

## Deviations from Plan

1. **[Additive] `hasContent` in `VideoTrackingSnapshot`.** Today `startVideoEvent` opens no event for a player without content, and the shell's `onMount(() => tracking.start())` runs before `load()` gives the player content. Without this field, an empty event would open at mount and be sent by the first `load()`.
2. **[Rule 1 - Bug] An updater passed to `add()` is merged, not assigned.** The inline `addToEvent(fn)` replaced the event data with what the function returned. `jump` and `toggleTranscript` return only their own field, so after one jump or transcript toggle the start fields were lost. `add()` now merges the updater's result, and a unit test covers it.
3. **[Additive] The watchdog has `markNormal()`, `errorDismissed` and `dismissError()`.** The shell wrote `status = 'normal'` on `canplay`/`playing`, and the error panel's close button set a component `hideError` that the start of checking reset. Both are now watchdog calls, so the plan's rule that every status write goes through the watchdog holds.
4. **The watchdog no longer reads `autoPlay`.** The inline `initErrorChecking` set `shouldPlay = hasContent && autoPlay`, so with `autoPlay={false}` the first manual play was not watched. The interface's read accessor has no `autoPlay`, so `setShouldPlay(true)` now always watches. Only a player configured with `autoPlay={false}` notices the difference: a stall after its first manual play now shows the error panel. No deployment or test configures that today.
5. **Docblock of `Video.svelte`.** The sentence about preferences is now in the present tense, as the store's docblock is, and says that `showCaptions`/`showTranscript` decide until the voter chooses.

The transcript's spacing was left as it is, because this plan does not ask for a change.

## TDD Gate Compliance

The RED commit `test(221-08)` (be200429d) comes before the GREEN commit `feat(221-08)` (bce3ac113). There was no refactor commit.

## Known Stubs

None.

## Threat Flags

None. No new network, auth or file surface. The tracking payload has the same fields as before, and `src` is still stripped.

VIDEO-02 is not ticked: this plan is the first step of the split, and plans 09 to 11 continue it.

## Self-Check: PASSED

- All four created files exist, and commits be200429d, bce3ac113 and afded3b9b are in `git log`.
- `tests/e2e-runs/221-08-perm-question-video/wrapper-exit` is 0, and there is no VOID marker.
