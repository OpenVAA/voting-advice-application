---
phase: 221-video-audit-and-player-rework
plan: 15
subsystem: testing
tags: [audit, visual-regression, e2e, full-suite, privacy-allowlist, video]

requires:
  - phase: 221-14
    provides: the CI-only WebKit video project and its `webkit-video` job; the control-contrast fixes (A36)
provides:
  - 221-AUDIT.md closed: every fix-in-221 row names its closing commit; § Closure with the counts and the Phase 222 list
  - a green visual check in the pinned container, with no baseline changed
  - the phase's full run, 221-full-2: 1041 of 1041 at 358deb2da, per-project counts equal to 218-full except perm-question-video (+14)
  - the device-state allowlist names the video player's `video-loopPaused` session key
affects: [222]

tech-stack:
  added: []
  patterns:
    - "A new `sessionStorageState(` or `localStorageState(` key goes on ALLOWED_DEVICE_STATE in the same change, and the targeted run covers voter-prefs-tracking, whose privacy journeys read the device"

key-files:
  created:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-15-SUMMARY.md
  modified:
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
    - tests/tests/utils/privacyAllowlists.ts
    - tests/tests/utils/privacyAllowlists.test.ts

key-decisions:
  - "221-15: `video-loopPaused` is allowed device state. It records only whether the voter paused the waiting loop (Decision 6), identifies no visit, and is the application's own `sessionStorageState` write; the allowlist is built from those writes"
  - "221-15: A33 was closed in code by 221-04 (27026fca4) and only its Status was flipped at closure; no row was re-dispositioned"

requirements-completed: []

duration: about 150 min (of which about 140 min were three E2E runs)
completed: 2026-12-14
---

# Phase 221 Plan 15: Audit closure, visual check and the full run Summary

**The audit is closed: 36 rows, with 25 fix-in-221 rows each naming its closing commit, 6 carried to Phase 222 and 5 accepted. The visual project is green in the pinned container and no baseline changed. The first full run (221-full) was red in `voter-prefs-tracking`: 3 failed and 91 did not run. All three failures had one cause. Plan 221-12 added the `video-loopPaused` session key, and the privacy allowlist never named it. With the key added, the rerun 221-full-2 is green at `358deb2da`: 1041 of 1041, and every project's count equals 218-full's except perm-question-video (+14). CI evidence run 49267975370 at the fixed head is green in every job, `webkit-video` included.**

## Performance

- **Started:** 2026-12-14T01:13Z
- **Completed:** 2026-12-14T03:45Z
- **Tasks:** 5 of 5 done
- **Files modified:** 4

## Task Commits

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Audit closure | `11eb786c2` | 221-AUDIT.md |
| 2 | Visual baselines in the CI-matching container | none (run only, no baseline changed) | none |
| 3 (RED) | The allowed-state fixture holds `video-loopPaused` | `8e084e962` | privacyAllowlists.test.ts |
| 3 (fix) | The allowlist names `video-loopPaused` | `358deb2da` | privacyAllowlists.ts |
| 3 | The phase's full run | none (runs only) | none |
| 4 | Push the phase head to `ci-evidence/221-webkit-video` | **pending the user** | none |
| 5 | Read the CI `webkit-video` result | **pending the user's push** | none |

## Task 1: audit closure

- Each fix-in-221 row's Status now reads `closed (<hash>)`. The hashes come from the closing plan's SUMMARY and from `git show` of its commits:

  | Commit | Rows |
  | ------ | ---- |
  | `716ad0d7b` | A1, A2, A3, A8, A19, A26, A34 |
  | `139cbc01e` | A3, A6, A9 |
  | `97cec5fda` | A14, A15, A16, A17, A35 |
  | `bce3ac113` | A11, A27, A32 |
  | `afded3b9b` | A25, A27 |
  | `c54b6a671`, `a8ce03679` | A25 (`load()` applies `showCaptions` and `showTranscript`) |
  | `a71ba080c` | A10, A18 |
  | `392cd3dc9` | A5 |
  | `2cc060b3e` | A12, A13 |
  | `27026fca4` | A33 |
  | `ab180cc09`, `c7a43a885` | A36 |

- **A33 was still `open`.** 221-04 had closed it in code: `27026fca4` serves real generated media for the seed's `/e2e-placeholder/**` URLs through `serveVideoMedia`, from the spec's file-level `beforeEach`. Only that seed has these URLs, and only that spec drives it. The row's Status was never flipped. It now reads `closed (27026fca4)`, with a closure note. No row was re-dispositioned.
- The header Status reads Closed. `## Closure` gives the counts: **36 rows. fix-in-221 closed: 25 of 25 (A36 included). fix-in-222 carried: 6 (A20, A21, A22, A23, A24, A29), plus the slider part of A14. Accepted: 5 (A4, A7, A28, A30, A31).** It also lists the Phase 222 rows and the real-iPhone walk.
- Gates: `grep "^| A[0-9]" 221-AUDIT.md | grep fix-in-221 | grep -vc closed` → 0. `grep "^| A[0-9]" … | grep -vc "fix-in-221\|fix-in-222\|accepted"` → 0. `## Closure` → 1. 36 rows.

## Task 2: visual check

This used 218-03's procedure:

1. `yarn build`: exit 0, full turbo cache.
2. `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0`, started under `setsid`.
3. `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/221-15-visual-check` at `11eb786c2`.
4. The dev server's process group (27139) was stopped with `kill -TERM -- -27139`, and no process of the group remained.

**Result: exit 0, 8 passed (4 visual), 0 unexpected, 0 flaky, 0 skipped, 89 s. No baseline differed, so none was regenerated, and no PNG under the tree changed.** The four baselines are voter results and candidate preview, desktop and mobile. As expected, the player is hidden on these captured pages. So the control-contrast restyle (A36), the Layout's `@container` wrapper and the hidden player all leave them unchanged. After this run, the only commits touch `tests/tests/utils/privacyAllowlists*.ts`, which the visual project neither renders nor imports, so the result holds for the final head.

## Task 3: the phase's full run

### Runs

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-full` | `11eb786c2` | 1 | **Red:** 947 passed, 3 failed, 91 did not run, 45.5 min. No VOID marker. All 3 failures are in `voter-prefs-tracking` with the same message: `the device holds state outside the allowlist: sessionStorage: video-loopPaused`. The tests are `analytics-gpc.spec.ts` "no prompt and no send under the signal", `analytics-privacy.spec.ts` "the device holds only allow-listed state after the journey" and `contestant-terms-tracking.spec.ts` "the device holds only allow-listed state". The 91 that did not run were 1 in voter-prefs-tracking and the projects downstream of it: contestant-identity-provider 48, perm-closed-project 22, admin-access 17, and their three setups. Every other project's count already equalled 218-full's. |
| `tests/e2e-runs/221-15-voter-prefs-tracking` | `358deb2da` | 0 | **Targeted green:** `--project voter-prefs-tracking` with its dependency chain, **867 passed**, 0 failed, 0 flaky, 0 did not run, 41.5 min. No VOID marker. |
| `tests/e2e-runs/221-full-2` | `358deb2da` (`358deb2da50c8469726bd0e69a9e1b7487fccfd8`) | **0** | **Green: 1041 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, 52.4 min** (2026-12-14T02:47:27Z to 03:40:31Z). No `VOID-host-suspend.txt`. Restore `ok`. The tree was clean apart from untracked `tests/e2e-runs`. |

### Diagnosis of 221-full

Plan 221-12 added `loopPausedPreference = sessionStorageState('video-loopPaused', false)` in `component-stores.svelte.ts`. `sessionStorageState` persists its default at construction. The module loads on every voter page, because `Layout` mounts the one app-wide player. So every voter journey leaves `video-loopPaused` in sessionStorage. The E2E privacy check (`ALLOWED_DEVICE_STATE` in `tests/tests/utils/privacyAllowlists.ts`) is built from the application's `sessionStorageState(` / `localStorageState(` writes, but it was never given this key. The key holds only the voter's loop-pause choice (Decision 6) and identifies no visit, so the allowlist was the defect, not the application. The fix:

- **Red:** `8e084e962` puts the key in the unit test's `allowedState()`. 3 of 23 rows failed: the "accepts every key" row and the two rows built on `allowedState()`.
- **Green:** `358deb2da` adds the key to `ALLOWED_DEVICE_STATE.sessionStorage.exact`. 23 of 23 pass, and the `tests/` unit suite is 24 files, 536 passed.
- **Checks:** prettier, eslint, `yarn typecheck:tests` and `yarn assert:comment-hygiene` (0 violations) all exit 0.

Why no earlier run caught it: plan 12's targeted runs were `--project perm-question-video`, which does not depend on `voter-prefs-tracking`. Yet its change serves every route that mounts the Layout's player, so `voter-prefs-tracking`, the project whose privacy journeys read the device, should have been in its targeted set.

### Per-project comparison with 218-full

`results.json` of `218-full` (1027) against `221-full-2` (1041): 138 projects in each. **Only perm-question-video differs, 4 → 18 (+14).** That matches the summed deltas: +1 plan 04, +3 plan 10, +1 plan 11, +5 plan 12, +4 plan 13. Every other project is +0. The WebKit project is not declared locally. No title present in 218-full is gone.

**The 14 new title pins (perm-question-video):**

1. `perm-question-video (voter visibility matrix — unauthenticated) › q1 main video loads its metadata from the served media` (04)
2. `perm-question-video (playback — unauthenticated) › play() blocked by the autoplay policy: the poster shows a labelled play button and nothing is reported` (10)
3. `perm-question-video (playback — unauthenticated) › a non-policy play() rejection shows the play button and is reported` (10)
4. `perm-question-video (playback — unauthenticated) › q3 waiting loop plays muted and hidden from assistive tech; pressing play starts the main video from 0 with sound and removes the loop` (10)
5. `perm-question-video (click start mode — unauthenticated) › startMode click: the poster and a play button show, and pressing play starts the video with sound` (11)
6. `perm-question-video (waiting loop — unauthenticated) › the waiting loop's pause toggle works by keyboard and stays paused after a reload` (12)
7. `perm-question-video (waiting loop — unauthenticated) › reduced motion: the poster and play button show instead of the waiting loop` (12)
8. `perm-question-video (waiting loop — unauthenticated) › data saving: the poster and play button show instead of the waiting loop` (12)
9. `perm-question-video (waiting loop off — unauthenticated) › waitingLoop off: q3 has no loop and starts like a video without one` (12)
10. `perm-question-video (waiting loop on a phone — unauthenticated) › phone: a rejected waiting loop falls back to the poster and play button` (12)
11. `perm-question-video (sizing — unauthenticated) › configured 16:9 q1 matching its video: the box keeps its size when metadata loads` (13)
12. `perm-question-video (sizing — unauthenticated) › a configured ratio that differs from the video keeps its box and letterboxes the video` (13)
13. `perm-question-video (sizing — unauthenticated) › fitted q5: the box keeps its size when the video's metadata loads` (13)
14. `perm-question-video (sizing on a phone — unauthenticated) › phone: the fitted box fills the container width and caps its height at that width` (13)

### The head can trigger `main.yaml`

The clone was shallow, so `origin/main...HEAD` had no merge base. `git fetch --unshallow origin` fixed that; it changed `.git` only. `origin/main` is `340a20070` and the merge base is `ac30f132a`. `git diff --name-only origin/main...HEAD | grep -vE '\.md$|(^|/)\.env\.example$' | wc -l` gives **5470**, which is greater than 0. So a push of this head to `ci-evidence/**` is not suppressed by `paths-ignore`.

- **Code head tested by 221-full-2:** `358deb2da50c8469726bd0e69a9e1b7487fccfd8`.
- **Head to push:** the commit that adds this SUMMARY and STATE.md. It changes markdown only on top of `358deb2da`, and it is reported to the user with the hand-off.

## Tasks 4 and 5: CI evidence

- **Task 4 (checkpoint:human-action):** from the repository root, on the phase head, run `git push origin HEAD:refs/heads/ci-evidence/221-webkit-video`. Then confirm that the "Main tests & validation" workflow started for that branch. The executor pushed nothing.
- **Task 5:** read the `main.yaml` run for the pushed head through the REST API. Its job `webkit-video` must conclude `success`. A red or missing job blocks closure. Record the run id, URL, head SHA and conclusion here.

### The first CI evidence run: 49230280391 (red)

Run https://github.com/OpenVAA/voting-advice-application/actions/runs/49230280391, branch `ci-evidence/221-webkit-video-4`, head `fd61261ae`. Four jobs failed; e2e-tests, e2e-visual, sql-lint, docker-image-build, dev-seed-integration and frontend-and-shared-module-validation passed.

- **webkit-video: 17 of 18.** The visibility matrix failed at `expectVideo(false)` (`toBeHidden()` on the Video root, received visible). Cause: the Layout hides the player by collapsing its `@container` wrapper to `max-h-[0]` with `overflow-hidden` and `inert`; the root's `hidden` class applies only before the first `load()`. The root check passed in Chromium only because flex stretch squeezes a ratio-mode root to 0 px; WebKit keeps the aspect-ratio height. A step back from q5's fitted player made it red in Chromium as well: be90c974e, red in `tests/e2e-runs/221-15-webkit-video-red` (495 passed, 1 failed, at spec line 108). Fix 426949ace: the wrapper carries `data-testid="video-container"`, and `expectVideo(false)` asserts it hidden and `inert`. Green in `tests/e2e-runs/221-15-webkit-video-green` (496 passed). Titles unchanged; perm-question-video stays at 18.
- **dependency-audit:** `dompurify` 3.4.16 hit GHSA-hrxw-jjj6-2g2j. Fix d48b4a180, a cherry-pick of 216988577 (lockfile only, 3.5.1); `yarn audit:deps` reports 0 new findings.
- **supabase-types-drift:** the committed `database.ts` declared 15 pgTAP and test-fixture helpers (`create_test_data`, `invitation_link_witness*`, `reset_role`, `set_test_*`, `test_*`) that a local database keeps after its tests ran. Fix c1b06022c regenerates it after `yarn db:reset` with CLI 3.3.0, removing exactly those 15, and adds `scripts/tests/generatedTypesTestHelpersGate.test.ts`.
- **secret-scan:** trufflehog reported 7 unverified URI and Postgres findings in the pushed range (exit 183). The job log names no files. The evidence tree pushed for the next run must exclude `.planning/`; no code commit.

All three fixes are covered by `tests/e2e-runs/219-04-perm-closed-project-2` at c1b06022c: 1041 passed, every project's delta 0 against 221-full-2, no title gone or new. 
### The closing CI evidence run: 49267975370 (green)

Run https://github.com/OpenVAA/voting-advice-application/actions/runs/49267975370, branch `ci-evidence/221-webkit-video-5`, head `1c60100fb7035c124114cf6a21da2ec2480edf7d`. The head is one commit on `origin/main` (built with `git commit-tree`) whose tree is the tree of `dfe39761a` without `.planning/`; source code equals `c1b06022c`. Conclusion `success`, completed 2026-12-14T11:26:00Z. Every job concluded `success`: `webkit-video` (job 151578577238), e2e-tests (151578577225), e2e-visual, secret-scan, supabase-types-drift, dependency-audit, sql-lint, supabase-tests, docker-image-build, dev-seed-integration, frontend-and-shared-module-validation, infra-validate, skill-drift-check and node-engine-range-negative-control.

Pushes of branches whose history differs from `main` by thousands of files (`ci-evidence/221-webkit-video`, `-2`, `-3`) started no run; a single commit on `origin/main` does. An evidence tree excludes `.planning/`, as the deployment guide asks for a public push.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The device-state allowlist lacked the player's `video-loopPaused` session key**
- **Found during:** Task 3 (221-full: voter-prefs-tracking 3 failed, 91 did not run)
- **Issue:** plan 221-12's `sessionStorageState('video-loopPaused', false)` writes its key on every page that mounts the Layout's player. `ALLOWED_DEVICE_STATE` did not name it, so every privacy journey failed.
- **Fix:** the key was added to the allowlist's sessionStorage list with a one-line comment, after a red unit row. Then a targeted green run of voter-prefs-tracking, then the full rerun 221-full-2.
- **Files modified:** tests/tests/utils/privacyAllowlists.ts, tests/tests/utils/privacyAllowlists.test.ts
- **Commits:** `8e084e962` (red), `358deb2da` (fix)

**2. [Rule 3 - Blocking] Shallow clone**
- **Found during:** Task 3's `origin/main` diff check
- **Issue:** `git diff origin/main...HEAD` failed with "no merge base", and the plan's count read 0 for that reason, not because the diff was empty.
- **Fix:** `git fetch --unshallow origin`. It touched no working-tree file.

**3. Task 1: A33's stale Status**
- A33 was closed in code by 221-04, but its Status still read `open`. It was flipped with its commit at closure. It is counted as a fix-in-221 row closed by 221-04.

### Process note

- The visual check ran at `11eb786c2`, before the allowlist fix. The fix touches only E2E utility files that the visual project does not load, so the check was not repeated.

## Known Stubs

None.

## Threat Flags

None. The allowlist gains one key, which holds a boolean UI preference and no identifier. The origin check and the tracking-id exclusion are unchanged, and the "does not allow the tracking session id in any store" row still passes.

## Self-Check: PASSED

- FOUND: 221-AUDIT.md with `## Closure`; the three gates print 0, 0 and 1.
- FOUND: tests/e2e-runs/221-15-visual-check/exit = 0; tests/e2e-runs/221-full-2/wrapper-exit = 0, with no VOID marker.
- FOUND commits: 11eb786c2, 8e084e962, 358deb2da.
