---
phase: 221-video-audit-and-player-rework
plan: 13
subsystem: frontend/video
tags: [video, sizing, container-queries, object-fit, layout-shift, e2e, tdd]
requires:
  - "221-07: videoSizing.ts (sizingMode, objectPosition, FITTED_HEIGHT, RATIO_MAX_HEIGHT, RATIO_MIN_WIDTH)"
  - "221-04: serveVideoMedia hold/overrides, the q5 fitted carrier and the main-0p8 clip"
  - "221-12: attachPlayer, walkToQuestion({ awaitConsentClosed }), mainVideoOf in perm-question-video.spec.ts"
provides:
  - "Video sizes its box by sizingMode(aspectRatio): ratio mode (configured ratio kept, video object-contain) or fitted mode (w-full, min(36rem, 100cqw), video object-cover at objectPosition(alignment))"
  - "load() no longer carries the previous video's aspectRatio into content that has none"
  - "Layout's player wrapper is an inline-size query container (@container)"
  - "E2E: perm-question-video describes 'sizing' and 'sizing on a phone' (four tests) with PNGs fitted-desktop, fitted-phone, ratio-16x9, ratio-16x9-letterboxed"
affects: ["221-14 (UI review of the four sizing PNGs)", "221-15 (phase full-suite run: perm-question-video 18; visual baselines)", "the D7 intro video (0.8 ratio) of a later phase"]
tech-stack:
  added: []
  patterns:
    - "a no-shift E2E holds the clip's response, records the box once the layout's container has reached the root's height, releases, and compares; a ResizeObserver counts resizes after its initial callback"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/src/lib/layouts/main/Layout.svelte
    - packages/app-shared/src/data/customData.type.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "In ratio mode the root's width and min-width are both RATIO_MIN_WIDTH, so the flex item never takes its width from the video's intrinsic size (poster 320 px, 0.8 clip 288 px)"
  - "load() takes no default for aspectRatio, as for alignment: each loaded video's own sizing applies"
  - "The sizing describe is not serial: each test walks its own page, so a failure does not skip the others"
metrics:
  duration: "~70 min (about 55 of them in five E2E runs)"
  completed: 2026-12-13
  tasks: 3
  files: 6
---

# Phase 221 Plan 13: Container-query sizing Summary

The player now sizes itself in one of two modes, and in neither does the page shift when the video loads (VIDEO-03 as reworded after D-18).

- **Ratio mode** applies when the content configures `aspectRatio`. The box keeps that ratio. Its width and min-width are `min(100%, calc(36rem * ratio))` and its max-height is `min(36rem, calc(100cqw / ratio))`. The main video is `h-full w-full object-contain`, so a clip of another shape is letterboxed inside it.
- **Fitted mode** applies when the content has no ratio. The box is `w-full` at `min(36rem, 100cqw)`. The main video and the waiting loop are `object-cover`, placed at `objectPosition(alignment)`, which defaults to `center`.

Nothing reads `videoWidth` or `videoHeight`. The Layout's player wrapper is now an `@container`, so `cqw` resolves against it, and every `100vw` is gone from the player. Audit rows A12 and A13 are closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Failing E2E and unit tests for the two sizing modes | ed850e424 | perm-question-video.spec.ts, Video.svelte.test.ts |
| 2 (GREEN) | Container-query sizing, configured ratio kept with contain, fitted cover with alignment | 2cc060b3e | Video.svelte, Layout.svelte, customData.type.ts, 221-AUDIT.md |
| 3 | Gates and targeted green runs | (runs only) | — |

## Verification

### Unit

- **RED** (ed850e424 against the 221-12 shell): `Video.svelte.test.ts -t sizing` had 6 rows. 4 failed:
  - "keeps a configured ratio, bounded by container units…": the inline style held `100vw`.
  - "fills its container without a configured ratio…": no `--video-fittedHeight`.
  - "places a fitted video at its alignment…": no `object-position`.
  - "takes each loaded video's own sizing…": the third load kept `--video-aspectRatio` 4/3.
- 2 rows passed red-first, as expected: "does not resize a configured box…" and "does not resize a fitted box…". The 221-12 shell never read the video's dimensions. These rows guard D-18 against a regression.
- **GREEN** (2cc060b3e): `test:unit src/lib/components/video src/lib/layouts/main` passed all 326 tests.
- **Final gates** (after 2cc060b3e):
  - `yarn test:unit`: the first run failed one dev-seed row, `assertEnvPairRegistryGate` (`ENOENT` on `paraglide/messages/da.js`). This is the race already logged in `deferred-items.md` § From 221-11. An immediate rerun exited 0: frontend 12592 passed and 33 skipped; dev-seed 1283 passed.
  - `yarn lint:check`: exit 0.
  - `yarn format:check`: exit 0.
  - `yarn typecheck:tests`: exit 0.
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn assert:comment-hygiene`: 0 violations.
- **Acceptance greps:**
  - `100vw` in Video.svelte: 0.
  - `RATIO_MAX_HEIGHT|FITTED_HEIGHT`: 3.
  - `$bindable(1)`: 0.
  - `style:--video-aspectRatio={aspectRatio}`: 1.
  - `measuredRatio`: 0.
  - `@container` in Layout.svelte: 1, and `@container-size`: 0.
  - `measured one` in customData.type.ts: 0, and `letterboxed`: 1.

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-13-perm-question-video-red` | `e225ece86` + the tests as committed in ed850e424 | 1 | **Red:** 493 passed, 3 failed, 0 did not run. No VOID marker. |
| `tests/e2e-runs/221-13-perm-question-video` | `2cc060b3e` | 0 | **Green: 496 passed**, 0 failed, 0 flaky, 0 did not run. perm-question-video: 18 passed. Restore ok. No VOID marker. No `effect_update_depth` in the dev server log. |
| `tests/e2e-runs/221-13-voter-journey` | `2cc060b3e` | 0 | **Green:** 5 passed, 3 of them voter-journey. No VOID marker. |
| `tests/e2e-runs/221-13-voter-journey-mobile` | `2cc060b3e` | 0 | **Green:** 3 passed, 1 of them voter-journey-mobile. No VOID marker. |
| `tests/e2e-runs/221-13-a11y-smoke` | `2cc060b3e` | 0 | **Green:** 26 passed, 24 of them a11y-smoke. No VOID marker. |

**Red-run result of each new test:**
- `fitted q5: …`: **failed**. After the metadata loaded, the box was 32 px narrower. q5 had inherited q3's 16/9, and the root's width came from the video's intrinsic width: the 320 px poster, then the 288 px clip.
- `configured 16:9 q1 matching its video: …`: **passed red-first**. The poster and the 16:9 clip are both 320 px wide, so the content-sized box did not change. The test guards D-18 against a regression.
- `a configured ratio that differs from the video …`: **failed**. Plan 13 had expected this one might pass. It failed the same way as the fitted test, 32 px narrower after load, because the 0.8 clip is 288 px wide.
- `phone: …`: **failed**. The box was 102 px narrower than the 390 px container.

**Why the old box took the video's width.** The old inline `max-height` was `min(36rem, calc(100vw / var(--video-aspectRatio))`, which is missing a closing parenthesis. The unclosed function swallowed the `min-width` declaration after it, so `min-width` never applied. The flex item was then sized by its content.

**Deltas vs 218-full:**
- perm-question-video 4 → 18: +1 from plan 04, +3 from plan 10, +1 from plan 11, +5 from plan 12, +4 from this plan.
- voter-journey 3 → 3, voter-journey-mobile 1 → 1, a11y-smoke 24 → 24: +0 each.
- The targeted perm-question-video run total rose from 492 (221-12) to 496.

**New title pins** (perm-question-video):
- describe `perm-question-video (sizing — unauthenticated)`:
  - `fitted q5: the box keeps its size when the video's metadata loads`
  - `configured 16:9 q1 matching its video: the box keeps its size when metadata loads`
  - `a configured ratio that differs from the video keeps its box and letterboxes the video`
- describe `perm-question-video (sizing on a phone — unauthenticated)`:
  - `phone: the fitted box fills the container width and caps its height at that width`

The 14 existing titles are unchanged. The diff of the spec against e225ece86 removes no `test(` line.

**Coverage.** The sizing modes run only on pages that load a video, which are perm-question-video's. `Layout.svelte` changed the wrapper that every voter page renders, so voter-journey, voter-journey-mobile and a11y-smoke were run too. All three are green with unchanged counts. The CI visual-regression baselines are re-checked in plan 15, as this plan's verification section says.

**PNGs for plan 14's UI review.** They are embedded in `tests/e2e-runs/221-13-perm-question-video/results.json` and the HTML report, and were extracted to `tests/e2e-runs/221-13-perm-question-video/attachments/`:
- `fitted-desktop.png` (1280×576): q5's 0.8 clip covered at the centre.
- `fitted-phone.png` (390×390).
- `ratio-16x9.png` (1024×576).
- `ratio-16x9-letterboxed.png` (1024×576): the 0.8 clip letterboxed in the 16:9 box.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A load without `aspectRatio` inherited the previous video's**
- **Found during:** Task 1, while working out what the E2E walk q1 → q3 → q5 would give q5.
- **Issue:** `load()` used the current `aspectRatio` as the default for the incoming props. q5, which has no ratio, therefore kept q3's 16/9 and could never reach fitted mode.
- **Fix:** `aspectRatio` was removed from `load()`'s defaults, as `alignment` already was. A unit row pins this ("takes each loaded video's own sizing, with no carry-over…").
- **Commit:** 2cc060b3e

**2. [Rule 1 - Bug] In ratio mode the box took its width from the video**
- **Found during:** Task 1 red run (diagnosed above).
- **Fix:** the plan's constants replace the unbalanced inline value. The root also gets `width: RATIO_MIN_WIDTH` alongside `min-width`, so the flex item's basis no longer comes from the video's intrinsic size. Without this, a video wider than `36rem × ratio` would widen the box on load and break its ratio against `max-height`.
- **Commit:** 2cc060b3e

**3. [Rule 3 - Acceptance] `100vw` in the transcript image rule**
- **Issue:** the acceptance grep requires 0 `100vw` in Video.svelte. The transcript's `:global(.video-transcript img)` rule used `max-h-[100vw]`.
- **Fix:** `max-h-[100cqw]`. With no query container, `cqw` falls back to the small viewport units.
- **Commit:** 2cc060b3e

**4. The sizing describe is not `mode: 'serial'`**
- The tests share no state. Under serial mode, a red first test would have marked the others "did not run" and hidden their own red-first results. This follows the file's existing convention for describes that do not change project settings.

### Choices the plan left open

- **Helpers.** `walkToFittedQuestion` (q3 → two category intros → q5) and `openPlayerBox` were added. `openPlayerBox` waits for `toBeInViewport` and then for the layout's container to reach the root's height before it records the box. Without that wait, a resize from the container's `max-height` transition, or from a scrollbar appearing, could be mistaken for the player's own.
- **Layout comment.** The `<!-- Video -->` comment now says the wrapper is the inline-size query container that the player's `cqw` sizes resolve against.
- **Video docblock.** The `aspectRatio` and `alignment` docs now describe the two modes. The stale "Default: `1/1`" is gone.
- **Lint directive.** The `eslint-disable` on `alignment = $bindable(undefined)` is removed, because `alignment` is now read.

## Deferred Issues

None new. The `yarn test:unit` race on the Paraglide output recurred once. It is already logged in `deferred-items.md` § From 221-11.

## TDD Gate Compliance

`test(221-13)` (ed850e424) comes before `feat(221-13)` (2cc060b3e). There was no refactor commit.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- T-221-04: only `objectPosition(alignment)` reaches `object-position`. The unit row `'nonsense'` → `center` covers it.
- T-221-13-01: `sizingMode` admits only positive finite numbers to ratio mode, and `--video-aspectRatio` is set through Svelte's `style:` directive.

## Requirements

VIDEO-03 is ticked in REQUIREMENTS.md, because this plan's success criteria are met:
- a configured ratio is kept, and the video is letterboxed inside it
- fitted mode fills its container and covers it at the alignment
- in neither mode does the box shift on load, including with a mismatched configured ratio (0 ResizeObserver callbacks)
- the bounds use container query units

## Self-Check: PASSED

- This SUMMARY exists, and the six modified files are in commits ed850e424 and 2cc060b3e.
- Commits ed850e424 and 2cc060b3e are in `git log`.
- `wrapper-exit` is 0, with no VOID marker, in `tests/e2e-runs/221-13-{perm-question-video,voter-journey,voter-journey-mobile,a11y-smoke}`.
- `tests/e2e-runs/221-13-perm-question-video-red/wrapper-exit` is 1, with no VOID marker.
