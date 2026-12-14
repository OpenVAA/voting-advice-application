---
phase: 221-video-audit-and-player-rework
verified: 2026-12-14T11:40:00Z
status: passed
score: 5/5 must-haves verified
overrides_applied: 0
deferred:
  - truth: "iOS Low Power Mode rejection (A2, A34) and native fullscreen (A29) proven on a real iPhone"
    addressed_in: "Phase 222"
    evidence: "Phase 222 SC 3: 'A recorded walk of the video and captions by keyboard, with VoiceOver on iOS and macOS, and on touch lists its findings, and every finding is fixed'; SC 2: 'in iOS native fullscreen the native caption track shows instead'. CONTEXT D-14 carries the real-iPhone walk there."
  - truth: "Audit rows A14 (seekable slider part), A20, A21, A22, A23, A24, A29 (captions, SRT, per-locale tracks, audio-description guidance)"
    addressed_in: "Phase 222"
    evidence: "VIDEO-06 (app-drawn VTT/SRT captions per locale), VIDEO-07 (caption style, iOS fullscreen native track), VIDEO-08 (keyboard/VoiceOver/touch walk)"
---

# Phase 221: Video Audit and Player Rework Verification Report

**Phase Goal:** The video player is audited and rebuilt as small tested components that size themselves from the video, can play a waiting loop before the voter presses play, and never leave the voter without a working play control
**Verified:** 2026-12-14T11:40:00Z
**Status:** passed
**Re-verification:** No (initial verification)

Verified at HEAD `35451a5f9` on `feat/voter-production-readiness`. No E2E run was made by the verifier (the shared stack was in use); E2E evidence is the recorded run directory and the CI run, both checked below, not the SUMMARY's narration.

## Goal Achievement

### Observable Truths

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | An audit of `Video.svelte` is recorded (a11y, mobile/iOS, autoplay, performance, library vs native); every finding fixed or dispositioned | VERIFIED | `221-AUDIT.md`: 36 rows A1-A36, each with a disposition (25 fix-in-221 all `closed`, 6 fix-in-222, 5 accepted). Every one of the 13 distinct closing commits cited (716ad0d7b, 139cbc01e, 392cd3dc9, 27026fca4, a71ba080c, bce3ac113, 2cc060b3e, 97cec5fda, afded3b9b, c54b6a671, a8ce03679, ab180cc09, c7a43a885) exists in the history with a matching subject. Library decision (A30, native over Video.js 10) recorded with spike notes. Spot-checked fixes in code: no `autoplay` attribute, `preload` `metadata`/`none` (A6), `<source>` onerror reported (A9), no `title` on `<video>` (A17), transcript region `tabindex=0`/`role=region`/label (A16), error panel without redundant `aria-live`, close labelled, fade 0 ms under reduced motion (A10, A18), `buffering` status name (A32). |
| 2 | Player split into smaller components with unit tests; every consumer keeps the API or is migrated | VERIFIED | `apps/frontend/src/lib/components/video/`: `VideoControls`, `VideoPlayButton`, `VideoLoopToggle` components; `VideoTracking` and `VideoErrorWatchdog` runes classes; pure `videoPlayback.ts` (state machine), `videoSizing.ts`, `videoCues.ts`. Each has a test file; `vitest run` of the directory plus `VideoController` and `clientErrors`: 10 files, 426 tests passed. Only consumer `Layout.svelte:127` is migrated (passes `startMode`, `waitingLoop` from `appSettings.video`); the `load()` callers (`questions/+layout.svelte:114`, `questions/category/[categoryId]/+page.svelte:64`) use the unchanged `load(VideoContent)` API; `aspectRatio` became optional in `VideoContent` (`customData.type.ts`). Shell is 853 lines (916 before), now carrying the state machine wiring, loop element and sizing in addition. |
| 3 | Configured ratio kept (letterboxed); without one fills container, covered at alignment; no shift on load in either mode | VERIFIED | `videoSizing.ts`: `sizingMode()` ratio/fitted, `RATIO_MAX_HEIGHT`/`RATIO_MIN_WIDTH`/`FITTED_HEIGHT` in `cqw`, `objectPosition()` whitelisted over nine alignments. `Video.svelte:637-650,709-710`: ratio mode uses `aspect-[var(--video-aspectRatio)]` + `object-contain`; fitted uses `h-[min(36rem,100cqw)] w-full` + `object-cover` + `object-position`; nothing reads `videoWidth/Height`. Layout wrapper is `@container`. Unit rows "does not resize a configured box / fitted box to the video's own dimensions"; E2E `perm-question-video (sizing)` 4 tests + phone sizing test. |
| 4 | Before play, a muted looping inline waiting video can play; under reduced motion, data saving or blocked autoplay the poster shows; voter can always pause it | VERIFIED | `videoPlayback.ts startPhase()`: loop only when `hasLoop && loopSetting && loopEnvironmentAllowed` (reduced motion, `saveData`), else `poster`; `loopRejected` -> `poster`. Loop element `Video.svelte:736-752`: `muted loop playsinline aria-hidden`. `VideoLoopToggle` rendered with every loop; pause persists via `loopPausedPreference`. E2E: keyboard pause + reload, reduced motion, data saving, kill switch off, phone rejected loop. |
| 5 | When `play()` is rejected the voter sees a usable play control and the error is reported, not swallowed | VERIFIED | `startMain`/`playMain`/`onPlayRejected` (`Video.svelte:471-515`): one start path; `playRejected` (non-abort) -> `poster` with `VideoPlayButton`; a policy refusal of a pressed play retries muted once; non-policy rejections and loop rejections go to `reportClientError(..., 'rejection')`; media errors via `toReportableMediaError`. Policy (`NotAllowedError`) rejections are a handled state logged at debug level, per CONTEXT D-07 — the bare `.catch()` is gone. Unit `Video — play() rejections` (5 rows); E2E "play() blocked by the autoplay policy..." and "a non-policy play() rejection shows the play button and is reported". |

**Score:** 5/5 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|---|---|---|
| 1 | Real-iPhone walk: Low Power Mode (A2, A34), native fullscreen (A29) | Phase 222 | SC 3 (VoiceOver on iOS walk), SC 2 (iOS native fullscreen); CONTEXT D-14 |
| 2 | Captions rows A20-A24, A29, seekable slider part of A14 | Phase 222 | VIDEO-06, VIDEO-07, VIDEO-08 |

### Required Artifacts

| Artifact | Status | Details |
|---|---|---|
| `components/video/Video.svelte` | VERIFIED | Shell delegating to the helpers below; wired in `Layout.svelte` |
| `components/video/VideoControls.svelte` | VERIFIED | Rendered when no play button shows |
| `components/video/VideoPlayButton.svelte` | VERIFIED | Rendered in `poster`/`loop`/`loop-paused`, disabled until load settles |
| `components/video/VideoLoopToggle.svelte` | VERIFIED | Rendered with the loop; tested |
| `components/video/videoPlayback.ts` | VERIFIED | Pure reducer, 282-line test |
| `components/video/videoSizing.ts`, `videoCues.ts` | VERIFIED | Imported by the shell; tested |
| `useVideoTracking.svelte.ts`, `useVideoErrorWatchdog.svelte.ts` | VERIFIED | Instantiated in the shell; tested |
| `app-shared` `video.waitingLoop` / `video.startMode` settings | VERIFIED | `dynamicSettings.ts:25-26`, `storedSettings.schema.ts:107-108`, docs pages |
| `#lib/clientErrors/reporter.ts` `reportClientError`, `toReportableMediaError` | VERIFIED | Imported and called by the shell |
| `tests/tests/specs/perm/perm-question-video.spec.ts` | VERIFIED | Playback, click mode, loop, loop off, phone, sizing describes |
| CI `webkit-video` job / `perm-question-video-webkit` project | VERIFIED | `.github/workflows/main.yaml:830`, `playwright.config.ts` |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| `Layout.svelte` | `Video` | `startMode`/`waitingLoop` from `appCtx.appSettings.video` | WIRED |
| question routes | `Video.load` | `video.load(customData.video)` via `VideoController` | WIRED |
| `Video.load` | `videoPlayback.transition` | `dispatch({type:'load', ...readLoopEnvironment()})` | WIRED |
| `play()` rejection | client error relay | `reportClientError(error, 'rejection')` | WIRED |
| last `<source>`/`<video>` error | client error relay | `onMediaError` -> `toReportableMediaError` | WIRED |
| aspect ratio / alignment | box CSS | `sizingMode`, `objectPosition`, CSS vars | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real | Status |
|---|---|---|---|---|
| `Video` in `Layout` | `startMode`, `waitingLoop` | `appSettings.video` (dynamic settings, schema-validated) | Yes | FLOWING |
| `Video` content | `VideoContent` | question/category `customData.video` -> `load()`; E2E seed carriers serve real fixture media (`serveVideoMedia`) | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Player, helpers, controller, client-error unit tests | `npx vitest run src/lib/components/video src/lib/contexts/layout/VideoController.svelte.test.ts src/lib/clientErrors` | 10 files, 426 passed | PASS |
| Full local E2E run recorded by 221-15 | `results.json` of `tests/e2e-runs/221-full-2` | expected 1041, unexpected 0, flaky 0, skipped 0; `exit`/`wrapper-exit` 0; no VOID marker; head `358deb2da` | PASS (recorded) |
| CI evidence run 49267975370 | `gh run view` | conclusion success, all 14 jobs success incl. `webkit-video` (514 passed, 18 `[perm-question-video-webkit]` lines) and `e2e-tests` | PASS |
| CI head equals branch source | `git diff dfe39761a 1c60100fb -- . ':!.planning'` | empty; no change to video, layouts, tests or app-shared settings between `dfe39761a` and HEAD | PASS |

### Probe Execution

None declared by the phase. Not applicable.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|---|---|---|---|
| VIDEO-01 | Audit recorded, every finding fixed or dispositioned | SATISFIED | Truth 1 |
| VIDEO-02 | Split into smaller components with unit tests; API kept or consumers migrated | SATISFIED | Truth 2 |
| VIDEO-03 | Two sizing modes, no shift | SATISFIED | Truth 3 |
| VIDEO-04 | Waiting loop with gates and pause control (WCAG 2.2.2) | SATISFIED | Truth 4 |
| VIDEO-05 | Rejected `play()` leaves a usable control, error not swallowed | SATISFIED | Truth 5 (policy refusals handled as state + debug log by D-07) |

No orphaned requirements: REQUIREMENTS.md maps exactly VIDEO-01..05 to Phase 221. Bookkeeping (VIDEO-01/02 still `Pending`, ROADMAP 221-15 unchecked, 14/15) is left to the orchestrator.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `apps/frontend/src/lib/components/video/Video.svelte` | 558 | `TODO: Consider converting to an init function` | Info | Pre-existing (present before the phase at line 525); not a debt-marker blocker (TODO, not TBD/FIXME/XXX) |
| `.github/workflows/main.yaml` | 833 | Comment "No CI run observed yet." | Warning | Stale since run 49267975370; the job ran in about 20 min against the 70-min ceiling. Update or drop the clause |
| `221-14-SUMMARY.md` | 40 | Frontmatter `tasks: "2 of 3 (Task 3 awaiting the user's UI review)"` | Info | Body records the approval (2026-12-14); frontmatter not updated |

No planning references or `D-NN` ids in the phase's video source or spec comments.

### Human Verification Required

None open for this phase. The UI review checkpoint (221-14 Task 3) was approved by the user on 2026-12-14. The real-iPhone walk is deferred to Phase 222 (see Deferred Items).

### Gaps Summary

No gaps. All five success criteria hold in the code, with unit coverage run here (426 passing) and E2E coverage confirmed from the recorded green full run (1041/1041) and the green CI run at a source tree identical to the branch's relevant files, including the WebKit video project. One non-blocking stale CI comment is noted above.

---

_Verified: 2026-12-14T11:40:00Z_
_Verifier: Claude (gsd-verifier)_
