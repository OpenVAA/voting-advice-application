---
phase: 222-app-rendered-captions
plan: 05
subsystem: frontend
tags: [video, captions, svelte, accessibility, security]
requires:
  - 222-02 (Cue, CueNode, parseCueText)
  - 222-03 (VideoViewerPreferences, captionStyle)
  - 222-04 (activeCues, PictureRect)
provides:
  - CueText component (video/CueText.svelte, CueTextProps)
  - VideoCaptions component (video/VideoCaptions.svelte, VideoCaptionsProps)
  - both exported from the video barrel
affects: [222-08 player wiring, 222-09 settings sample]
tech-stack:
  added: []
  patterns: [recursive snippet renderer with text interpolation only, style directives fed only from lookup values, CSS custom property for the controls lift]
key-files:
  created:
    - apps/frontend/src/lib/components/video/CueText.svelte
    - apps/frontend/src/lib/components/video/CueText.type.ts
    - apps/frontend/src/lib/components/video/CueText.svelte.test.ts
    - apps/frontend/src/lib/components/video/VideoCaptions.svelte
    - apps/frontend/src/lib/components/video/VideoCaptions.type.ts
    - apps/frontend/src/lib/components/video/VideoCaptions.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/video/index.ts
key-decisions:
  - "CueText adds no wrapper element: it renders a fragment so the parent (overlay cue block, transcript paragraph, settings sample) owns layout and `white-space`"
  - "VideoCaptions lift values: `--video-captions-lift` is 4.5rem while `liftForControls`, 0.75rem otherwise; the bottom stack reads it with `bottom-(--video-captions-lift)` and transitions `bottom` except under reduced motion"
  - "Overlay base size `text-lg leading-snug`; cue `font-size` from `captionStyle` is in em relative to it"
  - "Root rect is applied as inline percent left/top/width/height, defaulting to the full box; the top stack starts at `top-[3.1rem]` inside the rect"
metrics:
  duration: ~15min
  completed: 2026-12-16
  tasks: 2
  files: 7
---

# Phase 222 Plan 05: CueText and VideoCaptions Summary

An HTML-free recursive cue renderer (`CueText`: text by interpolation, `i`/`b`/`u` built by Svelte) and the app-drawn caption overlay (`VideoCaptions`: `aria-hidden`, `lang` from the caption file, pointer-events-none, top/bottom stacks over the picture rectangle, bottom lifted above the controls, style from `captionStyle` lookups), both exported from the video barrel and not yet mounted by `Video.svelte`.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | CueText with mount tests | 2274642a1 (RED), 83dba4965 (GREEN) |
| 2 | VideoCaptions overlay with mount and axe tests | 86b744a5c (RED), 6f0eb6bde (GREEN) |

No refactor commit was needed.

## Verification

- RED: `CueText.svelte.test.ts` failed on the missing module; `VideoCaptions.svelte.test.ts` failed all 9 tests (barrel had no `VideoCaptions`).
- GREEN: `yarn workspace @openvaa/frontend test:unit src/lib/components/video` 18 files, 506/506 (4 CueText + 9 VideoCaptions new; existing video tests unchanged).
- Hostile cue `<img src=x onerror=alert(1)><script>x</script>` renders as its literal text with zero elements.
- `npx eslint apps/frontend/src/lib/components/video` exit 0; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; `yarn assert:comment-hygiene` 0 violations.
- Grep gates: `@html` in CueText.svelte 0; `@component` in CueText.svelte 1; `aria-live` in VideoCaptions.svelte 0; `aria-hidden="true"` in VideoCaptions.svelte 1; `VideoCaptions|CueText` in index.ts 4.
- No E2E run: `Video.svelte` does not mount these yet (delta 0 against `220-full-3`).

## Deviations from Plan

**1. [Rule 3 - Lint] `func-style` in the new VideoCaptions test**
- **Found during:** Task 2 verification
- **Issue:** the test's `query` helper was an arrow const; the repo's eslint requires function declarations.
- **Fix:** rewritten as a function declaration; committed with the GREEN commit.
- **Files modified:** VideoCaptions.svelte.test.ts
- **Commit:** 6f0eb6bde

Tests beyond the behaviour block (nested `i > b`, full-box default rect, pointer-events/centring classes) were added to pin the contract. The barrel was rewritten in alphabetical order with the two new exports.

## Threat Flags

None. T-222-01 (no `{@html}`, hostile-cue mount test) and T-222-02 (styles only from `captionStyle` lookups via `style:` directives) are mitigated as planned.

## Self-Check: PASSED

All seven files exist; commits 2274642a1, 83dba4965, 86b744a5c and 6f0eb6bde are in `git log`.
