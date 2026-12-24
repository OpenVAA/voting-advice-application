---
phase: 222-app-rendered-captions
plan: 07
subsystem: dev-seed, frontend-video
tags: [video, captions, noSpeech, accessibility, dev-seed, D-03, D-18]
requires:
  - 222-01 StoredVideoFieldSchema (the D-03 noSpeech rule)
  - 222-06 ResolvedVideoContent reaches the player (noSpeech, description)
provides:
  - dev-seed Writer Pass 0d refusing an invalid question or category custom_data.video before bulkImport
  - Video player noSpeech path (no caption control, no track, aria-describedby description, D-18 transcript fallback)
  - q5 of perm-question-video as the noSpeech carrier; two noSpeech E2E tests
affects: [222-08 app-rendered captions in Video.svelte, Admin video editor phase (DB-side check)]
tech-stack:
  added: []
  patterns: [validate-before-write pass in the dev-seed writer, visually hidden description wired by aria-describedby with a $props.id() id]
key-files:
  created:
    - packages/dev-seed/tests/writerVideo.test.ts
  modified:
    - packages/dev-seed/src/writer.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - tests/tests/specs/perm/perm-question-video.spec.ts
key-decisions:
  - "The D-03 flag keeps the name `noSpeech` (as in 222-01's schema)"
  - "Pass 0d reads bulkData's questions and question_categories rows, parses custom_data.video with StoredVideoFieldSchema, and throws `Template \"<name>\": <collection> row \"<external_id>\" has an invalid custom_data.video: <path>: <message>; ...` before bulkImport"
  - "A noSpeech video hides the caption control by appending 'captions' to the controls passed to VideoControls; the caller's hideControls is untouched"
  - "The description element is a `sr-only` <p data-testid=\"video-description\"> in the player root, outside the transcript-hidden video wrapper, id `${$props.id()}-description`"
  - "The transcript fallback renders the description by text interpolation in a <p>, never through sanitizeHtml/{@html}; buildTranscript is skipped for noSpeech"
  - "No database check on custom_data.video in this phase: dev-seed is the only writer today; the Admin video editor phase owns writes and a DB-side check (known gap, T-222-13 accepted)"
metrics:
  duration: about 1 h 50 min including two 34-min targeted E2E runs
  completed: 2026-12-16
  tasks: 3
  files: 6
---

# Phase 222 Plan 07: noSpeech videos, refused on seed and described in the player Summary

The D-03 rule end to end: the dev-seed writer refuses a question or category video with neither captions nor `noSpeech: true` (or a `noSpeech` video without a description) before anything is written, and the player shows a `noSpeech` video without a caption control or text track, its localized description the `<video>`'s accessible description (WCAG 1.2.1), and the description as plain text in the transcript view when no transcript is given (D-18).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Writer, player and E2E tests; q5 becomes the `noSpeech` carrier | 2726173d8 |
| 2 GREEN | Writer Pass 0d and the player's `noSpeech` path | c95d11005 |
| 3 | Gates and the targeted green run | (runs only) |

## Verification

- RED unit: `writerVideo.test.ts` 2 refusal cases failed (nothing refused, `bulkImport` called); the 4 `Video — a noSpeech video` mount cases failed (root hidden, no description, transcript empty); the axe case passed vacuously on the hidden root.
- RED E2E `tests/e2e-runs/222-07-perm-question-video-red` at 2726173d8: wrapper exit 1, no VOID marker, 535 passed, 5 failed, all because the caption-less q5 player stays hidden (`hasContent` still required `captions`):
  1. `video on q1/q3/q5 only; none on q2/q4 or any category intro` — `expect(getByTestId('video')).toBeVisible()` failed at q5: root carries `hidden`.
  2. `fitted q5: the box keeps its size when the video's metadata loads` — `toBeInViewport()` on `getByTestId('video')`: viewport ratio 0.
  3. `phone: the fitted box fills the container width and caps its height at that width` — `toBeInViewport()`: viewport ratio 0.
  4. `noSpeech q5: no caption button and no caption request, and the description describes the video` — `toBeVisible()` on `getByTestId('video')`: hidden.
  5. `noSpeech q5: the transcript toggle shows the description` — `toBeVisible()` on `getByTestId('video')`: hidden.
- The three existing q5 tests were not edited (their bodies are unchanged in 2726173d8); no existing assertion depended on q5's captions (the sizing tests read box geometry only; `serveVideoMedia` still lists q5 among the captioned labels, which only answers requests that are no longer made).
- GREEN unit: `yarn workspace @openvaa/dev-seed test:unit` exit 0; `npx vitest run src/lib/components/video` 512/512; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; lint chain (`lint:check` with `@openvaa/supabase#typecheck` run directly with `DENO_CERT`) exit 0, only pre-existing warnings in untouched files; `yarn assert:comment-hygiene` 0 violations; `yarn test:unit` 27/27 tasks.
- Grep gates: `Pass 0d` in writer.ts 3; `aria-describedby` in Video.svelte 1.
- Targeted E2E `tests/e2e-runs/222-07-perm-question-video` at c95d11005: wrapper exit 0, no VOID marker, 540 passed, 0 failed, 0 flaky, 0 did not run, 103 projects.
- Deltas against `220-full-3`: `perm-question-video` 18 -> 20 (+2); every other project unchanged. Cumulative phase delta +2. New title pins: `noSpeech q5: no caption button and no caption request, and the description describes the video`, `noSpeech q5: the transcript toggle shows the description` (describe `perm-question-video (no speech — unauthenticated)`). The 18 existing titles are unchanged (`grep -c "^  test("` 18 -> 20).
- No other project targeted: only `perm-question-video` carries a video; the all-built-ins case in `writerVideo.test.ts` (and `writerSettingsValidation.test.ts`, which writes every built-in through the writer) proves Pass 0d accepts every other template.

## Deviations from Plan

None - plan executed exactly as written. Small choices within the plan: `placeholderVideo` gained a `captions: false` option so q5 omits the key; the writer test also asserts that at least one built-in template carries a video, so the all-built-ins case cannot pass vacuously; the player test adds a case that a description containing markup renders as text (T-222-12).

## Known gap

No database-side check of `custom_data.video` is added in this phase. Today no writer outside dev-seed writes it; the frontend resolver (222-06) refuses and reports an invalid stored value without touching the player. The Admin video editor phase owns writes and should add the check (T-222-13, accepted).

## Requirement status

VIDEO-06 and VIDEO-08 stay Pending: later plans of this phase (222-08, 222-10..16) still carry them.

## TDD Gate Compliance

RED `test(222-07)` 2726173d8 precedes GREEN `feat(222-07)` c95d11005.

## Known Stubs

None.

## Threat Flags

None: the surfaces are the two the threat model names. T-222-08 mitigated by Pass 0d (unit test asserts `bulkImport` is not called on refusal); T-222-12 mitigated by text interpolation of the description (unit test: markup renders as literal text, no element created).

## Self-Check: PASSED
