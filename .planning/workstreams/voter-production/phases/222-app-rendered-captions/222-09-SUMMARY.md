---
phase: 222-app-rendered-captions
plan: 09
subsystem: frontend-video, i18n, e2e-privacy
tags: [video, captions, preferences, privacy, localStorage, i18n, accessibility, VIDEO-07, D-04, D-05, D-06, D-20]
requires:
  - 222-03 videoViewerPreferences (option lists, defaults, sanitiser) and captionStyle
  - 222-08 the player's caption overlay (the look the sample copies)
provides:
  - videoViewerPreferences (localStorage `video-viewerPreferences`), readVideoViewerPreferences(), writeVideoViewerPreferences(patch), all through the sanitiser
  - `video-viewerPreferences` on ALLOWED_DEVICE_STATE.localStorage.exact
  - VideoSettings dialog (Modal + four RadioGroups + aria-hidden caption sample; speed only when showCaptionOptions is false) and VideoSettingsDialogProps
  - components.video settings labels in da, en, et, fi, fr, lb, sv
affects: [222-10 settings button, overlay preferences and playback rate wiring]
tech-stack:
  added: []
  patterns: [writable $derived of a prop for immediate local feedback that resyncs when the prop changes, Intl.NumberFormat labels from the component context's locale]
key-files:
  created:
    - apps/frontend/src/lib/components/video/component-stores.svelte.test.ts
    - apps/frontend/src/lib/components/video/VideoSettings.svelte
    - apps/frontend/src/lib/components/video/VideoSettings.type.ts
    - apps/frontend/src/lib/components/video/VideoSettings.svelte.test.ts
  modified:
    - tests/tests/utils/privacyAllowlists.ts
    - tests/tests/utils/privacyAllowlists.test.ts
    - apps/frontend/src/lib/components/video/component-stores.svelte.ts
    - apps/frontend/src/lib/components/video/index.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
key-decisions:
  - "The dialog's props type is `VideoSettingsDialogProps`, not the planned `VideoSettingsProps`: that name is already exported by `Video.type.ts` (the project's start settings) and the barrel's `export *` made the two collide"
  - "The dialog keeps a writable `$derived` copy of `preferences`, so a choice shows at once in the radios and the sample even before the parent passes new preferences back; a new `preferences` prop replaces it"
  - "The sample is a span carrying `data-testid=\"video-settings-sample\"`, `aria-hidden` and the `captionStyle` inline styles, on a neutral backdrop block; `prefersMoreContrast` is false in the sample"
  - "`normalSpeed` is `Normal` in sv, da and lb: three same-as-base exemptions, each 'the same word in <language>'; fr translucent is `Translucide` rather than the English-identical `Semi-transparent`"
metrics:
  duration: about 2 h including two targeted E2E runs (60 min and 36 min)
  completed: 2026-12-16
  tasks: 3
  files: 17
---

# Phase 222 Plan 09: Persisted viewer preferences and the settings dialog Summary

The viewer's caption size, colour, background and playback speed now persist on the device under one sanitised `localStorage` key, `video-viewerPreferences`, which the privacy allowlist names in the same change; and `VideoSettings`, a `Modal` with four labelled radio groups and a live caption sample, edits them, labelled in all seven catalogues. Plan 10 mounts it in the player.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 RED | Allowlist row for `video-viewerPreferences` | 49d879f25 |
| 1 GREEN | Persisted video viewer preferences + allowlist entry | 2f996d2ef |
| 2 RED | VideoSettings mount, behaviour and axe tests | 8af863a73 |
| 2 GREEN | VideoSettings dialog, catalogues, translation key type | 86c231527 |
| 3 | Gates and targeted green runs | (runs only) |

## Verification

- RED allowlist: `privacyAllowlists.test.ts` 1 failed / 23 passed (the new row) at 49d879f25; GREEN 24/24 after the entry.
- Store unit (`component-stores.svelte.test.ts`, `$app/env` mocked to `browser: true`): tampered envelope `captionColour: 'red;}'` reads `white` with the other members kept; `writeVideoViewerPreferences({ playbackRate: 1.5 })` stores and reads 1.5; `{ playbackRate: 3 }` stores and reads 1. 3/3.
- RED dialog: 8/8 failed at 8af863a73 (no export); GREEN 8/8: title and four legends with the current values chosen; yellow calls `onChange` once and turns the sample `rgb(255, 255, 0)`; 1.5x passes the number 1.5; `showCaptionOptions: false` leaves only the speed legend and no sample; `normalSpeed` label, `0.25×`, `150%`; sample `aria-hidden`; Escape closes and calls `onClose`; axe clean while open.
- `yarn test:unit src/lib/components/video src/lib/i18n` 30 files, 3946 passed (after `paraglide:compile`); `yarn assert:i18n-catalog-namespaces` 0 violations; `yarn workspace @openvaa/frontend check` 0 errors 0 warnings; lint chain (turbo lint without `@openvaa/supabase`, then the rest of `lint:check`) exit 0, `@openvaa/supabase` typecheck with `DENO_CERT` exit 0; `yarn assert:comment-hygiene` 0 violations; `yarn test:unit` 27/27 tasks.
- Grep: `video-viewerPreferences` 1 each in `privacyAllowlists.ts` and `component-stores.svelte.ts`; the seven-key grep is 7 in each of the seven catalogues.
- Targeted E2E `tests/e2e-runs/222-09-voter-prefs-tracking` at 86c231527: wrapper exit 0, no VOID marker, 915 passed, 0 failed, 0 flaky, 0 did not run, 124 projects; voter-prefs-tracking 26 passed (the store module loads with the player on every page, so the privacy journeys saw the new key and accepted it).
- Targeted E2E `tests/e2e-runs/222-09-perm-question-video` at 86c231527: wrapper exit 0, no VOID marker, 544 passed, 0 failed, 0 flaky, 0 did not run, 103 projects; perm-question-video 24 passed.
- Deltas against `220-full-3`: none in this plan; voter-prefs-tracking 26 -> 26, perm-question-video 24 -> 24 (cumulative phase delta +6 from plans 07 and 08). No title added or changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Props type renamed to `VideoSettingsDialogProps`**
- **Found during:** Task 2 (svelte-check)
- **Issue:** `Video.type.ts` already exports `VideoSettingsProps` (the project's start mode and waiting-loop settings); the barrel's two `export *` lines became ambiguous.
- **Fix:** the new type is `VideoSettingsDialogProps`, its TSDoc saying why; the existing type is untouched.
- **Files modified:** VideoSettings.type.ts, VideoSettings.svelte
- **Commit:** 86c231527

**2. [Rule 3 - Blocking] Lint fixes in the committed RED test**
- `func-style` and import order: the helper arrows in `VideoSettings.svelte.test.ts` became function declarations in the GREEN commit; no assertion changed.
- **Commit:** 86c231527

The Paraglide output is generated and ignored; `yarn workspace @openvaa/frontend paraglide:compile` was needed before the compiled-messages test saw the new keys.

## Known gaps

- Nothing mounts `VideoSettings` yet and the player still draws captions with `DEFAULT_VIDEO_VIEWER_PREFERENCES` and rate 1; plan 10 adds the button, the overlay preferences and the speed.

## Requirement status

VIDEO-07 stays Pending: plan 222-10 still carries it.

## TDD Gate Compliance

RED `test(222-09)` 49d879f25 precedes GREEN `feat(222-09)` 2f996d2ef; RED 8af863a73 precedes GREEN 86c231527.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-222-02 (read and write through the sanitiser; tampered-envelope unit test), T-222-10 (device-only store, documented in its TSDoc; no tracking call reads it), T-222-15 (key on `ALLOWED_DEVICE_STATE` with a red-first row; voter-prefs-tracking green) are mitigated.

## Self-Check: PASSED
