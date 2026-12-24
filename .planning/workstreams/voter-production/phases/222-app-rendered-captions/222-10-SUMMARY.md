---
phase: 222-app-rendered-captions
plan: 10
subsystem: frontend-video, modal, e2e
tags: [video, captions, preferences, playback-rate, prefers-contrast, modal-focus, accessibility, VIDEO-07, VIDEO-08, D-05, D-06, D-20]
requires:
  - 222-08 the player's caption overlay
  - 222-09 videoViewerPreferences (read/write through the sanitiser) and the VideoSettings dialog
provides:
  - "`settings` VideoControl and the `video-settings-button` (after the caption button) with `onSettings`"
  - Video.svelte mounts VideoSettings once, outside the clipped box; the overlay draws with the stored preferences and `prefersMoreContrast` from `new MediaQuery('(prefers-contrast: more)')`
  - applyPlaybackRate() sets `defaultPlaybackRate` and `playbackRate` of the main video after every load, on loadedmetadata and on change; never the loop
  - ModalContainer keeps a focus the user moved inside the dialog before its delayed initial focus
  - fixtures main-16x9-8s.webm/.mp4 and eight-cues.vtt; serveVideoMedia `captionOverrides`; testIds videoSettingsButton/videoSettings
affects: [222-11 fullscreen button joins the same control row, 222-12 walk specs, 222-14 component docs regeneration]
tech-stack:
  added: []
  patterns: [MediaQuery from svelte/reactivity guarded by `typeof matchMedia === 'function'` for jsdom, rate applied after media load() because load() resets playbackRate to defaultPlaybackRate]
key-files:
  created:
    - tests/tests/fixtures/media/main-16x9-8s.webm
    - tests/tests/fixtures/media/main-16x9-8s.mp4
    - tests/tests/fixtures/media/eight-cues.vtt
    - apps/frontend/src/lib/components/video/VideoControls.svelte.test.ts
  modified:
    - tests/tests/fixtures/media/README.md
    - tests/tests/fixtures/shared/video.fixture.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/utils/testIds.ts
    - apps/frontend/src/lib/components/video/Video.type.ts
    - apps/frontend/src/lib/components/video/VideoControls.svelte
    - apps/frontend/src/lib/components/video/VideoControls.type.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/src/lib/components/modal/ModalContainer.svelte
    - apps/frontend/src/lib/components/modal/ModalContainer.svelte.test.ts
key-decisions:
  - "The WebM 8 s clip is encoded at 40 kb/s (36 KB): the recipe's 100 kb/s gave 60 179 bytes, over the 60 KB budget"
  - "The new describe is not `serial`: each test walks its own fresh page, so the tests share no stored preferences and one failure skips no other (the file's pattern for independent slices)"
  - "ModalContainer's delayed initial focus (DELAY.sm, 225 ms) now leaves alone a focus the user already moved inside the dialog; it pulled the keyboard user's focus back to the first radio and swallowed an arrow key"
  - "`MediaQuery` is constructed only where `matchMedia` exists, so the player still mounts under jsdom; the test `matchMedia` stubs now carry `addEventListener`/`removeEventListener`"
metrics:
  duration: about 4 h, mostly five targeted E2E runs (37-56 min each)
  completed: 2026-12-16
  tasks: 3
  files: 15
---

# Phase 222 Plan 10: Caption settings and playback speed in the player Summary

A settings button in the video controls now opens the plan-09 dialog; the chosen caption size, colour and background redraw the captions at once and, with the playback speed, persist on the device, the speed reaching the main video after every load (also the next question's) but never the waiting loop, and `prefers-contrast: more` forcing a solid caption background. Five new E2E tests prove it in the browser, including cue sync at 2x on a new 8 s clip with one cue per second.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Fixtures, five E2E tests, unit tests for the button and the wiring | 335a39950 |
| 2 GREEN | Settings button, stored style and speed, prefers-contrast in the player | 39381a10c |
| 3 RED (deviation) | Modal initial-focus unit test | eb1661e87 |
| 3 GREEN (deviation) | ModalContainer keeps a focus the user moved | 989fac372 |
| 3 | Gates and targeted runs | (runs only) |

## Verification

- Fixtures: `main-16x9-8s.webm` 35 958 B, `main-16x9-8s.mp4` 19 421 B (both under 61 440); `eight-cues.vtt` cues `00:0N.000 --> 00:0(N+1).000` / `Cue N+1`.
- RED unit at 335a39950: VideoControls 3 of 4 failed (no button; the hide case passed vacuously), Video 5 of 6 new failed (the contrast case passed against the default translucent background).
- RED E2E `tests/e2e-runs/222-10-perm-question-video-red` (head 6adf008cd plus the uncommitted Task 1 tree): wrapper exit 1, no VOID marker, 544 passed / 5 failed; perm-question-video 24 passed, 5 failed, exactly the five new tests, each at `toBeInViewport` on `video-settings-button`.
- GREEN unit: `src/lib/components/video` 21 files 526 passed; `src/lib/components` 78 files 1263 passed after the modal fix; `yarn test:unit` 27/27 tasks (twice, after 39381a10c and after 989fac372).
- `yarn workspace @openvaa/frontend check` 0 errors 0 warnings; lint chain (turbo lint without `@openvaa/supabase`, then the rest of `lint:check`) exit 0; `@openvaa/supabase` typecheck with DENO_CERT exit 0; `yarn assert:comment-hygiene` 0 violations; `yarn typecheck:tests` and `eslint tests/tests` clean.
- Gates: `git diff --quiet abdeedc1a -- apps/frontend/src/lib/analytics/events.schema.ts` exit 0; `captionSize|captionColour|playbackRate` count 0 in events.schema.ts and useVideoTracking.svelte.ts; `video-settings-button` count 1 in VideoControls.svelte.
- E2E `tests/e2e-runs/222-10-perm-question-video` at 39381a10c: exit 0, no VOID, 549 passed; perm-question-video 29.
- E2E `tests/e2e-runs/222-10-voter-prefs-tracking` at 39381a10c: exit 1, no VOID, 555 passed / 1 failed / 364 did not run. The failure was the new keyboard dialog test: the background radio's ArrowDown landed 240 ms after opening, inside ModalContainer's 225 ms delayed initial focus, which moved focus back to the first radio. Fixed at its cause (989fac372), not by a wait in the test.
- E2E `tests/e2e-runs/222-10-voter-prefs-tracking-2` at 989fac372: exit 0, no VOID, 920 passed, 0 failed, 0 flaky, 0 did not run, 124 projects; voter-prefs-tracking 26, perm-question-video 29. ModalContainer serves every modal, and this run's 124 projects cover nearly the whole suite.
- E2E `tests/e2e-runs/222-10-perm-question-video-2` at 989fac372: exit 0, no VOID, 549 passed, 0 failed, 0 flaky, 0 did not run, 103 projects; perm-question-video 29.
- Deltas against `220-full-3`: perm-question-video 24 -> 29 (+5; cumulative phase +11), voter-prefs-tracking 26 -> 26 (0). New title pins (perm-question-video, describe `perm-question-video (caption settings — unauthenticated)`):
  - `the settings dialog opens from the controls by keyboard, applies size, colour and background at once and returns focus`
  - `caption style and speed are still applied after a reload and on the next video`
  - `at 2× the drawn caption matches the cue at the video's current time`
  - `prefers-contrast more: the caption background is solid whatever the stored choice`
  - `axe finds no violations with captions showing and with the settings dialog open`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The modal's delayed initial focus stole a focus the user had moved**
- **Found during:** Task 3 (targeted run 222-10-voter-prefs-tracking)
- **Issue:** `ModalContainer.handleOpen` focuses the first focusable descendant 225 ms after `showModal()`, whatever the user did meanwhile; a fast keyboard user's focus went back to the first radio and the next arrow key changed the wrong group.
- **Fix:** the timer skips when focus has moved since `showModal()` to an element inside the dialog other than the dialog itself; docstring updated. Red unit test first.
- **Files modified:** ModalContainer.svelte, ModalContainer.svelte.test.ts
- **Commits:** eb1661e87, 989fac372

**2. [Rule 3 - Blocking] `MediaQuery` under jsdom**
- `new MediaQuery()` calls `window.matchMedia` in its constructor, which jsdom lacks; the player constructs it only where `matchMedia` exists, and the test stubs of `matchMedia` gained the listener methods `MediaQuery` subscribes with. The player's settings-dialog unit test polyfills `<dialog>` as the dialog's own tests do. (39381a10c)

**3. [Rule 3 - Blocking] testIds entries** `videoSettingsButton` and `videoSettings` added to `tests/tests/utils/testIds.ts` (not in the plan's file list) so the spec stays testid-anchored. (335a39950)

**4. Plan detail** WebM clip at 40 kb/s instead of the recipe's 100 kb/s (size budget); the new describe is not `serial` (see key decisions).

## Known gaps

- The generated component docs pages for Video, VideoControls and ModalContainer under `apps/docs/.../generated/components/` are stale (Video's since 222-08); plan 222-14 regenerates the component docs.
- WebKit behaviour of the five new tests is proven only by the CI `webkit-video` job (plan 222-11's early evidence run).

## Requirement status

VIDEO-07 and VIDEO-08 stay Pending: plans 222-11, 222-14 and 222-16 still carry them.

## TDD Gate Compliance

RED `test(222-10)` 335a39950 precedes GREEN `feat(222-10)` 39381a10c; RED eb1661e87 precedes `fix(222-10)` 989fac372.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-222-02 and T-222-16: the rate and styles come only from `readVideoViewerPreferences()` (sanitised, `PLAYBACK_RATES` allowlist 0.25-2). T-222-10: `events.schema.ts` unchanged (diff gate) and no preference read in `useVideoTracking`.

## Self-Check: PASSED
