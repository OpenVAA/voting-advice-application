---
phase: 221-video-audit-and-player-rework
plan: 11
subsystem: frontend/video
tags: [video, settings, layout, a11y, reduced-motion, e2e, tdd]
requires:
  - "221-02: video.startMode / video.waitingLoop in the dynamic settings and the strict stored-settings schema"
  - "221-08: VideoErrorWatchdog (status 'error', dismissError)"
  - "221-10: Video props startMode / waitingLoop, VideoPlayButton, walkToQuestion / mainVideoOf / playsWithSound in perm-question-video.spec.ts"
provides:
  - "Layout passes appCtx.appSettings.video.startMode and .waitingLoop to the player it mounts"
  - "The load-error panel: role=status without aria-live, an icon Button close control named common.close, a 150 ms fade that is 0 ms under reduced motion"
  - "E2E: perm-question-video (click start mode — unauthenticated)"
affects: ["221-12 (the loop pause toggle and the loop gate E2E read the same settings path)", "221-14 (UI review of the click-mode-poster PNG)"]
tech-stack:
  added: []
  patterns:
    - "a reactive context accessor read in markup through a non-destructured context handle (appCtx.appSettings.video.*)"
    - "a Svelte transition whose duration is computed from prefersReducedMotion() at transition time"
    - "unit tests of Svelte transitions in jsdom through a timer-driven Element.prototype.animate stub"
key-files:
  created:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/deferred-items.md
  modified:
    - apps/frontend/src/lib/layouts/main/Layout.svelte
    - apps/frontend/src/lib/layouts/main/Layout.svelte.test.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "The load-error status does not take focus: a status message is announced politely and moving focus to it would interrupt the voter; this was the focus judgement D-08 asked for (A10)"
  - "The click-mode screenshot is taken in the poster state, before the press, because that is the state the UI review in plan 14 looks at"
metrics:
  duration: "~140 min (about 115 of them in five E2E runs)"
  completed: 2026-12-13
  tasks: 3
  files: 7
---

# Phase 221 Plan 11: Video settings from Layout and the accessible error panel Summary

`Layout` now passes the project's `video.startMode` and `video.waitingLoop` to the player it mounts. It reads them as `appCtx.appSettings.video.*` in markup and never destructures `appSettings`. A project with `video.startMode: 'click'` now gets the poster and the play button on a video without a loop, and pressing play starts the video with sound. The new E2E test proves this end to end. The load-error panel keeps its wording and has no retry control (D-08). It keeps `role="status"` but drops the redundant `aria-live`. Its close control is now a `Button variant="icon"` with the `close` icon, named `common.close`. Its fade lasts 150 ms, or 0 ms when the voter prefers reduced motion. Audit rows A10 and A18 are closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Failing click-mode E2E test and unit rows for the wiring and the error panel | 84166b93a | perm-question-video.spec.ts, Video.svelte.test.ts, Layout.svelte.test.ts |
| 2 (GREEN) | Layout passes the settings; error panel fixes; audit rows | a71ba080c | Layout.svelte, Video.svelte, 221-AUDIT.md |
| 3 | Gates and targeted green runs | (runs only) | — |

## Verification

### Unit

- **RED** (84166b93a against the 221-10 shell and Layout):
  - `Video.svelte.test.ts`: 47 tests, 3 failed:
    - the panel still had `aria-live`
    - the close control had no `aria-label`; it was a bare button with an `sr-only` span
    - under reduced motion the panel was still in the DOM after close, during the outro
  - The fourth new row passed in red, as expected: "keeps its wording and offers the transcript and a close control, but no retry". It pins wording that the plan keeps unchanged.
  - `Layout.svelte.test.ts`: 10 tests, 1 failed. The new "passes the project's video start mode to the player" row found no play button, because the player autoplayed.
- **GREEN** (a71ba080c): `test:unit src/lib/components/video src/lib/layouts/main src/lib/contexts/layout` ran 9 files, 315 passed.
- **Final gates** (after a71ba080c):
  - `yarn test:unit` exit 0 on the second run. Frontend: 12570 passed, 33 skipped. Dev-seed: 1283 passed.
    - The first run failed one dev-seed row on a Paraglide-output race unrelated to this plan (logged in `deferred-items.md`).
  - `yarn lint:check` exit 0.
  - `yarn format:check` exit 0.
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn assert:comment-hygiene`: 0 violations.
  - `yarn typecheck:tests` exit 0.
- **Acceptance greps:**
  - In Layout.svelte:
    - `appSettings.video.startMode`: 1
    - `appSettings.video.waitingLoop`: 1
    - a destructuring of `appSettings` from `getAppContext`/`appCtx`: 0
  - In Video.svelte:
    - `aria-live`: 0
    - `prefersReducedMotion()`: 1

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-11-perm-question-video-red` | `487839c62` plus the uncommitted tests, as committed in 84166b93a | 1 | **Red:** 486 passed, 1 failed. In perm-question-video, the 8 existing tests passed and only the click-mode test failed: `getByTestId('video-play-button')` was not found, because without the Layout wiring the player autoplayed. No VOID marker. |
| `tests/e2e-runs/221-11-perm-question-video` | `a71ba080c` (last code commit) | 0 | **Green:** 487 passed, 0 failed, 0 flaky, 0 did not run. perm-question-video: 9 passed. Restore OK. No VOID marker. The dev server log has no `effect_update_depth` line. |
| `tests/e2e-runs/221-11-voter-journey` | `a71ba080c` | 0 | **Green:** 5 passed, 3 of them voter-journey. No VOID marker. |
| `tests/e2e-runs/221-11-voter-journey-mobile` | `a71ba080c` | 0 | **Green:** 3 passed, 1 of them voter-journey-mobile. No VOID marker. |
| `tests/e2e-runs/221-11-a11y-smoke` | `a71ba080c` | 0 | **Green:** 26 passed, 24 of them a11y-smoke. No VOID marker. |

- **Deltas vs 218-full:**
  - perm-question-video 4 → 9: +1 from plan 04, +3 from plan 10, +1 from this plan.
  - voter-journey 3 → 3, voter-journey-mobile 1 → 1, a11y-smoke 24 → 24: +0 each.
  - The perm-question-video targeted run total rose from 486 (221-10) to 487.
- **New title pin** (perm-question-video, describe `perm-question-video (click start mode — unauthenticated)`): `startMode click: the poster and a play button show, and pressing play starts the video with sound`.
- The 8 existing titles are unchanged: `git diff 487839c62 -- tests/tests/specs/perm/perm-question-video.spec.ts | grep "^-.*test('"` prints nothing.
- **Coverage:**
  - `Layout` wraps every voter page and the contestant pages. Its change is covered by voter-journey, voter-journey-mobile and a11y-smoke.
  - The player's start mode and error panel run only on pages that load a video. Those are perm-question-video's pages, voter and contestant: its candidate hideVideo slice renders the contestant question page through the same `Layout` player.
  - The test attaches the PNG `click-mode-poster` for plan 14's UI review.

## Deviations from Plan

### Auto-fixed Issues

None. The plan was executed as written, with the small choices below.

### Choices the plan left open

- **The screenshot is taken before the press.** The plan placed the `click-mode-poster` attachment after the assertions. It is still unconditional, but it now follows the poster assertions and comes before the press, so the PNG shows what its name says: the poster with the play button.
- **The error-panel rows stub `Element.prototype.animate`.** jsdom has no Web Animations, and Svelte transitions run on `element.animate`. The stub finishes each animation after its duration on the fake timers. The close row advances the timers before it asserts the panel is gone. The reduced-motion row does not advance them, and the panel must still be gone. That row failed red because the 400 ms default fade kept the panel in the DOM.
- **The concurrency of the click-mode settings change was reasoned, not assumed.** The plan says a serial describe keeps the setting from leaking into parallel tests. In fact the protection comes from the project's `fullyParallel: false` (`dataTriad`): the spec's tests run one at a time in one worker. Perm datasets are chained, so no other project runs against this dataset in the meantime. The describe is still serial, and the comment above it states the actual reason.
- **The spec's file docblock** gains a slice 4 that describes the click-mode describe.

## Deferred Issues

- A `yarn test:unit` race: the dev-seed env-pair guard reads `apps/frontend/src/lib/paraglide/messages/fi.js` while `@openvaa/frontend:build` rewrites that directory in the same turbo run. The first run failed one row, and the rerun exited 0. This is pre-existing and unrelated to this plan. See `deferred-items.md`.

## TDD Gate Compliance

`test(221-11)` (84166b93a) comes before `feat(221-11)` (a71ba080c). There was no refactor commit.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- T-221-05: values reach `appSettings.video` only through the strict schema, and the player treats anything but `'click'` as autoplay.
- T-221-11-01: `afterAll` restores `startMode: 'autoplay'`, and no other test runs against this dataset while the setting is `'click'`.

## Requirements

None ticked.
- VIDEO-05 was already ticked by plan 10.
- VIDEO-04 stays open: this plan delivers its project-level half (the settings reach the player). The loop pause toggle (WCAG 2.2.2) is still to come in plan 12.

## Self-Check: PASSED

- This SUMMARY and `deferred-items.md` exist.
- Commits 84166b93a and a71ba080c are in `git log`.
- Each `wrapper-exit` is 0 in `tests/e2e-runs/221-11-{perm-question-video,voter-journey,voter-journey-mobile,a11y-smoke}`, with no VOID marker.
- `tests/e2e-runs/221-11-perm-question-video-red/wrapper-exit` is 1, with no VOID marker.
