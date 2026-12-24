---
phase: 221-video-audit-and-player-rework
plan: 05
subsystem: video
tags: [spike, video.js, videojs, library-decision, bundle-size, captions, a11y]

requires:
  - phase: 221-01
    provides: 221-AUDIT.md with row A30 and the § Library decision placeholder
provides:
  - 221-SPIKE-NOTES.md: nine prototype checks with evidence, measured weight, versions, approvals, elapsed time
  - 221-AUDIT.md § Library decision with four criterion verdicts and "Verdict: native"; A30 accepted and closed
affects: [221-06, 221-07, 221-08, 221-09, 221-10, 221-11, 221-12, 221-13, 221-14, 221-15, 222]

tech-stack:
  added: []
  patterns:
    - "Library spikes run in a throwaway git worktree with any registry-policy override confined to that worktree's own .yarnrc.yml"

key-files:
  created:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-SPIKE-NOTES.md
  modified:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md

key-decisions:
  - "221-05: Library decision is native; Video.js 10 (@videojs/html 10.9.0) met feature parity but captions are browser-rendered with no SRT parser, the question route gains 82.1 KB gzip (ceiling 50 KB) and the 10.x line is ten weeks old"
  - "221-05: the age-gate override for 10.9.0 was confined to the throwaway worktree's .yarnrc.yml (npmPreapprovedPackages @videojs/* and video.js@10.9.0); the main tree's .yarnrc.yml and lockfile never changed"

requirements-completed: []

duration: 15min
completed: 2026-12-13
---

# Phase 221 Plan 05: Video.js 10 spike and library decision Summary

**A throwaway `@videojs/html` 10.9.0 prototype of the player passed parity (checks 2–7) and a11y, but brought browser-only captions with no SRT support, +82.1 KB gzip on the question route and a ten-week-old release line, so the audit records `Verdict: native` and plans 06–15 proceed as written.**

## Performance

- **Duration:** about 15 min for this continuation (Tasks 2–3); spike work 15:39:08Z → 15:47:36Z by the host clock, well inside the 4 h box
- **Started:** 2026-12-13T15:38:58Z
- **Completed:** 2026-12-13
- **Tasks:** 3 of 3 (Task 1, the package checkpoint, resolved before this continuation)
- **Files modified:** 2 in the phase tree (prototype files existed only in the removed worktree)

## Accomplishments

- Installed `@videojs/html@10.9.0` (exact) in the worktree only; registry `dist.integrity`, a fresh `npm pack` and the approved hash all match, and the unpacked tarball is byte-identical to the installed package.
- Built `VideojsVideo.svelte` with the `load`/`togglePlay`/`toggleTranscript`/`bind:mode`/`onTrack` contract, mounted it in `Layout.svelte`, and ran all nine checks (Chromium via Playwright on a worktree dev server at port 5273, plus a jsdom Vitest file with `expectNoAxeViolations`).
- Measured weight with `yarn workspace @openvaa/frontend build` in both trees: question route 560.7 → 642.8 KB gzip (+82.1 KB).
- Wrote § Library decision (four `Criterion verdict:` lines: library, native, native, native; `Verdict: native`) and closed A30 as `accepted`.
- Removed the worktree and deleted `spike/221-videojs`; nothing pushed.

## Approvals

- **Package (Task 1):** the user replied approving `@videojs/html` version `10.9.0` (integrity `sha512-/qa5/PXbCyTJEEXke1y7aI/aZ8mc2DIE8LUjPXCnVO3oe3SPfDgqBIks+GmI8KUscVrZXrkYjTilhfqpK4KPvA==`).
- **Age gate (second checkpoint):** the user chose "override gate for 10.9.0", scoped to the throwaway worktree. Applied as `npmPreapprovedPackages: ['@videojs/*', 'video.js@10.9.0']` in `/home/user/vaa-spike-221/.yarnrc.yml` only, which was never committed and was deleted with the worktree. The main tree's `.yarnrc.yml` is untouched; `git grep -c "@videojs" -- '*package.json' yarn.lock` in the phase tree prints nothing.

## Task Commits

1. **Task 1: package legitimacy check:** checkpoint, no commit (resolved: approved 10.9.0)
2. **Task 2: prototype and evidence:** `8a1d5bfed` (docs: 221-SPIKE-NOTES.md)
3. **Task 3: library decision, worktree removal:** `2c35c9611` (docs: 221-AUDIT.md)

## Files Created/Modified

- `.planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-SPIKE-NOTES.md`: per-check pass/fail table, weight table, install facts, elapsed time
- `.planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md`: § Library decision written; A30 accepted/closed; counts line updated (accepted: 5, none pending)

## Decisions Made

- Verdict: native, by the decision rule: parity was met, but captions are not better than native (criterion 2), the weight is over 50 KB (criterion 3), and a 10.x line released 2026-10-01 with nine minors since is not yet a fit for the support horizon (criterion 3).
- Criterion 4 went to native as a tie: the library's controls are accessible (0 axe violations, full keyboard walk), but on iOS it adds nothing (native fullscreen presentation, no Low Power Mode handling) and brings duplicate play buttons to reconcile.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `video.js@10.9.0` also needed the worktree-scoped age-gate pre-approval**
- **Found during:** Task 2 (install)
- **Issue:** with only `@videojs/*` pre-approved, Yarn refused `video.js@npm:10.9.0` ("All versions satisfying 10.9.0 are quarantined"): `@videojs/core@10.9.0` depends on the unscoped `video.js@10.9.0`.
- **Fix:** checked it on the registry first (same repository, github.com/videojs/video.js; package created 2013; 48 KB; no install scripts; the docs say it contains no player), then added `'video.js@10.9.0'` (exact version) to the worktree's `npmPreapprovedPackages`. It belongs to the approved 10.9.0 release and is narrower than the `YARN_NPM_MINIMAL_AGE_GATE=0` alternative the user offered, which would also have let it through.
- **Files modified:** worktree `.yarnrc.yml` only (deleted)
- **Commit:** none (worktree-only)

**2. [Rule 3 - Blocking] Interaction checks used a scratch route**
- **Found during:** Task 2 (check 6)
- **Issue:** in `Layout.svelte` the player's wrapper is collapsed (`!max-h-[0]`) until `VideoController.load` shows it, and calling the component directly left the hero image intercepting clicks.
- **Fix:** checks 1–5 ran in the real `Layout` on `/`; checks 6, 7 and 9 ran on a worktree-only `/spike-vjs` route mounting `VideojsVideo` alone.
- **Commit:** none (worktree-only)

**3. Prototype never committed on the spike branch.** The branch stayed at `1c33f31aa`; the prototype was uncommitted working-tree state in the worktree and went with it. The evidence lives in 221-SPIKE-NOTES.md, which is what the plan says lands.

---

**Total deviations:** 3 (2 blocking, auto-fixed in the worktree; 1 process note)
**Impact on plan:** none on the outcome; the main tree's dependency policy and lockfile are unchanged.

## Issues Encountered

- Screenshots (`vjs-loaded.png`, `vjs-after-loop.png`, `vjs-rejected.png`) were taken in the session scratchpad and are not durable. The checks' JSON output is in the spike notes.
- Real-iOS, Low Power Mode and screen-reader checks are not possible in this container (D-17). They stay with the 222 iPhone walk.

## E2E

No E2E run: no served code in the phase tree changed (plan § verification). Project test-count deltas: 0.

## Next Phase Readiness

- The verdict is native, so plans 221-06..221-15 proceed as written; no re-planning needed.
- Phase 222 should not expect a library caption renderer or SRT parser; A20, A22 and A29 stay as planned.

## Self-Check: PASSED

- FOUND: 221-SPIKE-NOTES.md (9 check rows), 221-AUDIT.md (4 `Criterion verdict`, 1 `Verdict: native`, A30 closed)
- FOUND commits: 8a1d5bfed, 2c35c9611
- Worktree `/home/user/vaa-spike-221` gone; `spike/221-videojs` deleted; `git ls-remote --heads origin spike/221-videojs` empty; `git status --porcelain -- apps packages` empty
