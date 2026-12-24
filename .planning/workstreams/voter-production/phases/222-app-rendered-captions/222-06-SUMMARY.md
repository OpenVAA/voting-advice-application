---
phase: 222-app-rendered-captions
plan: 06
subsystem: frontend-video
tags: [video, captions, i18n, data-seam, VideoController]
requires:
  - 222-01 resolveVideoContent, StoredVideoField, ResolvedVideoContent
provides:
  - VideoController.load(content: StoredVideoField | null | undefined, options) resolving stored video content once
  - Video.load / VideoProps on ResolvedVideoContent; track srclang from the caption file
affects: [222-07 dev-seed video writer, 222-08 app-rendered captions in Video.svelte, Phase 223 content-page video block]
tech-stack:
  added: []
  patterns: [resolve-once at the controller, refused content reported and never reaches the player]
key-files:
  created: []
  modified:
    - packages/app-shared/src/data/customData.type.ts
    - packages/app-shared/src/data/localized.type.ts
    - apps/frontend/src/lib/api/base/dataWriter.type.ts
    - apps/frontend/src/lib/contexts/layout/VideoController.svelte.ts
    - apps/frontend/src/lib/contexts/layout/VideoController.svelte.test.ts
    - apps/frontend/src/lib/contexts/layout/layoutContext.type.ts
    - apps/frontend/src/lib/components/video/Video.type.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts
    - apps/frontend/fontUtilities.test.ts
  deleted:
    - apps/frontend/src/lib/api/utils/translateVideoContent.ts
key-decisions:
  - "VideoController.load resolves stored video with getLocale() and getDefaultLocale() at load time (a locale switch is a full reload); invalid content warns once, reports `Invalid video content: <issue paths>` through reportClientError and returns false without calling the player"
  - "Optional player props travel in load's options object next to autoshow and are spread over the resolved content"
  - "The three route call sites needed no change: svelte-check accepts `customData.video` (now StoredVideoField) as load's argument"
  - "Video.svelte no longer reads the component context's locale; the track's srclang is captions.lang"
metrics:
  duration: about 25 min plus a 31-min targeted E2E run
  completed: 2026-12-16
  tasks: 3
  files: 12
---

# Phase 222 Plan 06: Data seam for stored video content Summary

`custom_data.video` is typed as the stored field (`StoredVideoField`), resolved once per load in `VideoController.load` with `resolveVideoContent` for the current and default locale, and the player takes the resolved shape, its native track marked with the caption file's own language. `translateVideoContent`, `VideoContent` and `LocalizedVideoContent` are gone (A23, the `srclang` half of A21).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Controller resolution tests (5 new cases) | 0e4c4e5d4 |
| 1 GREEN | Type switch, resolution in `VideoController.load`, helper deleted | d673b61f6 |
| 2 | Player on `ResolvedVideoContent`, `srclang={captions?.lang}`, srclang test | 437936a6f |
| 3 | Gates and targeted run (plus the unit-gate fix below) | f9736f491 |

## Verification

- RED: the 5 new controller cases failed (player received the raw stored value; nothing reported); GREEN: 12/12.
- `yarn workspace @openvaa/frontend test:unit src/lib/components/video src/lib/contexts`: 51 files, 1301 tests green.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn typecheck:tests` exit 0. `yarn assert:comment-hygiene` 0 violations.
- `yarn lint:check`: every step green, with `@openvaa/supabase#typecheck` run outside turbo (`cd apps/supabase && DENO_CERT=... yarn typecheck`, green): turbo does not pass `DENO_CERT` to the task, so inside turbo `deno check` cannot reach npm through the proxy (environment only).
- `yarn test:unit`: 27/27 tasks green (after `openvaa-stack-up`; the stack was down and dev-seed's integration test needs it).
- Grep gates: no `LocalizedVideoContent`/`translateVideoContent` anywhere, no bare `VideoContent` in app-shared or frontend sources, `srclang={locale}` 0, `srclang={captions?.lang}` 1.
- Targeted E2E `tests/e2e-runs/222-06-perm-question-video` at f9736f491: wrapper exit 0, no VOID marker, 538 passed, 0 failed, 0 flaky, 0 did not run, 103 projects. `perm-question-video` 18 -> 18 (delta 0) against `220-full-3`; every project's count equals `220-full-3`; no title added or removed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Font utility gate read a Svelte style directive as a class**
- **Found during:** Task 3 (`yarn test:unit`)
- **Issue:** `fontUtilities.test.ts` flagged `style:font-size={…}` in `VideoCaptions.svelte` (added by 222-05) as an undeclared `font-size` utility class; the token regex excluded only word, `@` and `-` before `font-`.
- **Fix:** the lookbehind also excludes `style:`; a variant class such as `hover:font-medium` is still checked.
- **Files modified:** apps/frontend/fontUtilities.test.ts
- **Commit:** f9736f491

## Notes for later plans

- `ResolvedVideoContent` carries `noSpeech` and `description`; `Video.svelte` does not destructure them yet, so if passed as component props they would land on the root `div` through `restProps`. Nothing passes them as props today (Layout mounts `<Video>` without content and loads through the controller); plan 07/08 handle `noSpeech`.
- `hasContent` in `Video.svelte` still requires `captions`, so a `noSpeech` video stays hidden until plan 07/08.

## Requirement status

VIDEO-06 stays Pending: later plans of this phase still carry it.

## TDD Gate Compliance

RED `test(222-06)` 0e4c4e5d4 precedes GREEN `feat(222-06)` d673b61f6.

## Known Stubs

None.

## Threat Flags

None: the trust boundary (stored jsonb -> player) is the one the plan's threat model names; T-222-07/09/11 are mitigated by the schema parse in `load`, the false return, and the report, each pinned by the controller test.

## Self-Check: PASSED
