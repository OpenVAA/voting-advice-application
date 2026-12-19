---
phase: 222-app-rendered-captions
plan: 04
subsystem: frontend
tags: [video, captions, vtt, transcript, fetch, security]
requires:
  - 222-02 (Cue, CueNode, ParsedCaptions, parseCaptions, cueNodesToText, decodeCaptionBytes)
provides:
  - serializeVtt (captions/serializeVtt.ts)
  - activeCues, findCueIndex (captions/activeCues.ts)
  - buildTranscriptBlocks (captions/transcriptBlocks.ts)
  - loadCaptionCues, CaptionLoadError, CaptionLoadErrorReason, LoadCaptionCuesOptions, MAX_CAPTION_BYTES (captions/loadCaptionCues.ts)
  - pictureRect, PictureRect (videoSizing.ts)
affects: [222-05 overlay placement, 222-08 player wiring]
tech-stack:
  added: []
  patterns: [binary search on cue start, streamed capped body read raced against an abort promise, node-tree trim/strip without mutating the input]
key-files:
  created:
    - apps/frontend/src/lib/components/video/captions/serializeVtt.ts
    - apps/frontend/src/lib/components/video/captions/serializeVtt.test.ts
    - apps/frontend/src/lib/components/video/captions/activeCues.ts
    - apps/frontend/src/lib/components/video/captions/activeCues.test.ts
    - apps/frontend/src/lib/components/video/captions/transcriptBlocks.ts
    - apps/frontend/src/lib/components/video/captions/transcriptBlocks.test.ts
    - apps/frontend/src/lib/components/video/captions/loadCaptionCues.ts
    - apps/frontend/src/lib/components/video/captions/loadCaptionCues.test.ts
  modified:
    - apps/frontend/src/lib/components/video/videoSizing.ts
    - apps/frontend/src/lib/components/video/videoSizing.test.ts
key-decisions:
  - "serializeVtt escapes every `>` (not only `-->`), so no payload line can form any arrow the lenient parser accepts; a cue whose payload is empty after dropping blank lines is not written"
  - "findCueIndex is a binary search on `start` (findCue semantics: last cue starting at or before t, -1 before the first); activeCues scans only up to that index"
  - "buildTranscriptBlocks trims each cue's node tree at both edges and strips the continuation dash from the deepest last text node, so a dash inside `<i>` also continues; adjacent top-level text nodes are merged after a join"
  - "loadCaptionCues: content-length precheck, then a reader loop raced against an abort promise; the abort listener is removed in `finally`; fetch is called with the caller's signal and default credentials"
  - "pictureRect treats a media ratio equal to the box ratio as the full box (width 100, height 100)"
metrics:
  duration: ~20min
  completed: 2026-12-16
  tasks: 2
  files: 10
---

# Phase 222 Plan 04: Cue helpers Summary

A VTT serializer whose output reads back to the same cues and cannot be broken out of, a time-only active-cue lookup, transcript paragraphs built from cue nodes (no HTML), a guarded caption fetch with a 1 MiB streamed cap and typed errors, and the picture rectangle of a letterboxed video.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | RED: helper tests | 1e979de7f |
| 2 | GREEN: the helpers | 4f231b302 |

No refactor commit was needed.

## Verification

- RED: the four new test files failed on their missing modules and the `pictureRect` describe on the missing export (7 failures), nothing else.
- GREEN: `yarn workspace @openvaa/frontend test:unit src/lib/components/video` 493/493 (the eight fixtures round-trip deep-equal with 0 skipped; arrow, blank-line and smuggled-timing-line cues keep their cue count; activeCues equals a brute-force filter at 0.25x, 1x and 2x steps).
- `npx eslint apps/frontend/src/lib/components/video` exit 0; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; `yarn assert:comment-hygiene` 0 violations.
- `grep -c "export function pictureRect" videoSizing.ts` = 1; `MAX_CAPTION_BYTES` and `parseCaptions(decodeCaptionBytes(` present in `loadCaptionCues.ts`.
- No E2E run: nothing served imports these modules yet (delta 0 against `220-full-3`). `videoCues.ts` and every component are untouched.

## Deviations from Plan

**1. [Rule 1 - Test bug] The content-length "without reading" test pulled on construction**
- **Found during:** Task 2
- **Issue:** a `ReadableStream` with the default high-water mark of 1 calls `pull` on construction, so the test's "never pulled" assertion failed whatever the implementation did.
- **Fix:** the stub stream uses `{ highWaterMark: 0 }`, so a pull happens only on a read.
- **Files modified:** captions/loadCaptionCues.test.ts
- **Commit:** 4f231b302

**2. [Rule 2 - Hardening] Abort listener removed after the read**
- The read loop's abort listener is removed in `finally`, so a long-lived signal reused across loads does not accumulate listeners.

Tests beyond the behaviour block (exact-cap body accepted, abort during the read, network failure, fetch receives the URL and signal, markup and entity round trip, smuggled timing line) were added to pin the contract.

## Threat Flags

None. T-222-03 (content-length precheck and streamed cap, both tested), T-222-06 (all `&<>` escaped, blank payload lines dropped, cue-count tests) and the T-222-04 abort half (`aborted` before and during the read) are mitigated as planned; the load-token check stays with plan 08.

## Self-Check: PASSED
