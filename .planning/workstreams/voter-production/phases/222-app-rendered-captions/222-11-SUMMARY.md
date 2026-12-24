---
phase: 222-app-rendered-captions
plan: 11
subsystem: frontend-video, e2e, ci-evidence
tags: [video, captions, fullscreen, ios, webkit, VIDEO-07, VIDEO-08, D-07, D-15, A29]
requires:
  - 222-08 the keyed native `<track>` (mode `hidden`) and the caption overlay
  - 222-10 the settings control in the controls row
provides:
  - "`fullscreen` VideoControl and the `video-fullscreen-button` (`fullscreen`/`onFullscreen` props, enter/exit name and icon by state)"
  - "Video.svelte `toggleFullscreen()`: the Fullscreen API on the player box where it exists, else `webkitEnterFullscreen()` with the native track set `showing` first (WebKit bug 258116); a rejected request is debug-logged and changes nothing"
  - "`webkitbeginfullscreen`/`webkitendfullscreen` handover: the native track shows and the app layer hides in iOS native fullscreen, and both return on exit"
  - "Icons `fullscreen`/`fullscreenExit` (material), catalogue keys `components.video.fullscreen`/`exitFullscreen` in 7 locales"
  - "`pressNext(page)` in perm-question-video.spec.ts: a question Next press that waits for the URL and the document title to change; every walk uses it"
affects: [222-12 walk specs use pressNext, 222-14 component docs regeneration, 222-15 real-iPhone check of the native path, 222-16 final CI evidence]
tech-stack:
  added: []
  patterns: [box-fullscreen overlay rect from <svelte:window bind:innerWidth/innerHeight>, evidence heads as single commits on origin/main built by git commit-tree from the head's tree minus .planning/]
key-files:
  created:
    - apps/frontend/src/lib/components/icon/svg/material/fullscreen.ts
    - apps/frontend/src/lib/components/icon/svg/material/fullscreen_exit.ts
  modified:
    - apps/frontend/src/lib/components/icon/icons.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.type.ts
    - apps/frontend/src/lib/components/video/VideoControls.svelte
    - apps/frontend/src/lib/components/video/VideoControls.type.ts
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/src/lib/components/video/VideoControls.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/utils/testIds.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
key-decisions:
  - "The fullscreen button is always shown; without any fullscreen API its press does nothing"
  - "In box fullscreen the overlay's picture rect is computed from <svelte:window bind:innerWidth/innerHeight>; svelte/reactivity/window broke the player under jsdom"
  - "CI evidence heads are single commits on origin/main (git commit-tree of the head's tree minus .planning/): a push of the feature head started no main.yaml run because its diff against main exceeds GitHub's 300-file paths-filter limit"
  - "A question Next press in the video walks waits for the URL and the document title to change (pressNext) and each walk asserts the question it reached"
metrics:
  duration: about 1 day elapsed, mostly E2E runs (7 targeted, 25-36 min each) and two CI evidence runs
  completed: 2026-12-17
  tasks: 3
  files: 20
---

# Phase 222 Plan 11: Fullscreen and the iOS native fullscreen caption handover Summary

A fullscreen button in the video controls now puts the player box in fullscreen through the Fullscreen API, captions and settings included, and leaves it from the same button; on an iPhone, where only `webkitEnterFullscreen()` exists, the native track is set `showing` before the call and the app caption layer hides for the duration, both returning on `webkitendfullscreen`. The early CI `webkit-video` evidence for plans 08-11 is green on its second run, after a Prettier fix and a walk race fix found by the first.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Two E2E tests, unit tests for the button, both paths and the handover | 71421c3fc |
| 2 GREEN | Fullscreen button, the two paths, the handover | 4fad34ed0 |
| 3 (fix) | Prettier format of the app-customization docs page | a0338fea7 |
| 3 RED (deviation) | Walk test: a late page transition does not make the walk to q5 stop short | cc8ae493e |
| 3 GREEN (deviation) | `pressNext` waits for URL and title; walk targets asserted | f452b7f18 |
| 3 | Early CI `webkit-video` evidence | (CI runs 49994022756, 50020300832) |

## Verification

- RED E2E `tests/e2e-runs/222-11-perm-question-video-red` at 71421c3fc: exit 1, no VOID, 549 passed / 2 failed, exactly the two new fullscreen tests.
- `tests/e2e-runs/222-11-perm-question-video` at 4fad34ed0: cut off by a container restart (exit 143), incomplete, not evidence.
- GREEN E2E `tests/e2e-runs/222-11-perm-question-video-2` at 4fad34ed0: exit 0, no VOID, 551/551.
- CI run 1, https://github.com/OpenVAA/voting-advice-application/actions/runs/49994022756 (branch `ci-evidence/222-webkit-video-early-2`, evidence commit 264d1fb05 = source tree of 4fad34ed0): **failure**.
  - The Prettier check failed on `apps/docs/.../configuration/app-customization/+page.md`, unformatted since b55715420 (plan 220-13).
  - e2e-tests: 3 failed, and the `webkit-video` job's Chromium dependency project 2 failed; the WebKit project did not run. All five failures were one race in the perm-question-video walks: Next was pressed again before the page had redrawn, so the walk stopped short. It predates phase 222 (the walk loops come from phase 221).
- Fixes: a0338fea7 (Prettier); cc8ae493e, red test `a page transition that starts late does not make the walk to q5 stop short` — red run `tests/e2e-runs/222-11-walk-red` (exit 1, 520 passed / 1 failed, with CI's error: `voter-questions-category-start` not found); f452b7f18, `pressNext(page)` waits for the URL and the document title to change, and the walks assert the question they reached.
  - `tests/e2e-runs/222-11-probe-walk-red` (exit 0, 521 passed) was a probe with an uncommitted mutation that did not reproduce the race; `tests/e2e-runs/222-11-walk-green` (exit 1, 551 passed / 1 failed) tried an intermediate fix that waited on `not.toHaveURL` and timed out; neither is evidence for the final tree.
  - GREEN `tests/e2e-runs/222-11-walk-green-2` (head cc8ae493e plus the fix that was committed as f452b7f18): exit 0, no VOID, 552/552.
- CI run 2, https://github.com/OpenVAA/voting-advice-application/actions/runs/50020300832 (branch `ci-evidence/222-webkit-video-early-3`, evidence commit 9a808707a = source tree of f452b7f18): **success**, every job green; `webkit-video` job 154191766349 conclusion `success`.
- Test count: `npx playwright test --list --project perm-question-video` in `tests/` at f452b7f18 lists 32 perm-question-video tests (552 in the closure, 104 files).
- Deltas against `220-full-3`: perm-question-video 18 -> 32 at this plan's close (29 -> 32 in this plan, +3: the two planned fullscreen tests and the walk race test; cumulative phase +14, one more than the plan's +13). No other project changed. New title pins:
  - describe `perm-question-video (fullscreen — unauthenticated)`: `the fullscreen button puts the player box in fullscreen with the app captions and leaves it from the same button`
  - describe `perm-question-video (fullscreen — unauthenticated)`: `iOS native fullscreen: the native track shows and the app layer hides, and both return on exit`
  - describe `perm-question-video (walk — unauthenticated)`: `a page transition that starts late does not make the walk to q5 stop short`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] testIds entry** `videoFullscreenButton` added to `tests/tests/utils/testIds.ts` (not in the plan's file list) so the spec stays testid-anchored. (71421c3fc)

**2. [Rule 3 - Blocking] Icon sources** The material icons are inlined per file, so `fullscreen.ts` and `fullscreen_exit.ts` were added under `icon/svg/material/` beside the `icons.ts` entries. (4fad34ed0)

**3. [Rule 3 - Blocking] Overlay rect in box fullscreen** taken from `<svelte:window bind:innerWidth bind:innerHeight>`; `svelte/reactivity/window` broke the player under jsdom. (4fad34ed0)

**4. Plan detail** The fullscreen button is always shown; with no fullscreen API its press is a no-op. (4fad34ed0)

**5. [Rule 3 - Blocking] Prettier failure in CI** on the app-customization docs page, introduced by b55715420 (plan 220-13) and outside this plan's files, but it failed the evidence run. (a0338fea7)

**6. [Rule 1 - Bug] Walk race in perm-question-video** A question Next press did not wait for the page to move, so a late page transition made a walk stop short (CI run 1). Red test first, then `pressNext`. (cc8ae493e, f452b7f18)

**7. Evidence procedure** The plan's branch `ci-evidence/222-webkit-video-early` received the feature head with the operator's approval but started no `main.yaml` run (diff against main over GitHub's 300-file paths limit). Evidence heads were single commits on `origin/main` built with `git commit-tree` from the head's tree minus `.planning/`, as in 221-15, pushed to `-2` and `-3`. The verify command's `head_sha=$(git rev-parse HEAD)` therefore reads the evidence commit, whose tree is the source tree of f452b7f18.

## Known gaps

- The native iPhone path is exercised only with a stubbed `webkitEnterFullscreen`; plan 222-15's device walk checks it on a real iPhone (WebKit bugs 258116, 212102, 287027, 287867).
- The generated component docs for Video and VideoControls are stale; plan 222-14 regenerates them.

## Requirement status

VIDEO-07 and VIDEO-08 stay Pending: plans 222-14 and 222-16 still carry them.

## TDD Gate Compliance

RED `test(222-11)` 71421c3fc precedes GREEN `feat(222-11)` 4fad34ed0; RED cc8ae493e precedes `fix(222-11)` f452b7f18.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-222-17: fullscreen is requested only from the button's press handler. T-222-18: a rejected request is caught and state follows `fullscreenchange`. T-222-26: early CI `webkit-video` success (run 50020300832). T-222-01: the native track is fed only by `serializeVtt`.

## Self-Check: PASSED
