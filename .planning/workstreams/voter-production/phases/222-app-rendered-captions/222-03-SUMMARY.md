---
phase: 222-app-rendered-captions
plan: 03
subsystem: frontend
tags: [video, captions, preferences, contrast, security]
requires: []
provides:
  - CAPTION_SIZES, CAPTION_COLOURS, CAPTION_BACKGROUNDS, PLAYBACK_RATES and their types (videoViewerPreferences.ts)
  - VideoViewerPreferences, DEFAULT_VIDEO_VIEWER_PREFERENCES, sanitizeVideoViewerPreferences (videoViewerPreferences.ts)
  - captionStyle, CaptionStyle, CAPTION_TRANSLUCENT_ALPHA, CAPTION_PRESET_COLOURS (captionStyle.ts)
affects: [222-05 VideoCaptions overlay, 222-09 persisted store and VideoSettings dialog, 222-10 player style and speed]
tech-stack:
  added: []
  patterns: [const-array allowlists with includes, frozen Record lookup tables, computed contrast pin in the test]
key-files:
  created:
    - apps/frontend/src/lib/components/video/videoViewerPreferences.ts
    - apps/frontend/src/lib/components/video/videoViewerPreferences.test.ts
    - apps/frontend/src/lib/components/video/captionStyle.ts
    - apps/frontend/src/lib/components/video/captionStyle.test.ts
  modified: []
key-decisions:
  - "Sizes '100' | '125' | '150' | '200' map to 1em/1.25em/1.5em/2em; colours white/yellow on black, black on white; translucent alpha 0.75; defaults '100', white, translucent, speed 1"
  - "captionStyle sanitises its input again, so an unchecked value passed straight from storage still yields only lookup-table values"
  - "DEFAULT_VIDEO_VIEWER_PREFERENCES is frozen; the sanitiser always returns a fresh object"
metrics:
  duration: ~10min
  completed: 2026-12-16
  tasks: 2
  files: 4
---

# Phase 222 Plan 03: Viewer preference model and caption style lookup Summary

One typed viewer-preference model (caption size, colour preset, background, playback speed) with a member-by-member allowlist sanitiser, and a caption style lookup that returns only frozen-table values, forces a solid background under `prefers-contrast: more`, draws an eight-offset plus 2px-blur outline for `none`, and whose 4.5:1 contrast claim is measured by a test with `calcContrast` against the worst-case picture pixel.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | RED: preference sanitising and style tests | 4bdc39065 |
| 2 | GREEN: the two modules | b950eaaa8 |

No refactor commit was needed.

## Verification

- RED: both test files failed on the missing modules.
- GREEN: `yarn workspace @openvaa/frontend test:unit src/lib/components/video` 429/429 (existing tests unchanged).
- `npx eslint` on the four files exit 0; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; `yarn assert:comment-hygiene` 0 violations.
- `grep -c "calcContrast" captionStyle.test.ts` >= 1; `grep -c "Record<Caption" captionStyle.ts` = 4.
- Contrast rows: every preset >= 4.5 at alpha 1 and at 0.75; guard row white at 0.5 < 4.5.
- No E2E run: nothing served imports these modules yet (delta 0 against `220-full-3`).

## Deviations from Plan

**1. [Rule 2 - Security] `captionStyle` re-sanitises its argument**
- **Found during:** Task 2
- **Issue:** the contract types `prefs` as already sanitised, but a caller could hand it a raw stored value cast to the type; a lookup on an unknown key would yield `undefined` (or a prototype member) in a style.
- **Fix:** `captionStyle` runs `sanitizeVideoViewerPreferences` on its input first; a test passes a CSS-injection colour and checks nothing of it comes back.
- **Commit:** b950eaaa8

## Threat Flags

None: no new surface; T-222-02 is mitigated here (allowlist sanitiser, lookup-only style, injection test case). T-222-10 is enforced in plan 10.

## Known Stubs

None.

## Self-Check: PASSED
