---
phase: 222-app-rendered-captions
plan: 13
subsystem: e2e
tags: [voiceover, guidepup, screen-reader, video, VIDEO-08, D-12, D-19]
requires:
  - 222-12 the seek slider and the walk helpers of perm-question-video.spec.ts
provides:
  - "Exact devDependencies @guidepup/guidepup 0.41.0, @guidepup/playwright 0.21.0, @guidepup/setup 0.30.0 (operator-approved)"
  - "Guidepup harness tests/tests/utils/voiceOver.ts: voiceOverLoggedTest, expectSpoken, expectSpokenAfter, tabTo, findUntil, nextUntil, spoken-log attachment"
  - "Projects behind PLAYWRIGHT_VOICEOVER: voiceover-video-setup -> voiceover-warmup -> voiceover, with voiceover-video-teardown; the config refuses the variable without a named --project"
  - "tests/tests/specs/voiceover/video.voiceover.spec.ts: five VoiceOver tests of the video player"
  - "scripts/assert-voiceover-wiring.mjs + root assert:voiceover-wiring, added to lint:check"
  - "Root scripts test:e2e:voiceover and test:e2e:voiceover:setup"
affects: [222-15 runs the VoiceOver walk on the operator's Mac, 222-16 full run]
tech-stack:
  added: ["@guidepup/guidepup 0.41.0", "@guidepup/playwright 0.21.0", "@guidepup/setup 0.30.0 (pulls @guidepup/record and ffmpeg-static, whose build script stays disabled)"]
  patterns: [env-gated opt-in projects kept out of BASE_PROJECTS with a named-project guard, a second project reusing a perm pair's own teardown file]
key-files:
  created:
    - tests/tests/utils/voiceOver.ts
    - tests/tests/setup/voiceover/voiceover-warmup.setup.ts
    - tests/tests/setup/voiceover/voiceover-video.setup.ts
    - tests/tests/specs/voiceover/video.voiceover.spec.ts
    - tests/scripts/voiceover-setup.mjs
    - scripts/assert-voiceover-wiring.mjs
  modified:
    - package.json
    - yarn.lock
    - tests/playwright.config.ts
    - tests/README.md
key-decisions:
  - "The voiceover teardown project runs perm-question-video.teardown.ts instead of a new voiceover-video.teardown.ts: a second teardown file declaring the prefix e2e-perm-qvid- trips the config's teardown-prefix-uniqueness guard (the analytics-standalone projects reuse their perm pair's files the same way)"
  - "PLAYWRIGHT_VOICEOVER is refused in a run that names no projects: the setup replaces app_settings outside the perm chain, so the gated projects must never run alongside it"
  - "The VoiceOver projects are kept out of BASE_PROJECTS, so the terminal closed-project node never waits for them"
  - "voiceover-video-setup seeds without a candidate session (the walk is a voter's) and clears test- and e2e-perm- rows first, as the perm setup does; voiceover-warmup therefore depends on it and no longer on auth-setup"
  - "q1 is served the eight-second clip in the VoiceOver walk, so its ten-second cue stays drawn while the video plays"
metrics:
  duration: about 20 min
  completed: 2026-12-17
  tasks: 3
  files: 10
---

# Phase 222 Plan 13: Guidepup VoiceOver harness and the video VoiceOver walk Summary

The VoiceOver harness from the closed PR #946 is on the branch behind `PLAYWRIGHT_VOICEOVER`, with the three operator-approved Guidepup packages pinned exactly, a seed of its own outside the perm chain, and five VoiceOver tests of the video player ready for the operator's Mac in plan 15. The default suite declares the same 148 projects as `220-full-3`.

## Operator verdicts (Task 1)

Recorded verbatim from the orchestrator's brief (Kalle, 2026-12-17): "install exactly @guidepup/guidepup@0.41.0, @guidepup/playwright@0.21.0, @guidepup/setup@0.30.0, exact pins (no ^/~)".

| Package | Verdict | Version |
| ------- | ------- | ------- |
| `@guidepup/guidepup` | approved | 0.41.0 |
| `@guidepup/playwright` | approved | 0.21.0 |
| `@guidepup/setup` | approved | 0.30.0 |

None of the three declares an install script (checked in `node_modules`: no `install`/`postinstall`); `@guidepup/setup` provides the `guidepup` binary with the `setup` and `install` commands the setup script calls.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Operator approval of each package | (answered before execution) |
| 2 | Install, harness port, gated projects, video VoiceOver spec, wiring guard, README rows | 0b2edf2f2 |
| 3 | Default suite unchanged; gated listing | (checks only) |

## Spec titles (verbatim)

- `VoiceOver speaks each video control with its name and role, and the seek slider with its value`
- `VoiceOver names the settings dialog and each option group, and focus returns to the settings button when it closes`
- `VoiceOver does not speak caption text while captions play`
- `VoiceOver reads the transcript region`
- `VoiceOver speaks the description of a video without speech`

## Verification

- `yarn install --immutable` passes; `package.json` holds `"@guidepup/guidepup": "0.41.0"`, `"@guidepup/playwright": "0.21.0"`, `"@guidepup/setup": "0.30.0"`.
- `yarn typecheck:tests` clean; eslint on the harness, setups, spec, guard and setup script clean; `yarn assert:declared-imports`, `yarn assert:comment-hygiene`, `yarn assert:declared-binaries` 0 violations.
- `yarn assert:voiceover-wiring` 0 violations; with the gate and the guard removed by a temporary edit it reported 3 violations (no conditional, no named-project guard, four projects leaked into the default listing), then 0 again after the restore.
- `yarn assert:video-webkit-wiring` still 0.
- Default listing (no variable): 148 projects, the same set of names as `tests/e2e-runs/220-full-3/results.json` (148; the plan's 147 is a miscount). Nothing added, nothing removed.
- Gated listing `PLAYWRIGHT_VOICEOVER=1 ... --list --project voiceover`: 152 projects declared (148 + the four VoiceOver projects); the run's closure lists data-setup-base, data-teardown-base, voiceover-video-setup, voiceover-video-teardown, voiceover-warmup and exactly five `video.voiceover.spec.ts` tests. The ranking spec of the PR was not ported.
- `PLAYWRIGHT_VOICEOVER=1 ... --list` with no `--project` stops at config load with the guard's message.
- `yarn test:unit`: 27/27 tasks.
- No E2E run: no default project, spec or served source changed, and the gated projects need macOS (they run in plan 15).
- Deltas against `220-full-3`: none in the default suite.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Teardown project reuses the perm pair's teardown file**
- **Found during:** Task 2
- **Issue:** a new `voiceover-video.teardown.ts` would declare `const PREFIX = 'e2e-perm-qvid-'`, which the config's teardown-prefix-uniqueness guard refuses at load (collision with `perm-question-video.teardown.ts`).
- **Fix:** `voiceover-video-teardown` runs `perm-question-video.teardown.ts`, as the analytics-standalone teardown runs its perm pair's file. The file `voiceover-video.teardown.ts` of the plan's file list was not created.
- **Commit:** 0b2edf2f2

**2. [Rule 2 - Correctness] Named-project guard for PLAYWRIGHT_VOICEOVER**
- **Found during:** Task 2
- **Issue:** with the variable set and no `--project`, the VoiceOver setup would replace `app_settings` (and clear `test-` rows) in the middle of the perm chain.
- **Fix:** the config refuses the variable in a run that names no projects (the analytics-standalone guard's form), and the wiring guard checks that the refusal stays.
- **Commit:** 0b2edf2f2

**3. [Rule 1 - Bug] The transcript toggle is the top bar's, not the player's**
- **Found during:** Task 2
- **Issue:** the main layout hides the player's own transcript control (`hideControls={['transcript']}`); the toggle is `VideoTranscriptAction` in the banner.
- **Fix:** the transcript test tabs to the banner's "Show video as text" button; the controls test walks the player's seven buttons and the slider.
- **Commit:** 0b2edf2f2

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/utils/voiceOver.ts, tests/tests/setup/voiceover/voiceover-warmup.setup.ts, tests/tests/setup/voiceover/voiceover-video.setup.ts, tests/tests/specs/voiceover/video.voiceover.spec.ts, tests/scripts/voiceover-setup.mjs, scripts/assert-voiceover-wiring.mjs
- FOUND: commit 0b2edf2f2
