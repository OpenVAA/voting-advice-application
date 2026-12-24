---
phase: 221-video-audit-and-player-rework
plan: 02
subsystem: video
tags: [video, settings, app-shared, schema, docs]
requires: []
provides:
  - "videoSettings.ts: VIDEO_START_MODES / VideoStartMode ('autoplay' | 'click'), VIDEO_ALIGNMENTS / VideoAlignment (nine points)"
  - "VideoContent: optional aspectRatio, waitingSources and alignment"
  - "DynamicSettings.video { waitingLoop: boolean; startMode: VideoStartMode }, defaults { waitingLoop: true, startMode: 'autoplay' }"
  - "StoredSettingsSchema.video strictObject; an unknown startMode parses as absent"
  - "Both app-settings docs pages document video.waitingLoop and video.startMode"
affects: [221-06, 221-07, 221-08, 221-09, 221-10, 221-11, 221-12]
tech-stack:
  added: []
  patterns:
    - "Closed settings vocabulary as `as const` tuple + derived type (headerSettings shape), consumed by z.enum(...).optional().catch(undefined)"
key-files:
  created:
    - packages/app-shared/src/settings/videoSettings.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/data/customData.type.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
decisions:
  - "Video.load() keeps the current aspectRatio as the default when the new content has none, until the fill-mode rework replaces the sizing"
  - "video sits directly after header in DynamicSettings, the defaults, the stored schema and the developers' table"
metrics:
  duration: ~15 min
  completed: 2026-12-13
  tasks: 2
  files: 10
---

# Phase 221 Plan 02: Video Data Model and Settings Summary

This plan adds the per-video fields and project settings the reworked player will read. `VideoContent` now has `waitingSources`, a nine-point `alignment` and an optional `aspectRatio`. `DynamicSettings.video` adds `waitingLoop` (default `true`) and `startMode` (`autoplay` | `click`, default `autoplay`). The stored settings schema checks the new object strictly and treats an unknown `startMode` as absent. Both app-settings docs pages describe the two settings.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Pin the stored video settings schema | 525903684 | storedSettings.schema.test.ts |
| 1 (GREEN) | Video vocabularies, VideoContent fields, DynamicSettings.video, stored schema | 170e35938 | videoSettings.ts, index.ts, customData.type.ts, dynamicSettings(.type).ts, storedSettings.schema.ts, Video.svelte |
| 2 | Document the video settings | d768ea99d | both app-settings `+page.md` |

## Verification

- `yarn workspace @openvaa/app-shared test:unit`: 395/395 passed. The new tests are a LEVEL 2 unknown-key case for `video` and `describe('StoredSettingsSchema — video')` with 5 cases. The existing guard on the shipped defaults also passes now that `video` is in the defaults.
- The RED run failed 6 tests before the implementation.
- `yarn build --filter=@openvaa/app-shared`: OK.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. This needed the Video.svelte fix below.
- `yarn workspace @openvaa/dev-seed test:unit`: 76/77 files passed. The one failure is `tests/integration/default-template.integration.test.ts` (`bulkDelete failed: TypeError: fetch failed`): it is an integration test that needs a running local Supabase, and the stack was down. It has nothing to do with this change, and no dev-seed unit expectation needed `video` added.
- ESLint on the changed files and `prettier --check` on both docs pages: clean.
- All acceptance greps in the plan match. The new source comments have no planning references.
- E2E: none run, as the plan says. No served code reads the new fields yet. Project test-count deltas: 0. Title pins: none.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `Video.svelte` failed to type-check once `aspectRatio` became optional**
- **Found during:** Task 1 (`yarn workspace @openvaa/frontend check`)
- **Issue:** `load(props: VideoContent & OptionalVideoProps)` destructures `aspectRatio` from `{ ...defaults, ...props }` into the `$bindable(1)` prop, which is typed `number`. Once `aspectRatio` was optional, this became `number | undefined` (Video.svelte:543). The plan had expected it to compile.
- **Fix:** Added `aspectRatio` to the "current values as defaults" object in `load()`, the same way `transcript` is handled. A video loaded without a ratio keeps the current box ratio until the later player-rework plans add the fill mode.
- **Files modified:** apps/frontend/src/lib/components/video/Video.svelte
- **Commit:** 170e35938

**2. Note on the unknown-key "list"**
- The test file has no list of levels, only one test per level. So "add `video` to the unknown-key-per-level list" was done by adding a `LEVEL 2: rejects an unknown key inside \`video\`` test. The level enumeration in both the test-file docblock and the `StoredSettingsSchema` docblock now names `video`.

## Known Stubs

None. The defaults are additive. `waitingSources`, `alignment` and `DynamicSettings.video` have no reader yet, by design: plans 06–12 wire them.

## Requirements

VIDEO-03 and VIDEO-04 are listed in the plan's frontmatter, but this plan only lays the data model for them. Both stay **Pending** in REQUIREMENTS.md and close later in the phase.

## TDD Gate Compliance

RED `test(221-02)` 525903684, then GREEN `feat(221-02)` 170e35938. No refactor commit was needed.

## Self-Check: PASSED

- FOUND: packages/app-shared/src/settings/videoSettings.ts
- FOUND: 525903684, 170e35938, d768ea99d
