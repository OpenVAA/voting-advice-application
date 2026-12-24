---
phase: 221-video-audit-and-player-rework
plan: 09
subsystem: frontend/video
tags: [video, a11y, split, mount-test, i18n, tdd]
requires:
  - "221-03: lib/testing/media.ts (stubMediaPlayback)"
  - "221-08: VideoTracking, VideoErrorWatchdog, the 704-line shell"
provides:
  - "VideoControls.svelte + VideoControls.type.ts (VideoControlsProps), exported from components/video/index.ts"
  - "Video.svelte.test.ts: the first mount test of the player (API + a11y + axe)"
  - "components.video.progressLabel in seven catalogs (progessbarLabel removed)"
affects: ["221-10 (playback reducer wiring)", "221-11 (error panel)", "222 (seekable slider, A14 part)"]
tech-stack:
  added: []
  patterns: ["presentational controls component: state down, handlers up", "getter/setter props object to observe a bindable write from mount()"]
key-files:
  created:
    - apps/frontend/src/lib/components/video/VideoControls.svelte
    - apps/frontend/src/lib/components/video/VideoControls.type.ts
    - apps/frontend/src/lib/components/video/Video.svelte.test.ts
  modified:
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/index.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - .planning/workstreams/voter-production/phases/221-video-audit-and-player-rework/221-AUDIT.md
decisions:
  - "VideoControls calls onTryUnmute itself before the caption, jump and play handlers (as the shell's inline handlers did), so the shell passes plain action handlers"
  - "The transcript region takes focus under an accepted a11y_no_noninteractive_tabindex Svelte warning, in the same form as AdminTable's scrollable region"
  - "aria-valuemax is set only for a finite positive duration; aria-valuenow is rounded and clamped to [0, duration]"
metrics:
  duration: "~40 min (24 of them the E2E run)"
  completed: 2026-12-13
  tasks: 3
  files: 14
---

# Phase 221 Plan 09: VideoControls split, a11y fixes and the player mount test Summary

The tap zones, icon row and progress bar now render from `VideoControls.svelte`, a presentational component with typed props (`VideoControlsProps`) and an `@component` docstring. The shell passes state down and handlers up. The progress bar is labelled "Video progress" and never gets a NaN or infinite `aria-valuemax`. The middle tap zone is named by the play button's action, and the caption toggle names the action it performs. The transcript is a focusable, named `region`, and the `<video>` keeps `aria-label` with no `title` tooltip. `Video.svelte.test.ts` mounts the real player and proves the public API that `VideoController`, `layoutContext` and `VideoTranscriptAction` call. Audit rows A14 (label and max), A15, A16, A17 and A35 are closed.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 (RED) | Mount test of the player API and a11y | 340c2c833 | Video.svelte.test.ts |
| 2 (GREEN) | Extract VideoControls; fix A14, A15, A16, A17, A35; catalogs; audit | 97cec5fda | VideoControls.svelte, VideoControls.type.ts, Video.svelte, index.ts, 7 × components.json, translationKey.ts, 221-AUDIT.md |
| 3 | Gates and the targeted perm-question-video run | (runs only) | - |

## Verification

- **RED** (340c2c833, against the 221-08 shell): 14 tests, 7 passed, 7 failed. Passing: hidden root without content; `load` resolves `true`, shows the root and renders one `<source src="/a.webm" type="video/webm">`; `togglePlay('pause')` calls `pause`; `toggleTranscript()` toggles the region and the bound `mode` (`video` → `text` → `video`); `showCaptions: false` renders the `<track>` without `default`; `<track default>` with captions on; the transcript drops `onerror`. Failing: transcript region has no `role` (A16); `<video>` has `title` (A17); progress label is `progessbarLabel` (A14); caption toggle reads `showCaptions` while captions show (A35); middle tap zone reads `jumpBack` (A15); axe `aria-valid-attr-value` in video mode and in transcript mode (the NaN `aria-valuemax`, A14).
- **GREEN**: `test:unit src/lib/components/video src/lib/contexts/layout src/lib/layouts/main src/lib/i18n` 19 files, 3387 tests passed. `VideoController` and `Layout` tests were not changed.
- `yarn test:unit` exit 0 (frontend: 439 files passed, 1 skipped; 12534 tests passed). `yarn lint:check` exit 0. `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn assert:i18n-catalog-namespaces` 0 violations. `yarn assert:comment-hygiene` 0 violations. Prettier clean.
- Acceptance greps: `git grep -c progessbarLabel -- apps` prints nothing; `"progressLabel"` once in each of the 7 catalogs; `<VideoControls` 1 and `role="progressbar"` 0 in `Video.svelte`; `@component` 1 in `VideoControls.svelte`. `Video.svelte` is 617 lines (was 704); `VideoControls.svelte` 187; the test 237.
- T-221-01: rendering stays `{@html sanitizeHtml(transcript)}`; the test mounts `<p>Hi</p><img src=x onerror=alert(1)>` and finds no `[onerror]` in the region.

### E2E

| Run dir | Head | Exit | Result |
| ------- | ---- | ---- | ------ |
| `tests/e2e-runs/221-09-perm-question-video` | `97cec5fda` (last code commit) | 0 | **483 passed**, 0 failed, 0 flaky, 0 skipped/did not run, no VOID marker (24.2 min). Restore `ok`. |

- perm-question-video ran 5 tests, all passed: the q1/q3/q5 visibility matrix, q1 metadata from the served media, q1 on mobile, and the two `hideVideo` candidate-editor tests.
- **Delta vs 218-full:** perm-question-video 5 (+1 from plan 04); this plan +0, no other project changed. Title pins unchanged; no E2E test added or renamed, so there was no red-first E2E run.
- Coverage: the player's content and controls render only on pages that load a video, which is perm-question-video's ground. `Layout.svelte` is unchanged.

## Deviations from Plan

1. **[Rule 3 - Blocking] axe waits for an autoplaying video's metadata.** axe-core's `no-autoplay-audio` preload waits for `loadedmetadata` on a `video[autoplay]`, which jsdom never fires, so the axe tests timed out. The test defines `readyState` as `HAVE_METADATA` on the video before the scan (`markMetadataLoaded`), as a browser would have by then. The shared `expectNoAxeViolations` helper is unchanged.
2. **[Rule 3 - Blocking] jsdom has no `textTracks`.** The caption-toggle test gives the video one stub track (`stubTextTrack`) so `toggleCaptions()` runs.
3. **[Additive] Extra test rows.** The A15 middle-tap-zone name and `<track default>` with captions on are tests too; A15 was in the red set, which the plan's acceptance listed as only A14/A16/A17/A35.
4. **[Rule 3] Generated files.** `translationKey.ts` was regenerated (`generate:translation-key-type`) and committed with the catalogs; the Paraglide output was recompiled locally (`paraglide:compile`, gitignored) so `compiledMessages.test.ts` sees the renamed key.
5. **[Rule 2 - a11y] Accepted Svelte warning.** `tabindex="0"` on the `role="region"` transcript raises `a11y_no_noninteractive_tabindex`; it is accepted with the project's `svelte-warning: accepted` comment and a `svelte-ignore`, as `AdminTable.svelte` does for its scrollable region (axe `scrollable-region-focusable`, WCAG 2.1.1).
6. **Mode binding.** The getter/setter props object observed the bindable `mode` write directly in this Svelte version; no wrapper component was needed.

The transcript's spacing was left as it is.

## TDD Gate Compliance

`test(221-09)` (340c2c833) precedes `feat(221-09)` (97cec5fda). No refactor commit.

## Known Stubs

None.

## Threat Flags

None. No new network, auth or file surface; the transcript region only gained focusability and a name.

VIDEO-02 is not ticked: plans 10 and 11 continue the split.

## Self-Check: PASSED

- `VideoControls.svelte`, `VideoControls.type.ts` and `Video.svelte.test.ts` exist; commits 340c2c833 and 97cec5fda are in `git log`.
- `tests/e2e-runs/221-09-perm-question-video/wrapper-exit` is 0, and there is no VOID marker.
