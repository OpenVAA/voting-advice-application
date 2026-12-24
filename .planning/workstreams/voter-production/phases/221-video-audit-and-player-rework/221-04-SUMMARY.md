---
phase: 221-video-audit-and-player-rework
plan: 04
subsystem: testing
tags: [playwright, e2e, ffmpeg, webm, vp9, h264, dev-seed, video]

requires:
  - phase: 221-02
    provides: VideoContent.waitingSources, optional aspectRatio, VideoAlignment
provides:
  - tiny generated media fixtures (VP9 WebM + H.264 MP4 for a 16:9 main, a 9:16 loop and a 0.8 main; one-cue VTT; JPEG poster) with their ffmpeg commands
  - serveVideoMedia(page, { overrides?, hold? }) answering /e2e-placeholder/** from the fixtures, overrides and hold keyed on the clip label
  - VideoFixture.playButton / loopToggle / loop locators and testIds.shared.videoPlayButton / videoLoopToggle / videoLoop
  - perm-question-video seed carriers for the three shapes (q1 configured 16:9, q3 waiting loop, q5 fitted 0.8)
  - proof test that the q1 main video loads the served clip's metadata
affects: [221-10, 221-11, 221-12, 221-13, 221-14]

tech-stack:
  added: []
  patterns:
    - "Media for E2E is served by page.route + route.fulfill({ path }) from a static label-to-file table; no path is built from the URL"
    - "A clip label (basename without extension) keys overrides and holds so they apply to the WebM and the MP4 source alike"

key-files:
  created:
    - tests/tests/fixtures/media/README.md
    - tests/tests/fixtures/media/main-16x9.webm
    - tests/tests/fixtures/media/main-16x9.mp4
    - tests/tests/fixtures/media/loop-9x16.webm
    - tests/tests/fixtures/media/loop-9x16.mp4
    - tests/tests/fixtures/media/main-0p8.webm
    - tests/tests/fixtures/media/main-0p8.mp4
    - tests/tests/fixtures/media/one-cue.vtt
    - tests/tests/fixtures/media/poster.jpg
  modified:
    - tests/tests/fixtures/shared/video.fixture.ts
    - tests/tests/utils/testIds.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts

key-decisions:
  - "221-04: Playwright route.fulfill({ path }) with a plain 200 is enough for Chromium to load fixture media; no Range/206 handling was needed"
  - "221-04: serveVideoMedia overrides are typed to the fixture clip stems (VideoClipStem), not free strings, so an override can only name a generated file"

patterns-established:
  - "serveVideoMedia in a file-level beforeEach for any spec on a seed with /e2e-placeholder/ video URLs"

requirements-completed: []

duration: 50min
completed: 2026-12-13
---

# Phase 221 Plan 04: E2E media fixtures and serving Summary

**The perm-question-video specs now get real media. Tiny generated VP9 and H.264 clips, a one-cue VTT and a poster answer the seed's `/e2e-placeholder/**` URLs through `serveVideoMedia`, whose overrides and hold are keyed on the clip label. The seed now has the configured-ratio, waiting-loop and fitted shapes, and a new test shows that q1 loads the served 320x180 clip's metadata.**

## Performance

- **Duration:** about 50 min, of which about 45 min were the two targeted E2E runs (each runs the perm chain)
- **Started:** 2026-12-13T14:31Z
- **Completed:** 2026-12-13T15:25Z
- **Tasks:** 3/3
- **Files modified:** 13 (9 created, 4 modified)

## Accomplishments

- Eight media fixtures, each under 60 KB (largest is `main-0p8.webm` at 18.6 KB). ffprobe shows `320,180` for both `main-16x9` files, `180,320` for both `loop-9x16` files and `288,360` for both `main-0p8` files. The main clips carry a silent Opus or AAC track. The README lists every ffmpeg command.
- `serveVideoMedia(page, { overrides?, hold? })` maps the basename through a static table. `q1`/`q3` get `main-16x9`, `q5` gets `main-0p8`, `<q>-loop` gets `loop-9x16`, `<q>.vtt` gets `one-cue.vtt` and `<q>-poster.jpg` gets `poster.jpg`. The content type comes from the extension, and anything unmapped gets a 404. The extension is stripped before the `overrides` lookup and the `hold` comparison, and `release()` lets held responses through.
- New locators: `playButton`, `loopToggle` and `loop` on `VideoFixture`. New testids: `video-play-button`, `video-loop-toggle` and `video-loop`. Plans 10–13 will add the components that carry them.
- `placeholderVideo(label, { waitingSources?, aspectRatio?: number | null, alignment? })`. q1 is unchanged (configured 16:9). q3 gains `waitingSources` (`q3-loop.webm` and `q3-loop.mp4`). q5 has `aspectRatio: null`, so the key is omitted and the box is fitted. All titles are unchanged.
- The spec has a file-level `test.beforeEach(... serveVideoMedia(page))` and a new test, `q1 main video loads its metadata from the served media`.

## Task Commits

1. **Task 1: media fixtures, serveVideoMedia, locators, testids**: `f127db0e2` (test)
2. **Task 2: seed carriers, file-level media serving, metadata proof test**: `27026fca4` (test, `[package]`)
3. **Task 3: targeted green run**: no commit (run only)

## E2E Evidence

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-04-perm-question-video-red` | `f127db0e2` + the uncommitted seed and new test, no `beforeEach` | 1 | 482 passed, 1 failed: only the new test (`expect.poll` received `false`, because the media was not served). Red as intended. |
| `tests/e2e-runs/221-04-perm-question-video-aborted` | `27026fca4` | 130 | Stopped by me (SIGTERM) during setup, before any spec ran: I had set a 10-minute background timeout on a ~22-minute run. The wrapper's restore finished `ok`. This is not evidence either way. |
| `tests/e2e-runs/221-04-perm-question-video` | `27026fca4` | 0 | **483 passed**, 0 failed, 0 did not run, no VOID marker (21.9 min) |

- **Delta vs 218-full:** perm-question-video goes from 4 to 5 tests (+1). Run with its perm chain, 483 tests executed (218-02's run executed 482 for the project's 4).
- **New title pin:** `perm-question-video (voter visibility matrix — unauthenticated) › q1 main video loads its metadata from the served media`
- The four existing titles are byte-identical: `git diff` shows no removed `test('` line.
- **Media serving form:** plain `route.fulfill({ path, contentType })` with a 200. Chromium loaded metadata without Range/206 support, so the fallback was not needed.

## Verification

- `yarn typecheck:tests` passed. eslint passed on the fixture, testIds and spec. prettier check passed. `yarn assert:comment-hygiene` found 0 violations.
- `yarn workspace @openvaa/dev-seed test:unit`: 77 files, 1283 tests passed. There is no snapshot of this template.

## Decisions Made

- `overrides` values are typed `VideoClipStem` (`'main-16x9' | 'loop-9x16' | 'main-0p8'`) rather than `string`. The plan's `{ q1: 'main-0p8' }` form still type-checks, and an override can only name a generated file. This tightens threat T-221-04-01.
- The hold applies to every extension of a label, including `<label>.vtt` (also basename `q5`). The poster (`q5-poster`) is a separate label.
- The main `<video>` has no testid, so the new test uses a `video` tag sub-locator scoped to the testid'd Video root, with the repo's `// reason:` + `eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators` form (as in `perm-hide-hero.spec.ts`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Stale line reference in the spec docblock**
- **Found during:** Task 2
- **Issue:** the spec docblock cited `video.fixture.ts:62-72`, and Task 1's additions to that file moved those lines. It also said the locators were "testid-only", which the new scoped sub-locator qualifies.
- **Fix:** the docblock now points to `expectVideo` in video.fixture.ts and says "testid-anchored". It also lists the mobile slice it had left out.
- **Files modified:** tests/tests/specs/perm/perm-question-video.spec.ts
- **Commit:** `27026fca4`

### Process note

- One green attempt was stopped during setup because I had set its background timeout too short (see the aborted row above). It was rerun with a 60-minute limit. Nothing was retried for a red result.

## Requirements

VIDEO-03, VIDEO-04 and VIDEO-05 are **not** ticked. This plan builds their test infrastructure only. The behaviours (no shift on load, the waiting loop, a usable control after `play()` rejection) are proven by plans 10–13.

## Known Stubs

None. The three testids (`video-play-button`, `video-loop-toggle`, `video-loop`) are not rendered by any component yet. That is intentional: the components that carry them come in later plans of this phase, and no test uses the locators yet.

## Self-Check: PASSED

- All 9 created files exist, and both commits `f127db0e2` and `27026fca4` are in `git log`.
