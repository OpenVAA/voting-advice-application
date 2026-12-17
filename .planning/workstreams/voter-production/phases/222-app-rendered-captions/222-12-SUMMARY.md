---
phase: 222-app-rendered-captions
plan: 12
subsystem: frontend-video, e2e
tags: [video, seek-slider, keyboard, touch, reflow, accessibility, VIDEO-08, D-12, D-13, A14]
requires:
  - 222-11 the fullscreen button in the controls row and `pressNext` in the spec
provides:
  - "VideoControls seek slider: `<input type=\"range\" data-testid=\"video-seek\">`, arrows 5 s, Page keys 10 % of the duration, Home/End, drag and tap, `aria-valuetext` `components.video.progressValue` in m:ss, disabled until the duration is known; `onSeek`"
  - "`Video.seek(time)`: clamps to [0, duration], keeps the paused state (exported, in the docstring's bindable functions)"
  - "The player's `playing` state works: the play/pause button is named Pause while the video plays and pauses it, and a side tap zone jumps by cue"
  - "Controls row fits a 320 px player: the controls are a size container, buttons 2.25rem below 30rem"
  - "serveVideoMedia answers clip requests with byte ranges (Accept-Ranges, 206), so fixture media is seekable"
  - "222-WALK.md with the Keyboard and Touch tables filled; macOS VoiceOver and iPhone sections left for plan 222-15"
affects: [222-13 VoiceOver spec walks the slider, 222-14 component docs regeneration and the A14 audit row, 222-15 device walk, 222-16 full run and CI webkit-video]
tech-stack:
  added: []
  patterns: [reactive reads before a non-reactive element ref inside a $derived, Tailwind container query on the controls overlay, range-aware route.fulfill for media fixtures]
key-files:
  created:
    - .planning/workstreams/voter-production/phases/222-app-rendered-captions/222-WALK.md
    - .planning/workstreams/voter-production/phases/222-app-rendered-captions/deferred-items.md
  modified:
    - apps/frontend/src/lib/components/video/VideoControls.svelte
    - apps/frontend/src/lib/components/video/VideoControls.type.ts
    - apps/frontend/src/lib/components/video/VideoControls.svelte.test.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/shared/video.fixture.ts
key-decisions:
  - "`playing` reads `currentTime` and `boundPaused` before the non-reactive `video` element: read first, the element short-circuited the derived's first evaluation (before bind:this) and left it with no dependencies, false for good"
  - "Fixture clips are served with byte ranges: Chromium keeps `seekable` at [0, 0] for a plain 200, so every seek to a later time landed at 0"
  - "Below a 30rem player the control buttons are 2.25rem (above the 24 px WCAG 2.5.8 minimum) instead of the 2.75rem touch size, so eight fit at 320 px"
  - "The slider's keys clamp to the video in VideoControls and again in Video.seek; ArrowUp/ArrowDown act as ArrowRight/ArrowLeft"
metrics:
  duration: about 3 h 20 min, mostly six targeted E2E runs (32-34 min each)
  completed: 2026-12-17
  tasks: 3
  files: 18
---

# Phase 222 Plan 12: Seek slider and the keyboard and touch walk Summary

The progress bar is now a seekable slider (keys, drag, tap, spoken `0:00 of 0:08`), and four new E2E tests walk the player by keyboard, by touch on a phone and at 320 px. The walk found that the play/pause button never knew the video was playing (named Play over a playing video, never pausing, side taps toggling play instead of jumping), that the controls row ran off a 320 px screen, and that the test fixture's media could not be seeked; each is fixed at its cause.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Four E2E walk tests, slider and seek unit tests, 222-WALK.md with the red run's findings | f656c788e |
| 2 RED (finding K1/T2) | Unit tests for the controls' play state while the video plays | a74accfd0 |
| 2 GREEN (finding K1/T2) | `playing` reads its reactive inputs first | 15fda0ff9 |
| 2 (K2) | Seekable progress slider, `Video.seek`, `progressValue` in 7 locales | f3aeeb40c |
| 2 (T1) | Controls row fits a 320 px player | 395b3ca99 |
| 2 (fix) | Slider and narrow buttons on the app's spacing scale; caption clears the row | a0db7d03b |
| 3 (K3) | serveVideoMedia serves byte ranges | 309d3b4a4 |
| 3 | Gates and targeted runs | (runs only) |

## Verification

- RED unit (before f656c788e): VideoControls 17 of the new slider cases and Video 5 new cases (slider label, `seek` clamping, slider-to-seek) failed, all for the missing slider; K1 unit tests (a74accfd0) failed 2 of 2 (no button named `components.video.pause`; a side tap moved nothing) and passed with the fix.
- RED E2E `tests/e2e-runs/222-12-perm-question-video-red` (head 532b5f947 plus the uncommitted Task 1 tree, committed as f656c788e): exit 1, no VOID, 552 passed / 4 failed, exactly the four new tests:
  - slider test and Tab test: no button named "Pause" within 15 s (finding K1; the trace shows the play icon over a playing video);
  - 320 px test: `video-fullscreen-button` viewport ratio 0 (finding T1);
  - phone touch test: the right-zone tap made no seek (finding T2, the cause of K1).
- Temporary break for the Tab test, which failed red before its order assertion: `tabindex={-1}` on the mute button, run `tests/e2e-runs/222-12-perm-question-video-red-tab` at 309d3b4a4 plus the break: exit 1, no VOID, 555 passed / 1 failed, the Tab test at `expect(focused).toEqual(names)` with "Mute" missing from the focused sequence. Reverted with `git checkout -- apps/frontend/src/lib/components/video/VideoControls.svelte`; `git status --short apps` clean afterwards. The 320 px test failed red on its intended condition (a control off screen), so no `-red-320` break was needed.
- `tests/e2e-runs/222-12-perm-question-video` (head a0db7d03b): exit 1, no VOID, 401 passed / 1 failed / 154 did not run. The failure was in `admin-account-flows` (a dependency project): an `account-access` request lost to a retiring edge-runtime worker (`WorkerAlreadyRetired` in `idp-functions.log`); nothing in this plan touches that path. Logged as deferred item 1 in `deferred-items.md`.
- `tests/e2e-runs/222-12-perm-question-video-2` (same head a0db7d03b): exit 1, no VOID, 554 passed / 2 failed: the slider test (End left `currentTime` at 0) and the phone touch test (the forward tap seeked to 0). A standalone Chromium probe showed the cause in the fixture, not the player: a clip fulfilled as a plain 200 has `seekable` [0, 0] and every seek lands at 0; with byte ranges `seekable` is [0, 8.008] and seeks are exact (finding K3, fixed by 309d3b4a4). admin-account-flows passed in this run.
- GREEN E2E `tests/e2e-runs/222-12-perm-question-video-3` at 309d3b4a4 (the last code commit): exit 0, no VOID, 556 passed, 0 failed, 0 flaky, 0 did not run.
- Unit: `src/lib/components/video` and `src/lib/i18n` 31 files 3993 passed; `yarn test:unit` 27/27 tasks.
- `yarn workspace @openvaa/frontend check` 0 errors 0 warnings; lint chain (turbo lint without `@openvaa/supabase`, the `@openvaa/supabase` typecheck with DENO_CERT, then the rest of `lint:check`) exit 0; `yarn assert:i18n-catalog-namespaces` 0 violations; `yarn assert:comment-hygiene` 0 violations; `yarn typecheck:tests` and eslint on the spec, fixture and testIds clean; `grep -n 'role="progressbar"' VideoControls.svelte` finds nothing.
- Deltas against `220-full-3`: perm-question-video 32 -> 36 (+4; cumulative phase +18, `npx playwright test --list --project perm-question-video` lists 36). The plan's 31 -> 35 / +17 predates 222-11's extra walk test. No other project changed (closure 552 -> 556). New title pins, describe `perm-question-video (keyboard and touch walk — unauthenticated)`:
  - `the seek slider moves the video by arrow, page, Home and End keys and speaks its value`
  - `keyboard: Tab reaches every video control and the seek slider in order, none skipped`
  - `320 px: every video control is reachable without horizontal scrolling`
  - `phone touch: the settings, an option and the tap zones respond, and the caption layer does not block the taps` (inside the nested describe `on a phone`)
- Rewritten tests: no E2E test asserted `role="progressbar"`; one unit test was rewritten, `labels the progress bar as video progress, with no NaN or infinite maximum` -> `labels the seek slider as video progress, with no NaN or infinite maximum`.
- A14: the slider remainder is closed (focusable, seekable, spoken value, disabled until the duration is known); the audit table row is closed in plan 222-14.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The player never knew the video was playing (K1, T2)**
- **Found during:** Task 1 red run
- **Issue:** `playing = $derived(!!video && currentTime > 0 && …)` was first evaluated before `bind:this` set the non-reactive `video`; the short-circuit left the derived with no dependencies, so it stayed false. The play/pause button read Play over a playing video and its press resumed instead of pausing; a side tap toggled play instead of jumping.
- **Fix:** the reactive reads come first. Red unit tests first.
- **Commits:** a74accfd0, 15fda0ff9

**2. [Rule 1 - Bug] Controls row wider than a 320 px player (T1)**
- **Fix:** the controls overlay is a size container; in a player narrower than 30rem the buttons are 2.25rem. (395b3ca99, a0db7d03b)

**3. [Rule 1 - Bug] Utilities off the app's spacing scale**
- **Issue:** the app's numeric spacing tokens are pixels (`--spacing-6` is 0.375rem) and `min-w-9` does not exist, so the first slider was 6 px tall and the narrow-button rule did nothing; the taller slider also pushed the button row into the bottom caption.
- **Fix:** `h-24` hit area, `2.25rem` arbitrary sizes, the row's bottom padding dropped so the caption clears the buttons. (a0db7d03b)

**4. [Rule 3 - Blocking] Fixture media could not be seeked (K3)**
- **Issue:** `serveVideoMedia` fulfilled clips as a plain 200, which the 221-04 decision found enough to load media; Chromium then keeps `seekable` at [0, 0], so the slider and the side taps seeked to 0.
- **Fix:** clip requests get `Accept-Ranges: bytes` and 206 slices for `Range` requests (416 for a range outside the file). (309d3b4a4)

**5. Plan detail**
- `testIds.shared.videoSeek` added to `tests/tests/utils/testIds.ts` (not in the plan's file list) so the spec stays testid-anchored.
- The touch test sits in a nested `on a phone` describe for `test.use(phoneUse(COMMON_PHONE))`; the 320 px test sets its viewport with `setViewportSize`.
- The Tab and slider tests pause through the controls' own pause button by keyboard (`pauseFromControls`), never `element.pause()`, because the player's watchdog treats an outside pause as a stall.
- A stray two-line comment left above the fullscreen helpers in the spec was removed.

### Deferred

- `deferred-items.md` item 1: an `account-access` request lost to a retiring edge-runtime worker failed `admin-account-flows` once (run 222-12-perm-question-video). Under the E2E hard rule it is a defect to fix, but its fix is in the edge runtime's worker lifecycle or the frontend's handling of a refused request, outside this plan; the operator decides (Rule 4).

## Known gaps

- WebKit behaviour of the four new tests and of the range-serving fixture is proven only by the CI `webkit-video` job, at plan 222-16 (no early CI run in this plan).
- The generated component docs for Video and VideoControls are stale; plan 222-14 regenerates them.

## Requirement status

VIDEO-08 stays Pending: plans 222-13, 222-14, 222-15 and 222-16 still carry it.

## TDD Gate Compliance

RED `test(222-12)` f656c788e precedes GREEN `feat(222-12)` f3aeeb40c; RED a74accfd0 precedes `fix(222-12)` 15fda0ff9.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-222-19: `Video.seek` clamps to [0, duration] (unit tests for both bounds) and the slider clamps its key targets. T-222-20: the slider is disabled while the duration is NaN, Infinity or 0 (unit test).

## Self-Check: PASSED
