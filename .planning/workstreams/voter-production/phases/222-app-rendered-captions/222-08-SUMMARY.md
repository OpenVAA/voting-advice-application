---
phase: 222-app-rendered-captions
plan: 08
subsystem: frontend-video, e2e
tags: [video, captions, vtt, srt, accessibility, security, VIDEO-06, A20, A22, A28]
requires:
  - 222-02 parseCaptions / parseCueText
  - 222-04 loadCaptionCues, serializeVtt, findCueIndex, buildTranscriptBlocks, pictureRect
  - 222-05 VideoCaptions, CueText
  - 222-06 ResolvedVideoContent captions { src, lang }
  - 222-07 noSpeech path
provides:
  - Video.svelte draws its own captions from VTT or SRT (fetch tied to the load token, overlay, hidden blob track, cue-based transcript and jump)
  - q1 of perm-question-video stores captions per locale (en VTT with a hostile cue, fi lenient CRLF SRT, no sv file)
  - four caption E2E tests (fi, sv fallback, hostile cue, transcript)
affects: [222-09 settings sample, 222-10 stored preferences in the overlay, 222-11 fullscreen track handover]
tech-stack:
  added: []
  patterns: [AbortController plus load-token check per async load, blob URL revoked on the next load and on destroy, keyed <track> with an attachment that sets mode hidden]
key-files:
  created:
    - tests/tests/fixtures/media/q1-en.vtt
    - tests/tests/fixtures/media/q1-fi.srt
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - apps/frontend/src/lib/components/video/videoCues.ts
    - apps/frontend/src/lib/components/video/videoCues.test.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts
    - tests/tests/fixtures/media/README.md
    - tests/tests/fixtures/shared/video.fixture.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
    - tests/tests/utils/testIds.ts
key-decisions:
  - "Captions are loaded by `load()` and also on mount when content is given as props; `clearCaptions()` aborts the load in flight, empties the cues and revokes the blob URL at the start of every load, so the previous video's native track goes at once"
  - "The native `<track>` is keyed on the blob URL and set to `hidden` by an `{@attach}`; it has no `default` and no `src` until cues load; an empty cue list creates no blob"
  - "The overlay renders while not noSpeech, captions present, not hidden, transcript closed and at least one cue; `rect` is `pictureRect(aspectRatio, mediaRatio)` in ratio sizing once the metadata gives a media ratio, the full box otherwise; `liftForControls` while the play button is not shown"
  - "Generated transcript paragraphs carry `lang` of the caption file"
  - "A failed load other than `aborted` and a truncated parse are each reported once through `reportClientError`; a stale result is dropped by the load-token check"
  - "load() no longer defaults `transcript` to the previous video's: content props belong to the loaded video only"
  - "The fi/sv E2E walk starts at `/<locale>/` and grants the consent prompt by its localized label (`privacy.dataConsentLabel.granted`)"
metrics:
  duration: about 1 h 25 min including two 33-min targeted E2E runs
  completed: 2026-12-16
  tasks: 3
  files: 11
---

# Phase 222 Plan 08: App-rendered captions in the player Summary

The player now fetches the resolved caption file (WebVTT or SRT), parses it and draws the active cues itself with `VideoCaptions`, in the file's language; the native track is fed a generated VTT blob kept `hidden`, and the caption toggle, jump-by-cue and the generated transcript all read the same parsed cues. The `::cue` / `-webkit-media-text-track-*` rules, `buildTranscript` and `findCue` are gone (A20, A28; SRT closes A22; the overlay half of A21).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Fixtures, q1 locale map, four E2E tests, player mount tests | 210421706 |
| 2 GREEN | Captions in the player | 518574124 |
| 3 | Gates and the targeted green run | (runs only) |

## Verification

- RED unit: 10 `Video.svelte.test.ts` cases failed (no overlay, no fetch, no blob track; the caption toggle did nothing without a TextTrack). `skips by skipAmount when the caption file has no cues` and `applies showCaptions given to load()` already passed on the old code (same observable behaviour).
- RED E2E `tests/e2e-runs/222-08-perm-question-video-red` at 210421706: wrapper exit 1, no VOID marker, 540 passed, 4 failed, exactly the four new tests, each because `getByTestId('video-captions')` was not found (fi at `lang`, sv at `lang`, hostile at the top stack, transcript at `toBeVisible`). The fi and sv walks reached q1 with the player visible, so the locale walk itself works. The 20 existing perm-question-video tests passed.
- GREEN unit: `npx vitest run src/lib/components/video` 18 files, 505/505; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; lint chain (`lint:check` with `@openvaa/supabase#typecheck` run directly with `DENO_CERT`) exit 0; `yarn assert:comment-hygiene` 0 violations; `yarn test:unit` 27/27 tasks; `yarn typecheck:tests` exit 0; dev-seed unit 1385/1385.
- Grep gates: `{@html` in Video.svelte 1 (the authored transcript); `default={` 0; `buildTranscript(|findCue(` in videoCues.ts 0; no `textTracks?.[0]?.cues`, `::cue` or `webkit-media-text-track` in Video.svelte; `loadCaptionCues(`, `<VideoCaptions` and `serializeVtt(` present.
- `file tests/tests/fixtures/media/q1-fi.srt`: "SubRip, Unicode text, UTF-8 text, with CRLF line terminators". The README's regeneration lines reproduce both fixtures byte for byte.
- Targeted E2E `tests/e2e-runs/222-08-perm-question-video` at 518574124: wrapper exit 0, no VOID marker, 544 passed, 0 failed, 0 flaky, 0 did not run, 103 projects.
- Deltas against `220-full-3`: `perm-question-video` 20 -> 24 (+4 here; cumulative phase delta +6); every other project unchanged. New title pins (describe `perm-question-video (captions — unauthenticated)`):
  - `fi: q1 draws the Finnish SRT captions itself, in Finnish, with their markup as elements`
  - `sv: q1 falls back to the default locale's captions and marks them with that file's language`
  - `a hostile caption cue is shown as text and adds no element to the page`
  - `the transcript is built from the parsed cues and the caption layer is hidden from assistive tech`
  The 20 existing titles are unchanged.
- No other project targeted: only perm-question-video's pages load video content, and no storage key was added (`voter-prefs-tracking` unaffected).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A loaded video inherited the previous video's transcript**
- **Found during:** Task 2
- **Issue:** `load()` defaulted `transcript` to the current value, so a video without a transcript kept the previous video's authored one and never showed its own cue transcript.
- **Fix:** `transcript` dropped from the defaults; a mount test proves the second video shows its own cue paragraph (red with the old default).
- **Files modified:** Video.svelte, Video.svelte.test.ts
- **Commit:** 518574124

**2. [Rule 3 - Blocking] Test ids for the overlay**
- `testIds.shared` gained `videoCaptions`, `videoCaptionsTop`, `videoCaptionsBottom`, `videoCaptionCue` (tests/tests/utils/testIds.ts, not in the plan's file list), so the specs stay testid-anchored.
- **Commit:** 210421706

**3. [Rule 2 - Completeness] Captions also load for content given at mount**
- The plan wired the fetch into `load()`; a player mounted with content as props would otherwise show no captions at all. `onMount` runs the same `loadCaptions()`.
- **Commit:** 518574124

Small choices within the plan: the fi/sv walk is a spec-local `walkUntilQuestionsIntroIn` (the shared `walkUntilQuestionsIntro` is pinned to `en` and grants consent by its English label); `walkToQuestion` gained a `locale` option, defaulting to `en`, so the existing tests' walks are unchanged.

## Known gaps

- The overlay uses `DEFAULT_VIDEO_VIEWER_PREFERENCES` and no `prefersMoreContrast`; plan 10 wires the stored preferences and the media query.
- Assumption A2 (WebKit loads a `blob:` track at mode `hidden`) is exercised only by CI `webkit-video` (plan 11's early run) and the device walk; the local run is Chromium.

## Requirement status

VIDEO-06 stays Pending: plans 222-10..16 still carry it.

## TDD Gate Compliance

RED `test(222-08)` 210421706 precedes GREEN `feat(222-08)` 518574124.

## Known Stubs

None. `preferences={DEFAULT_VIDEO_VIEWER_PREFERENCES}` is the documented interim until plan 10, not a stub that blocks this plan's goal.

## Threat Flags

None beyond the register. T-222-01 (hostile cue rendered as text in the overlay and the transcript: unit and E2E), T-222-04 (abort plus load token: overlapping-load mount test), T-222-06 (track fed only by `serializeVtt` of parsed cues), T-222-03 (byte and parser caps in `loadCaptionCues`, truncation reported), T-222-14 (blob URL revoked on the next load and on destroy: mount test) are mitigated.

## Self-Check: PASSED
