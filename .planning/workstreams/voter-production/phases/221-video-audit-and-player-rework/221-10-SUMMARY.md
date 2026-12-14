---
phase: 221-video-audit-and-player-rework
plan: 10
subsystem: frontend/video
tags: [video, playback, state-machine, autoplay, a11y, error-reporting, tdd]
requires:
  - "221-03: reportClientError, toReportableMediaError"
  - "221-04: serveVideoMedia and the q3 waiting loop in the perm-question-video seed"
  - "221-06: videoPlayback.ts (transition, classifyPlayRejection, loop environment, showsPlayButton, showsLoop)"
  - "221-09: VideoControls, Video.svelte.test.ts, lib/testing/media.ts"
provides:
  - "VideoPlayButton.svelte + VideoPlayButton.type.ts (VideoPlayButtonProps), exported from components/video/index.ts"
  - "Video props startMode (default 'autoplay') and waitingLoop (default true) as VideoSettingsProps; autoPlay removed"
  - "Video content props waitingSources and alignment, reset by every load()"
  - "loopPausedPreference: sessionStorageState('video-loopPaused', false) in component-stores.svelte.ts"
  - "components.video.playVideo in seven catalogs"
affects: ["221-11 (Layout passes startMode/waitingLoop; error panel)", "221-12 (loop toggle writes loopPausedPreference)", "221-13 (alignment, sizing)", "221-14 (UI review of the attached PNGs)"]
tech-stack:
  added: []
  patterns:
    - "one start function owns every play() of the main element, with one rejection handler"
    - "media paused state read from media events instead of bind:paused"
    - "an exported imperative method that callers invoke from effects runs its synchronous body in untrack()"
    - "E2E play() stub gated on an explicit window flag set by a capture-phase press inside the play button"
key-files:
  created:
    - apps/frontend/src/lib/components/video/VideoPlayButton.svelte
    - apps/frontend/src/lib/components/video/VideoPlayButton.type.ts
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.type.ts
    - apps/frontend/src/lib/components/video/component-stores.svelte.ts
    - apps/frontend/src/lib/components/video/index.ts
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "The main element's paused state is read from its play, pause, emptied, canplay and playing events, not from bind:paused: Svelte's bind:paused calls play() itself at mount, outside the rejection handler"
  - "load() runs its synchronous body in untrack(): the question pages call it from an effect, and its reads and writes of the playback state otherwise made that effect loop"
  - "An aborted play() of the waiting loop is ignored and does not move the phase to poster"
  - "The playback describe of perm-question-video runs in the default mode, not serial: its tests share no state, and serial mode turned one red test into two skipped ones"
metrics:
  duration: "~115 min (about 95 of them in four E2E runs)"
  completed: 2026-12-13
  tasks: 3
  files: 17
---

# Phase 221 Plan 10: Play button, filtered rejection reporting, start modes and the waiting loop Summary

The video shell now runs on the playback state machine. Every `play()` of the main element goes through `startMain('auto' | 'press' | 'resume')`, and each rejection is handled once: a policy refusal is logged with `log.debug`, an abort is ignored, and any other error is reported through `reportClientError(error, 'rejection')`. When a press with sound is refused, the player retries once, muted. A large, labelled, keyboard-reachable `VideoPlayButton` sits over the poster or the waiting loop. It stays disabled until `load()` settles. While it shows, nothing else starts the main video. When content has `waitingSources`, a muted, looping, `aria-hidden` loop plays over the idle main video. It does not play under reduced motion, under data saving or with `waitingLoop={false}`. Pressing play starts the main video from 0 with sound and removes the loop. `togglePlay('pause')`, which navigation calls, pauses the loop too. A load token stops an older `load()` from acting. The main element has no `autoplay` attribute and preloads `metadata`, or `none` under data saving. An error on `<video>` or on its last `<source>` is reported with a name derived from its error code. The public API is unchanged. Audit rows A1, A2, A3, A6, A8, A9, A19, A26 and A34 are closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Failing E2E and unit tests | 545e51eef | perm-question-video.spec.ts, Video.svelte.test.ts |
| 2 (GREEN) | State machine, VideoPlayButton, loop element, rejection handling, session store, catalog key | 716ad0d7b | Video.svelte, Video.type.ts, VideoPlayButton.svelte/.type.ts, component-stores.svelte.ts, index.ts, Video.svelte.test.ts (lint only), 7 × components.json, translationKey.ts |
| 3 | Media attributes and error reporting, audit rows | 139cbc01e | Video.svelte, 221-AUDIT.md |
| 3 (fix) | load() untracked, so a caller's effect does not loop | 467bce634 | Video.svelte, Video.svelte.test.ts |

## Verification

### Unit

- **RED** (545e51eef against the 221-09 shell): the file fails to import while `loopPausedPreference` and `VideoPlayButton` do not exist. To see each row's own result, I added the store export temporarily (not committed): 42 tests, 24 failed, 18 passed. All 14 rows from plan 09 passed. Of the 28 new rows, 4 passed for reasons that prove nothing: the two "does not report an aborted play()" rows passed because the old bare `.catch()` swallowed everything, and the two "ignores the play outcome of an earlier load" rows had nothing to ignore, because the old shell showed no button. The other 24 new rows failed.
- **GREEN after Task 2:** `test:unit src/lib/components/video src/lib/contexts/layout`: 295 passed. The only failures were the 2 rows tagged `[media-attrs]` and `[media-error]`. `VideoController.svelte.test.ts` was not changed.
- **After Task 3:** `test:unit src/lib/components/video`: 6 files, 290 passed.
- **Regression row for the fix:** "load() called from an effect … does not make that effect run again" failed red with `effect_update_depth_exceeded` and passed after 467bce634. `test:unit src/lib/components/video src/lib/contexts/layout src/lib/layouts/main`: 9 files, 310 passed.
- **Final gates** (after 467bce634): `yarn workspace @openvaa/frontend test:unit`: 439 files passed, 1 skipped; 12565 tests passed, 33 skipped. Earlier, after 139cbc01e, `yarn test:unit` exited 0 across all workspaces. `yarn lint:check` exit 0. `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn assert:comment-hygiene`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations. `yarn format:check` exit 0.
- Acceptance greps: `.catch(` in Video.svelte 0; `classifyPlayRejection` 3 (import plus main and loop); `startMain('resume')` 2 (togglePlay, setPaused), and `setPaused` has no `.play(`; `concatClass` in VideoPlayButton 2; `git grep autoPlay -- apps/frontend/src` prints nothing; `^\s*autoplay=` 0; `preload="auto"` 1 (the loop only); `toReportableMediaError` 2; `"playVideo"` once in each of the 7 catalogs; `userActivation` in the spec 0, `__allowPlay` 5.

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-10-perm-question-video-red` | `4e988aaa8` + uncommitted tests | 1 | 483 passed, 1 failed, 2 did not run. With the describe in serial mode, the first new test failed (no `video-play-button`) and the other two were skipped. Not usable as red evidence for those two, so the serial mode was dropped and the run repeated. |
| `tests/e2e-runs/221-10-perm-question-video-red-2` | `4e988aaa8` + the tests as committed in 545e51eef | 1 | **Red:** 483 passed, exactly the 3 new tests failed: two found no `video-play-button` (the in-page control "first play() was rejected" passed first in the second test), and the loop test found no `video-loop`. The 5 existing tests passed. No VOID marker. |
| `tests/e2e-runs/221-10-perm-question-video` | `139cbc01e` | 1 | 478 passed, 7 failed, 1 did not run. Every perm-question-video test failed at the q1 question, which never painted. The dev server log showed `effect_update_depth_exceeded` on the voter and contestant question routes. The cause was fixed in 467bce634 (see Deviations). No VOID marker. |
| `tests/e2e-runs/221-10-perm-question-video-2` | `467bce634` (last code commit) | 0 | **Green: 486 passed**, 0 failed, 0 flaky, 0 skipped or did not run. No VOID marker. Restore `ok`. No `effect_update_depth` line in the dev server log. |

- perm-question-video ran 8 tests, all passing. The three new ones attach the PNGs `poster-pressed`, `poster-rejected`, `loop` and `loop-pressed` for plan 14's UI review.
- **Delta vs 218-full:** perm-question-video 4 → 8 (+1 from plan 04, +3 from this plan). Every other project +0. The run total rose from 483 to 486.
- **New title pins** (perm-question-video, describe `perm-question-video (playback — unauthenticated)`):
  - `play() blocked by the autoplay policy: the poster shows a labelled play button and nothing is reported`
  - `a non-policy play() rejection shows the play button and is reported`
  - `q3 waiting loop plays muted and hidden from assistive tech; pressing play starts the main video from 0 with sound and removes the loop`
- Existing titles unchanged (`git diff 4e988aaa8 -- tests/tests/specs/perm/perm-question-video.spec.ts | grep "^-.*test('"` prints nothing).
- Coverage: the player's button, loop and rejection handling run only on pages that load a video, and those are perm-question-video's pages, voter and contestant. `Layout.svelte` is unchanged.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `bind:paused` called `play()` at mount, outside the rejection handler**
- **Found during:** Task 2
- **Issue:** Svelte's `bind:paused` runs `media.play()` whenever the bound value is `false` and the element is paused, which happens at mount since `boundPaused` started `false`. It rethrows the rejection, so a refused mount-time play became an unhandled rejection. That broke "every `play()` goes through one handler", and it would have shown up as a stray report in the E2E tests and as an extra main-element `play()` in the "no start under the button" unit rows.
- **Fix:** `boundPaused` starts `true` and is read from the element on `play`, `pause`, `emptied`, `canplay` and `playing`. Nothing writes it back to the element.
- **Commit:** 716ad0d7b

**2. [Rule 1 - Bug] `load()` made its caller's effect loop (`effect_update_depth_exceeded`)**
- **Found during:** Task 3, in the first targeted run
- **Issue:** The voter question layout and the contestant question page call `video.load()` from an `$effect`. `load()` now reads and writes `playback` (dispatch, then the token), which made the effect depend on state that it writes. Every perm-question-video test failed because the question page never painted. The jsdom tests had not caught this because they called `load()` outside any effect.
- **Fix:** the synchronous body of `load()` runs in `untrack()`. A unit row calls `load()` from an `$effect` inside `$effect.root` and asserts that the effect ran once. That row was shown red first.
- **Files modified:** Video.svelte, Video.svelte.test.ts
- **Commit:** 467bce634

**3. [Rule 3 - Blocking] The playback describe is not serial**
- **Found during:** Task 1, in the first red run
- **Issue:** In `mode: 'serial'`, the first red test skipped the other two ("did not run"), so their red could not be shown. A red test would also have hidden its siblings in any later run.
- **Fix:** the describe runs in the default mode, with a one-line comment saying why: each test walks its own page and installs its own stubs. The red run was repeated under `221-10-perm-question-video-red-2`.
- **Commit:** 545e51eef

**4. [Rule 3 - Blocking] The catalog key moved to Task 2**
- **Issue:** `t('components.video.playVideo')` does not typecheck until the key and the regenerated `translationKey.ts` exist, and Task 2's gate is svelte-check.
- **Fix:** the seven catalogs and `translationKey.ts` went into the Task 2 commit. The Paraglide output was recompiled locally; it is gitignored.

**5. [Additive] Small behaviour choices the plan left open**
- An aborted `play()` of the loop (`AbortError`, for example after a navigation pause) is ignored and does not move the phase to `poster`.
- A stale `play()` rejection, from a load that a newer one replaced, does not call `watchdog.setShouldPlay(false)`, so it cannot stop the newer load's watchdog.
- The mount-time `watchdog.setShouldPlay(!!autoPlay)` was removed with the prop: `startMain` sets the flag whenever it calls `play()`.
- `alignment` is a write-only `$bindable` for now (plan 13 reads it). It carries the same `no-useless-assignment` disable as `mode`.
- The Task 2 commit kept the old `autoplay`/`preload="auto"` attributes in an intermediate form so that Task 3 could own them, as the plan splits them.

## TDD Gate Compliance

`test(221-10)` (545e51eef) comes before `feat(221-10)` (716ad0d7b, 139cbc01e). The `fix(221-10)` commit (467bce634) has its own red-then-green unit row. There was no refactor commit.

## Known Stubs

None. `startMode` and `waitingLoop` use their defaults until plan 11 passes the project settings from `Layout`. The plan scopes it that way.

## Threat Flags

None beyond the plan's register. T-221-02: policy rejections and aborts are never reported, and the policy E2E test asserts zero POSTs to `/api/client-error`. T-221-03: media errors go only through `toReportableMediaError`, and the E2E test asserts only `error.type`. T-221-10-01: the phase reaches `playing` only from the resolved promise, or from `paused`/`ended`, and the stubbed rejection leaves the button visible.

## Requirements

VIDEO-05 is ticked in REQUIREMENTS.md, because this plan's success criteria state it is met: a usable play control after any rejection, filtered reporting, and nothing swallowed. VIDEO-02 and VIDEO-04 are not ticked: plans 11 to 14 continue them.

## Self-Check: PASSED

- VideoPlayButton.svelte, VideoPlayButton.type.ts and this SUMMARY exist. Commits 545e51eef, 716ad0d7b, 139cbc01e and 467bce634 are in `git log`.
- `tests/e2e-runs/221-10-perm-question-video-2/wrapper-exit` is 0, and there is no VOID marker. `tests/e2e-runs/221-10-perm-question-video-red-2/wrapper-exit` is 1, with no VOID marker.
