---
phase: 221-video-audit-and-player-rework
plan: 12
subsystem: frontend/video
tags: [video, waiting-loop, a11y, wcag-2.2.2, reduced-motion, save-data, e2e, tdd]
requires:
  - "221-06: videoPlayback.ts (toggleLoop: loop <-> loop-paused, showsLoop)"
  - "221-10: the loop element, loopPausedPreference (sessionStorageState 'video-loopPaused'), walkToQuestion / installPlayStub / mainVideoOf in perm-question-video.spec.ts"
  - "221-11: Layout passes appSettings.video.startMode / waitingLoop to the player"
provides:
  - "VideoLoopToggle.svelte + VideoLoopToggle.type.ts (VideoLoopToggleProps), exported from components/video/index.ts"
  - "Video renders the toggle in the loop phases; toggleLoop() dispatches toggleLoop and writes loopPausedPreference"
  - "components.video.pauseLoop / resumeLoop in seven catalogs"
  - "load() applies the showCaptions it is given while the voter has made no caption choice"
  - "E2E: perm-question-video describes 'waiting loop', 'waiting loop off' and 'waiting loop on a phone' (five tests)"
affects: ["221-14 (UI review of the loop-paused, reduced-motion-poster, save-data-poster, waiting-loop-off and phone-loop-rejected PNGs)", "221-15 (phase full-suite run: perm-question-video 14)"]
tech-stack:
  added: []
  patterns:
    - "a control inside the Layout's video container is focused only after toBeInViewport: until load() settles the container is collapsed and inert, and its clipped children still pass toBeVisible"
    - "a keyboard step after a navigation first waits for the root layout's focus reset (data-focus-on-nav or h1), as a11y-smoke does"
key-files:
  created:
    - apps/frontend/src/lib/components/video/VideoLoopToggle.svelte
    - apps/frontend/src/lib/components/video/VideoLoopToggle.type.ts
    - apps/frontend/src/lib/components/video/VideoLoopToggle.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/src/lib/components/video/index.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "VideoLoopToggleProps is Omit<ButtonProps, 'text' | 'icon' | 'variant' | 'color' | 'onclick'> & { paused; onToggle }, not SvelteHTMLElements['button']: the toggle renders the shared icon Button, whose attribute type rejects a <button> attribute spread"
  - "The toggle names the action it performs (pauseLoop while the loop plays, resumeLoop while it is paused), as the caption toggle does"
  - "load() recomputes textTracksHidden from the showCaptions it is given only while videoPreferences.textTracksHidden is undefined; a voter's choice still wins"
metrics:
  duration: "~125 min (about 100 of them in six E2E runs)"
  completed: 2026-12-13
  tasks: 3
  files: 17
---

# Phase 221 Plan 12: The waiting loop's pause toggle and the loop gates Summary

The waiting loop now has its own pause control (WCAG 2.2.2). `VideoLoopToggle` is a labelled icon `Button` in the loop's bottom-left corner, with a translucent black background and a visible white focus ring. Keyboard users can reach it, and it is separate from the central play button. While the loop plays it reads "Pause background video"; while the loop is paused it reads "Play background video". Pressing it dispatches `toggleLoop` and writes `loopPausedPreference`. That preference lives in `sessionStorage`, so every later loop in the tab, and the same page after a reload, starts `loop-paused`. The toggle renders only in the `loop` and `loop-paused` phases, and never over the transcript. Five new E2E tests prove the toggle by keyboard and across a reload, and every gate that replaces or removes the loop:
- reduced motion
- data saving (with `preload="none"` on the main video)
- the project's `video.waitingLoop: false`
- a refused loop `play()` in phone emulation, where pressing play then starts the main video with sound

This plan also closes a defect the caller assigned: `load()` ignored the `showCaptions` it was given. The caption state was set once at mount, so the Layout's player, mounted empty, kept captions on even when the loaded content said `showCaptions: false`. Audit row A5 is closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Failing E2E and unit tests for the toggle, the gates and load()'s showCaptions | 13e0c8419 | perm-question-video.spec.ts, Video.svelte.test.ts, VideoLoopToggle.svelte.test.ts |
| 2 (GREEN) | VideoLoopToggle, its wiring, catalog keys, audit row A5 | 392cd3dc9 | VideoLoopToggle.svelte/.type.ts, Video.svelte, index.ts, 7 × components.json, translationKey.ts, 221-AUDIT.md |
| 2 (fix) | load() applies the showCaptions it is given | c54b6a671 | Video.svelte |
| 3 (test fix) | Let the post-navigation focus reset settle before focusing the toggle | c7ba6ec5b | perm-question-video.spec.ts |
| 3 (test fix) | Wait for the open player before focusing its toggle or capturing it | 5bf7d455c | perm-question-video.spec.ts |

## Verification

### Unit

- **RED** (13e0c8419 against the 221-11 shell):
  - `VideoLoopToggle.svelte.test.ts`: all 4 rows failed (`Component is not a function`: the barrel had no `VideoLoopToggle`).
  - `Video.svelte.test.ts`: 55 tests, 4 failed. These were the three toggle rows that need a toggle to click ("pauses the loop, remembers the choice…", "resumes the loop…", "starts the next looped video paused…") and "applies showCaptions given to load() when the voter has not chosen" (the track stayed `showing`).
  - Four new rows passed red, as expected. The three "is absent over the poster / while starting / while playing" rows hold when no toggle exists, and "keeps the voter's caption choice over showCaptions given to load()" pins behaviour that already held and must survive the fix.
- **GREEN** (392cd3dc9 + c54b6a671): `test:unit src/lib/components/video src/lib/i18n src/lib/layouts/main` ran 19 files, 3432 tests, all passed. `src/lib/components/video` alone: 7 files, 307 passed.
- **Final gates** (after c54b6a671; the later commits touch only the spec):
  - `yarn test:unit` exit 0 on the first run. Frontend: 12586 passed, 33 skipped. Dev-seed: 77 files passed. The "ESM Build failed" lines under app-shared are the expected output of its `tsup.config.test.ts` negative rows.
  - `yarn lint:check` exit 0.
  - `yarn format:check` exit 0.
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn typecheck:tests` exit 0.
  - `yarn assert:comment-hygiene`: 0 violations.
  - `yarn assert:i18n-catalog-namespaces`: 0 violations.
- **Acceptance greps:**
  - `"pauseLoop"` or `"resumeLoop"`: 2 in each of the 7 catalogs.
  - `VideoLoopToggle` in index.ts: 2.
  - `tabindex="-1"` or `aria-hidden` in VideoLoopToggle.svelte: 0.
  - `userActivation` in the spec: 0.

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-12-perm-question-video-red` | `0af65393f` + the tests as committed in 13e0c8419 | 1 | **Red:** 491 passed, 1 failed. The toggle test failed: `en/components.json holds no message video.pauseLoop`, because neither the key nor the toggle existed. The 9 existing tests passed. The 4 gate tests passed red-first (see below). No VOID marker. |
| `tests/e2e-runs/221-12-perm-question-video` | `c54b6a671` (last code commit) | 1 | 491 passed, 1 failed: the toggle test. After `focus()` + Enter the loop did not pause. The trace showed focus on the question heading and the player's container still `inert`. Diagnosed in Deviations 3 and 4. No VOID marker. |
| `tests/e2e-runs/221-12-perm-question-video-2` | `c7ba6ec5b` | 1 | 491 passed, 1 failed: the same test, now at the new `toBeFocused()` guard ("inactive" for 5 s). The snapshot showed the Layout's video container with `!max-h-[0]` and `inert`. No VOID marker. |
| `tests/e2e-runs/221-12-perm-question-video-3` | `5bf7d455c` | 0 | **Green: 492 passed**, 0 failed, 0 flaky, 0 did not run. perm-question-video: 14 passed. Restore ok. No VOID marker. No `effect_update_depth` line in the dev server log. |
| `tests/e2e-runs/221-12-voter-journey` | `5bf7d455c` | 0 | **Green:** 5 passed, 3 of them voter-journey. Restore ok. No VOID marker. |
| `tests/e2e-runs/221-12-voter-journey-mobile` | `5bf7d455c` | 0 | **Green:** 3 passed, 1 of them voter-journey-mobile. Restore ok. No VOID marker. |
| `tests/e2e-runs/221-12-a11y-smoke` | `5bf7d455c` | 0 | **Green:** 26 passed, 24 of them a11y-smoke. Restore ok. No VOID marker. |

- **The red run's gate tests**, each passing red-first and none weakened to fail:
  - `reduced motion: …`: passed. Plan 10 delivered the behaviour (`readLoopEnvironment` → `loopEnvironmentAllowed` → `poster`). This plan adds its browser evidence, including the in-page control `matchMedia('(prefers-reduced-motion: reduce)').matches === true`.
  - `data saving: …`: passed. Plan 10 delivered the `saveData` gate and `preload="none"`. This plan adds the evidence, with the in-page control `navigator.connection.saveData === true`.
  - `waitingLoop off: …`: passed. Plan 10's `waitingLoop` prop, reached through plan 11's Layout wiring, delivered it. This plan adds the evidence that the kill switch works end to end from `app_settings`.
  - `phone: …`: passed. Plan 10's `onLoopRejected` → `loopRejected` → `poster` delivered it. This plan adds the evidence in phone emulation, with the control that the first `play()` on the page, the loop's, was refused.
- **Deltas vs 218-full:**
  - perm-question-video 4 → 14: +1 from plan 04, +3 from plan 10, +1 from plan 11, +5 from this plan.
  - voter-journey 3 → 3, voter-journey-mobile 1 → 1, a11y-smoke 24 → 24: +0 each.
  - The targeted perm-question-video run total rose from 487 (221-11) to 492.
- **New title pins** (perm-question-video):
  - describe `perm-question-video (waiting loop — unauthenticated)`:
    - `the waiting loop's pause toggle works by keyboard and stays paused after a reload`
    - `reduced motion: the poster and play button show instead of the waiting loop`
    - `data saving: the poster and play button show instead of the waiting loop`
  - describe `perm-question-video (waiting loop off — unauthenticated)`:
    - `waitingLoop off: q3 has no loop and starts like a video without one`
  - describe `perm-question-video (waiting loop on a phone — unauthenticated)`:
    - `phone: a rejected waiting loop falls back to the poster and play button`
- The 9 existing titles are unchanged: `git diff 0af65393f -- tests/tests/specs/perm/perm-question-video.spec.ts | grep "^-.*test('"` prints nothing.
- **Coverage:** the toggle and the gates run only on pages that load a video, which are perm-question-video's. `Video.svelte` is mounted, hidden, by `Layout` on every page, and `load()` changed, so voter-journey, voter-journey-mobile and a11y-smoke were run too, as in plan 11. They are green with unchanged counts.
- **PNGs for plan 14's UI review:** `loop-paused` (after the reload), `reduced-motion-poster`, `save-data-poster`, `waiting-loop-off` and `phone-loop-rejected`. Each is taken once the player is in the viewport.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, assigned by the caller] `load()` ignored the `showCaptions` it was given**
- **Found during:** assigned with the plan ("closes the issue that `showCaptions={false}` is ignored on first load").
- **Issue:** `textTracksHidden` was set once at mount from the `showCaptions` prop. `Layout` mounts the player without content, so the prop was its default `true`. A later `load({ …, showCaptions: false })` wrote the prop, but captions stayed on: the track was restored to `showing` after the reload, and `<track default>` stayed.
- **Fix:** after `load()` assigns the props, it sets `textTracksHidden = !showCaptions` while `videoPreferences.current.textTracksHidden` is `undefined`, and only then reads `tracksShown`. The voter's own choice still wins, and a unit row pins that. This runs inside the existing `untrack()`, so it adds no dependency to the caller's effect.
- **Files modified:** Video.svelte (and its docblock sentence on preferences)
- **Commit:** c54b6a671 (red row in 13e0c8419)
- `showTranscript` has the same at-mount-only shape. It is not part of the assigned issue and is logged in `deferred-items.md`.

**2. [Rule 3 - Blocking] `VideoLoopToggleProps` is not `SvelteHTMLElements['button'] & …`**
- **Issue:** the plan's contract spread `<button>` attributes into the shared `Button`. svelte-check rejected it ("union type that is too complex", and `ClipboardEventHandler<HTMLButtonElement>` is not assignable to `ClipboardEventHandler<HTMLElement>`).
- **Fix:** `Omit<ButtonProps, 'text' | 'icon' | 'variant' | 'color' | 'onclick'> & { paused: boolean; onToggle: () => void }`, documented in TSDoc and in the `@component` docstring.
- **Commit:** 392cd3dc9

**3. [Rule 1 - Bug in the new test] The post-navigation focus reset took focus from the toggle**
- **Found during:** Task 3, first targeted run.
- **Issue:** the root layout moves focus to `[data-focus-on-nav]` or the first `<h1>` in a `requestAnimationFrame` callback after navigation. In the trace the question heading had the focus ring after the test's `focus()`, so Enter went to the heading.
- **Fix:** a module-scope helper, `focusAfterNavigationFocus`, polls `document.activeElement` for the navigation target, as a11y-smoke does. It then focuses the toggle and asserts `toBeFocused()` before the key press.
- **Commit:** c7ba6ec5b

**4. [Rule 1 - Bug in the new test] The player's container was still collapsed and `inert` when the test focused the toggle**
- **Found during:** Task 3, second targeted run (`toBeFocused()` read "inactive").
- **Issue:** `Layout` keeps the video container at `!max-h-[0]` with `inert={!video.show}` until the question's `load()` settles, 225 ms after a navigation that also carries a View Transition. That was about 500 ms after the q2→q3 click on this host. `focus()` on an element inside an inert container does nothing. The toggle, the loop and the play button still pass `toBeVisible()`, because they are only clipped by the container's overflow.
- **Fix:** the helper first asserts `toBeInViewport()` on the toggle, which accounts for the ancestor clipping. `attachPlayer` asserts the same on the player root before each screenshot, so every new test proves the player was actually open in the state it captures. Nothing was weakened: each assertion of the test is unchanged and two new ones were added.
- **Commit:** 5bf7d455c

### Choices the plan left open

- **`walkToQuestion` takes `{ awaitConsentClosed }`.** On the phone, the data consent popup is a full-width modal, and the walk's dispatched click bypasses actionability. The option waits for the dialog to close, as the existing mobile smoke test does. The conditional sits in the module-scope helper, not in a test body.
- **The toggle test's PNG is taken in the paused state after the reload**, before Space resumes the loop. That is the state its name describes.
- **The gate tests also assert `video.loopToggle` has count 0** under reduced motion and data saving, and the waitingLoop-off test asserts the play button has count 0 once the main video plays.
- **Catalog wording:** en "Pause background video" / "Play background video". The other six locales follow each catalog's `pause`/`playVideo` phrasing (fi "Tauota taustavideo" / "Toista taustavideo", sv "Pausa bakgrundsvideon" / "Spela upp bakgrundsvideon", da, et, fr with the catalog's typographic apostrophe, lb).

## Deferred Issues

Both are logged in `deferred-items.md`:
- `showTranscript` passed to `load()` has the same at-mount-only defect that `showCaptions` had.
- `createVideoReader().expectVideo(true)` asserts `toBeVisible()`, which also passes while the Layout keeps the player collapsed and inert. The visibility matrix therefore cannot tell an open player from a collapsed one.

## TDD Gate Compliance

`test(221-12)` (13e0c8419) comes before `feat(221-12)` (392cd3dc9) and `fix(221-12)` (c54b6a671). The two later `test(221-12)` commits (c7ba6ec5b, 5bf7d455c) fix races in the new E2E test, each diagnosed from a red targeted run. There was no refactor commit.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- T-221-12-01: `video-loopPaused` is a boolean behind the versioned `sessionStorageState` helper. A tampered value can only pause or resume a decorative loop.
- T-221-02: a loop rejection by policy is debug-logged only, and the phone test asserts nothing beyond the fallback. Other rejections go through the capped relay (plan 10 wiring, unchanged).

## Requirements

VIDEO-04 is ticked in REQUIREMENTS.md, because this plan's success criteria are met:
- the loop plays
- it can be paused by keyboard, and the choice persists for the session
- it gives way to the poster under reduced motion, data saving and rejection
- the kill switch removes it

The CI-only WebKit project (plan 14) and the phase's full-suite run (plan 15) add further evidence. They change no part of the requirement's behaviour.

## Self-Check: PASSED

- `VideoLoopToggle.svelte`, `VideoLoopToggle.type.ts`, `VideoLoopToggle.svelte.test.ts` and this SUMMARY exist.
- Commits 13e0c8419, 392cd3dc9, c54b6a671, c7ba6ec5b and 5bf7d455c are in `git log`.
- `wrapper-exit` is 0, with no VOID marker, in `tests/e2e-runs/221-12-perm-question-video-3` and in `221-12-{voter-journey,voter-journey-mobile,a11y-smoke}`.
- `tests/e2e-runs/221-12-perm-question-video-red/wrapper-exit` is 1, with no VOID marker.
