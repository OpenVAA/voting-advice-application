---
phase: 222-app-rendered-captions
plan: 14
subsystem: docs
tags: [docs, video, captions, wcag-1.2.5, device-walk, audit, bundle-weight, VIDEO-06, VIDEO-07, VIDEO-08]
requires:
  - 222-01..222-13 the behaviour documented here
provides:
  - "Developers' guide page /developers-guide/configuration/video-content with its navigation entry"
  - "A Videos section on the publishers' additional-data page"
  - "Regenerated component docs: Video, VideoControls, VideoCaptions, CueText, VideoSettings, ModalContainer"
  - "tests/scripts/device-walk-media.sh and tests/scripts/device-walk-seed.ts"
  - "222-DEVICE-WALK.md: Part A macOS VoiceOver run, Part B iPhone pass (14 rows)"
  - "221-AUDIT.md: every row carried to 222 closed with plan and commit"
affects: [222-15 runs the walk from 222-DEVICE-WALK.md, 222-16 full run]
tech-stack:
  added: []
  patterns: [a walk seed script that runs the E2E setup helper outside Playwright, gitignored static media for a device walk]
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/configuration/video-content/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/CueText/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/VideoCaptions/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/video/VideoSettings/+page.md
    - tests/scripts/device-walk-media.sh
    - tests/scripts/device-walk-seed.ts
    - .planning/workstreams/voter-production/phases/222-app-rendered-captions/222-DEVICE-WALK.md
  modified:
    - apps/docs/src/lib/navigation.config.ts
    - apps/docs/src/routes/(content)/publishers-guide/data-collection/additional-data-for-the-voter/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/ (Video, VideoControls, ModalContainer, Input, index, routing map)
    - .gitignore
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
key-decisions:
  - "The device walk seeds with tests/scripts/device-walk-seed.ts, not `yarn db:seed --template perm-question-video --project-id ...e2`: dev-seed never creates a project, so the plain CLI fails on a fresh stack, and its settings pass merges, so settings left by an earlier E2E dataset would reach the walk. The script calls ensureProject and the same setupFromTemplate the setup project uses (settings and customization replaced, test- and e2e-perm- rows cleared)"
  - "The device walk serves q1 and q3 the eight-second clip (as the VoiceOver walk serves q1); the two-second default is too short to walk the slider, the speed and fullscreen by hand"
  - "Bundle weight is judged against the same-method build of the tree before Phase 222 (200ba599c, 600.7 KB): Phase 222 adds 22.6 KB. The 221 baseline of 560.7 KB is a different tree, 40 KB lighter for reasons outside this phase"
metrics:
  duration: about 75 min
  completed: 2026-12-17
  tasks: 3
  files: 19
---

# Phase 222 Plan 14: Video content docs, device-walk checklist, audit closure and bundle weight Summary

A developers' page documents the stored video shape, VTT/SRT captions per locale with the lenient parsing rules, `noSpeech`, the transcript, the viewer settings under `video-viewerPreferences`, fullscreen with the iOS native track and the WCAG 1.2.5 audio-description duty; the publishers' guide says what to prepare per video; the component docs are regenerated; a seed script, a media script and a two-part checklist let the operator run the macOS VoiceOver walk and the iPhone pass in plan 15; every carried audit row is closed; Phase 222 adds 22.6 KB gzip to the question route.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Documentation and component docs | a9a5a34a5 |
| 2 | Device-walk media and seed scripts, the Mac and iPhone checklist | 55222eaf6 |
| 3 | Audit closure (and the bundle measurement, recorded here) | d8b925a84 |

## The plan-15 checklist

`.planning/workstreams/voter-production/phases/222-app-rendered-captions/222-DEVICE-WALK.md`:

- Part 0: pull, `yarn install && yarn build`, `yarn db:start`, a check that `.env` holds the stack keys (names only).
- Part A (macOS VoiceOver): `yarn test:e2e:voiceover:setup` once from a terminal with Full Disk Access, then `yarn test:e2e:voiceover`; expected `[1/10]..[10/10]`, `10 passed`, `playwright exit 0`, run directory `tests/e2e-runs/voiceover-<date>-<time>`; a read-back command and a zip command for the run directory.
- Part B (iPhone): LAN address, a curl check of the Supabase API from the LAN (tunnel fallback), `yarn tsx tests/scripts/device-walk-seed.ts`, `bash tests/scripts/device-walk-media.sh`, the dev server with `PUBLIC_PROJECT_ID`, `PUBLIC_SUPABASE_URL`, `ORIGIN` and `--host 0.0.0.0`, a first-page check; a 14-row table (iOS VoiceOver over every control, the slider, the settings dialog, captions not read, the transcript, native fullscreen captions Finnish on `/fi` and English on `/sv`, Low Power Mode, Increase Contrast, 200 % zoom, the four settings kept after a reload, the three tap zones, the q5 description, model and iOS version); the end steps (`--clean`, `--teardown`, `git status`).

Every command is wrapped at 60 characters and followed by its expected output.

## Bundle weight

Method of 221-SPIKE-NOTES § Weight: `yarn workspace @openvaa/frontend build`, then the gzip (level 9) of every client JS and CSS file in the static-import closure of the client entry and the route's nodes 0, 2, 3, 4 and 22 (`/(voters)/(located)/questions/[questionId]`, same node ids as at 221), from `.svelte-kit/output/client/.vite/manifest.json`.

| Tree | Files | Gzip, question route | Gzip, all client assets |
| ---- | ----- | -------------------- | ----------------------- |
| 221 baseline (`1c33f31aa`, from 221-SPIKE-NOTES) | 72 | 560.7 KB | 776.5 KB |
| Before Phase 222 (`200ba599c`, same method, measured here) | 72 | 600.7 KB | 838.0 KB |
| This plan's head (`d8b925a84`) | 66 | 623.3 KB | 844.4 KB |
| **Phase 222's addition** | -6 | **+22.6 KB** | +6.4 KB |

Phase 222 adds 22.6 KB to the route, within the 50 KB ceiling. Against the 221 figure the head is +62.6 KB, but 40.0 KB of that was already in the tree before Phase 222 started (154 files of other work between `1c33f31aa` and `200ba599c`: branding, the admin editor and other changes), so it is not caused by this phase. The pre-222 figure was measured by checking out `apps/frontend/src`, `apps/frontend/messages` and the five shared packages' `src` at `200ba599c` in the working tree, building, and restoring HEAD; the restored tree rebuilt to the same 623.3 KB.

## Verification

- `yarn workspace @openvaa/docs generate:docs`: exit 0, "Validating documentation links complete"; prettier clean on the new page, the publishers' page and the navigation config; the page holds `noSpeech`, `SRT`, `1.2.5` (4 times), `1.2.3`, `video-viewerPreferences`; the navigation has `video-content`; `git status --short apps/docs` empty after the commit.
- Media script: `bash -n` clean (shellcheck not installed); copy then `--clean` round trip, `q1-fi.srt` present after the copy, `git status --short apps/frontend/static` empty (ignored), refuses to run outside the repository root (exit 2).
- Seed script: run against the local stack, it seeded the three video questions into `00000000-0000-0000-0000-0000000000e2` (q1 caption map en/fi, q3 single file, q5 `noSpeech`); `--teardown` left 0 `e2e-perm-qvid-` questions. eslint and prettier clean, `yarn typecheck:tests` exit 0, `assert:comment-hygiene` and `assert:declared-imports` 0 violations.
- Audit: no carried row reads `open`; each names its 222 plan and commit.
- No E2E run: docs, two walk scripts and planning files; no spec, fixture or served source changed. Deltas against `220-full-3`: none (perm-question-video stays at the phase's cumulative +18).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] A walk seed script instead of the `yarn db:seed` command**
- **Found during:** Task 2, verifying the seed command against `help.ts` and `setupFromTemplate`
- **Issue:** `yarn db:seed --template perm-question-video --project-id 00000000-0000-0000-0000-0000000000e2` cannot create the E2E project (the writer strips `projects`; only `ensureProject` creates it), and its settings pass merges into whatever settings an earlier E2E dataset left, which `setupFromTemplate` replaces on purpose.
- **Fix:** `tests/scripts/device-walk-seed.ts` (`ensureProject`, then `setupFromTemplate('perm-question-video', { extraTeardownPrefix: ['test-', 'e2e-perm-'] })`; `--teardown` runs `runTeardown('e2e-perm-qvid-')`), on the precedent of `tests/scripts/manual-walk-setup.ts`. The checklist uses it.
- **Commit:** 55222eaf6

**2. [Rule 1 - Bug] q1 and q3 served the eight-second clip in the device walk**
- **Found during:** Task 2
- **Issue:** the default clip of q1 and q3 is two seconds long, too short to walk the slider, 1.5x speed and fullscreen by hand.
- **Fix:** the media script copies `main-16x9-8s` as q1 and q3; the checklist's expected values read `… of 0:08`.
- **Commit:** 55222eaf6

**3. [Scope] Generated pages left stale by earlier work regenerated with the plan's pages**
- `generate:docs` also rewrote the Input page (props added by Phase 220's image input), the components index and the routing map (`admin/(protected)/branding/`). They are committed with the plan's pages so `apps/docs` is clean, as the acceptance criterion requires.
- **Commit:** a9a5a34a5

**4. [Rule 1 - Bug] Comment hygiene in the two walk scripts (found after the plan closed)**
- **Found during:** the `yarn lint:check` of the edge-runtime retry work that followed this plan
- **Issue:** `assert:comment-hygiene` (rule 2) refused the wrapped comment lines of `device-walk-media.sh` and `device-walk-seed.ts`; the plan's own check had run before the files were tracked, when the guard did not scan them.
- **Fix:** each comment sentence run on one line; `yarn lint:check` exit 0.
- **Commit:** c5b99e6a1

## Known Stubs

None.

## Threat Flags

None. T-222-24 is mitigated as planned: the media folder is gitignored and the checklist ends with `--clean`.

## Self-Check: PASSED

- FOUND: apps/docs/src/routes/(content)/developers-guide/configuration/video-content/+page.md, tests/scripts/device-walk-media.sh, tests/scripts/device-walk-seed.ts, 222-DEVICE-WALK.md, generated CueText/VideoCaptions/VideoSettings pages
- FOUND: commits a9a5a34a5, 55222eaf6, d8b925a84
