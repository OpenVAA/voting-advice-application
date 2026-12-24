---
phase: 222-app-rendered-captions
plan: 15
subsystem: frontend
tags: [video, captions, device-walk, voiceover, ios, settings-dialog, VIDEO-08]
requires:
  - 222-14 the device-walk checklist, seed and media scripts
provides:
  - "222-WALK.md sections macOS VoiceOver (V1-V4) and iPhone (I1-I4), every finding with its fix commit"
  - "StepSlider input component (apps/frontend/src/lib/components/input/StepSlider.svelte)"
  - "Video settings dialog: speed and caption size as stepped sliders, colour and background as thumbnails"
  - "Control icons centred; controls drawn over the captions"
affects: [222-16 phase-end runs]
tech-stack:
  added: []
  patterns: [a native range input over option indices with aria-valuetext as the stepped slider, sr-only peer radios behind visible swatches]
key-files:
  created:
    - apps/frontend/src/lib/components/input/StepSlider.svelte
    - apps/frontend/src/lib/components/input/StepSlider.type.ts
    - apps/frontend/src/lib/components/input/StepSlider.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/video/VideoSettings.svelte
    - apps/frontend/src/lib/components/video/VideoSettings.svelte.test.ts
    - apps/frontend/src/lib/components/video/VideoControls.svelte
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/input/index.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/specs/voiceover/video.voiceover.spec.ts
    - tests/tests/fixtures (WebM clips re-encoded)
key-decisions:
  - "Controls are drawn over the captions (operator's ruling): captions already rise above the controls while these show, and no guidance names a winner for the remaining overlap at large caption sizes"
  - "Both English cues showing at once is by design: the fixture's line:0 cue sits in the top stack and the first cue at the bottom"
  - "The stepped slider is a native range input over option indices, so keyboard, VoiceOver and touch drag come from the platform; on iOS it moves by drag, not by a tap on the track"
metrics:
  completed: 2026-12-18
  files: 15
---

# Phase 222 Plan 15: Operator device walks Summary

The macOS VoiceOver walk ran green (12 passed, voiceover-video-20261217-230332) after three fixes: WebM clips WebKit on macOS can play, the browser kept in front during the walk, and the idle "Loading…" hidden from screen readers. The operator walked the iPhone pass on 2026-12-18: rows 1-14 of B3 passed except two defects (control icons off-centre, captions painting over the controls) and a redesign of the settings dialog, all fixed the same day.

## Commits

| What | Commit |
| ---- | ------ |
| WebM test clips as VP9 Profile 0 (V1) | 9a74938f5a |
| Browser kept in front during the VoiceOver walk (V2) | 4107411760 |
| Loading text hidden while nothing loads (V3, red-first unit test) | 1d8d1d3513 |
| Icons centred, controls over captions (I1, I2) | a2f2a39b74 |
| Settings dialog: StepSlider for speed and size, colour and background thumbnails (I4) | e6c9da57f4, c080741846 |
| Walk waits for hydration before its first Next press (W1) | 88ed88e421 |
| Walk records | d009a95978, fce26883b9, 4e5405535f, 5ee3e03fcd, fdef1fed74 |

## Verification

- Frontend unit: 503 files, 13550 tests passed (StepSlider 4, VideoSettings 12).
- Lint, format, frontend check, comment-hygiene guard: exit 0.
- Full local run 222-full-6 (e6c9da57f4): 1111 passed, not void (+1: "phone: each control's icon sits at the centre of its round button"; its red evidence is the probe's 6 px offset before the fix).
- macOS WebKit perm-question-video-webkit: red in 222-15-wk-iphone to -3 (W1, a test that pressed Next before the page hydrated), green in 222-15-wk-iphone-4 (594 passed).
- CI evidence run 50254231058 (5d07f4af0e = tree of 85c3871da6): every job success; webkit-video 594, e2e-tests 1111.

## Deviations

- The iPhone redesign of the settings dialog was not in the plan; the operator asked for it during the walk.
- The VoiceOver spec was updated for the sliders and thumbnails but not re-run: it needs the operator's Mac VoiceOver session.
- The sub-match gauge grid (bff7b251e8) landed in the same window at the operator's request and is outside this plan; its visual baselines were re-taken in 85c3871da6.
