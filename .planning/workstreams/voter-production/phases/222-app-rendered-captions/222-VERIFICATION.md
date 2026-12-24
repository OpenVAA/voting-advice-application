---
phase: 222-app-rendered-captions
verified: 2026-12-18T11:00:00Z
status: human_needed
score: 5/6 must-haves verified (1 awaiting the operator's device re-check)
overrides_applied: 0
human_verification:
  - test: "On the iPhone, at a head containing 88ed88e421 (HEAD a77b4d1e1 has the same non-planning tree), re-walk the rows behind the fixed iPhone findings: I1 (look at every control button: icon centred), I2 (Caption size 200 %, play with controls showing: no caption paints over a control), I4 (the redesigned Video settings dialog: with VoiceOver on, swipe to Playback speed and Caption size and swipe up/down on each slider; with VoiceOver off, drag each slider; pick colour and background thumbnails; close and confirm focus returns to Video settings). Also fill in B3 row 14 (iPhone model, iOS version) in 222-WALK.md."
    expected: "Icons centred; controls drawn above large captions; each slider spoken as '<value>, <label>, adjustable' and moved one step per swipe and by drag; thumbnails spoken as radio buttons in named groups; choices persist after reload."
    why_human: "Plan 222-16 must-have 1 requires every iPhone finding fixed in plan 15 to be re-checked by the operator on the same device. 222-16-SUMMARY.md states the I1-I4 fixes were re-proved by 222-full-6, 222-15-wk-iphone-4 and CI 50254231058, 'not by another device walk'. The sliders of I4 are new UI that iOS VoiceOver and real touch have never touched (V5 re-walked them on macOS VoiceOver only), and I2 has no automated assertion."
---

# Phase 222: App-Rendered Captions Verification Report

**Phase Goal:** Voters read captions the app draws itself, in their locale and their chosen style, and the whole video experience works by keyboard, screen reader and touch
**Verified:** 2026-12-18
**Status:** human_needed
**Re-verification:** No (initial verification)

## Tree under verification

HEAD a77b4d1e1 (= origin/feat/voter-production-readiness, rebased onto origin/akita-ship-wip 77965c408). `git diff 88ed88e421 HEAD -- . ':!.planning'` is empty, so the code tree is exactly the one the final evidence ran on (88ed88e421 = 85c3871da6 + 4 spec lines; 85c3871da6 is the CI evidence tree). The rebase brought no code drift. The pre-restack hashes cited in 222-WALK.md K1/K2/T1/K3 and deferred item 1 (15fda0ff9, f3aeeb40c, a0db7d03b, 309d3b4a4, 395b3ca99, fe13b4e60, 6eb9ec712, e6ed3d7db) are no longer ancestors of HEAD; each one has a counterpart with the same subject (783075cc0, 855a644f9, 852f10ef5, 8abe3c5f5, f3bd16232, 9da8e0c2b, b8e7d6979, 73378211b). Every plan-15/16 hash cited is an ancestor of HEAD.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | (SC1 / VIDEO-06) A video with VTT or SRT caption files per locale shows app-drawn captions of the current locale, in the file's own language, and cue HTML is never injected | VERIFIED | `resolveVideoContent` (packages/app-shared/src/data/resolveVideoContent.ts) picks the caption file by locale, language subtag, default locale, first key, and returns `lang` = the stored key. It is called from `VideoController.load` (VideoController.svelte.ts:35). `translateVideoContent` no longer exists. `Video.svelte` `loadCaptions` fetches through `loadCaptionCues` (1 MiB cap, abortable, load-token guarded), parses VTT/SRT by content (`parseCaptions.ts`, cue and length caps) and renders `VideoCaptions` with `lang={captions.lang}`. The native `<track srclang={captions?.lang}>` is fed a blob of `serializeVtt(cues)` and kept `hidden`. `CueText.svelte` renders text nodes by interpolation and builds only `<i>/<b>/<u>`. The only `{@html}` in components/video is the stored transcript, through `sanitizeHtml` (Video.svelte:962), not cue text. The cue transcript goes through `CueText` with the file's `lang`. E2E titles: "fi: q1 draws the Finnish SRT captions itself…", "sv: q1 falls back to the default locale's captions and marks them with that file's language", "a hostile caption cue is shown as text and adds no element to the page" |
| 2 | (SC2 / VIDEO-07) A viewer sets caption size, colour and background, the choice survives a reload, and in iOS native fullscreen the native caption track shows instead | VERIFIED | `videoViewerPreferences = localStorageState('video-viewerPreferences', …)` with sanitised read and write (component-stores.svelte.ts:50-69). The key is on the privacy allowlist (tests/tests/utils/privacyAllowlists.ts:54). `VideoSettings` (StepSlider for speed and size, thumbnail radios for colour and background) writes through `writeVideoViewerPreferences`. `VideoCaptions` styles cues through the `captionStyle` lookup, solid under `prefers-contrast: more`. iOS: `toggleFullscreen` falls back to `webkitEnterFullscreen`, setting the track `showing` first. `webkitbeginfullscreen`/`webkitendfullscreen` set `nativeFullscreen`, which hides the app layer (Video.svelte:1048), and they toggle the track mode back. E2E: "caption style and speed are still applied after a reload and on the next video", "prefers-contrast more…", "iOS native fullscreen: the native track shows and the app layer hides, and both return on exit". On the device: B3 rows 6, 7, 9 and 11 passed (222-WALK.md, operator 2026-12-18) |
| 3 | (SC3 / VIDEO-08) A recorded walk by keyboard, VoiceOver on iOS and macOS, and touch lists its findings, and every finding is fixed | VERIFIED (with a re-check pending, see truth 6) | 222-WALK.md has Keyboard K1-K4, Touch T1-T4, macOS VoiceOver V1-V5 (Guidepup green runs, 12 passed, including the post-redesign re-walk V5 at 7f67583bf8) and iPhone I1-I4 plus "every other row of B3 (1-14) passed". B3 rows 1-5 and 13 are iOS VoiceOver rows. Each finding has a fix commit in HEAD, or is answered as by design (I3) or "no finding". Fixes verified in code: I1 `justify-center` in the overlay buttons and I2 `class="z-20"` on the controls (a2f2a39b74), V3 idle Loading hidden (1d8d1d3513), the I4 StepSlider exists with unit tests. Keyboard, touch and 320 px walks are E2E specs (perm-question-video, lines 1606-1747) |
| 4 | (222-16) One complete full-suite run on the final tree is green and not void, judged against 220-full-3 plus the summed deltas | VERIFIED | 222-full-6 at e6c9da57f4: 1111 passed, not void (summary). e6c9da57f4 to 88ed88e421 changes StepSlider's doc comment, 4 spec lines and two visual PNGs. Those are covered by CI 50254231058 at 85c3871da6 (e2e-tests 1111, e2e-visual green) and by 222-15-wk-iphone-4 (perm-question-video Chromium and WebKit 37/37). Count arithmetic, checked independently below |
| 5 | (222-16) CI `webkit-video` concluded success for the phase head | VERIFIED (recorded) | CI 50254231058 on `ci-evidence/222-webkit-video-14` (tree of 85c3871da6): all twelve jobs success, webkit-video 594, e2e-tests 1111 + 7. Not re-queried from this container |
| 6 | (222-16 must-have 1) Every VoiceOver or iPhone finding fixed in plan 15 has been re-checked by the operator on the same device | UNCERTAIN (human) | VoiceOver V1-V3: re-checked by green Guidepup runs, and V5 re-walked the redesign on macOS. iPhone I1, I2, I4: 222-16-SUMMARY.md says these were re-proved by automated runs, "not by another device walk". Implementation exists. What is missing is the operator's device re-check the plan requires |

**Score:** 5/6 truths verified; 1 awaiting human re-check.

### Test-count arithmetic (independently checked)

I ran `playwright test --list --grep-invert @probe` at HEAD (after `yarn build`) and compared it per project with `tests/e2e-runs/220-full-3/results.json` (present in this container):

| Project | 220-full-3 | HEAD | Source |
| ------- | ---------- | ---- | ------ |
| perm-question-video | 18 | 37 | Phase 222: +2 (07) +4 (08) +5 (10) +3 (11) +4 (12) +1 (15, icon centring) = +19 |
| a11y-smoke | 24 | 26 | base (akita-ship-wip, VoiceOver ranking merge cf200e601 and earlier) |
| cold-entry-dataroot | 3 | 5 | base (252-04, 252-05) |
| contestant-a11y-scan | 45 | 46 | base (contestant-production review fixes) |
| invitation-landing | 8 | 11 | base (252-05, WR-01) |
| perm-access-disable | 3 | 2 | base (fc0e10348) |
| contestant-identity-provider / -matrix | 48 / 0 | 34 / 14 | base (250-06 split, net 0) |
| **Total** | **1085** | **1111** | +19 phase, +7 base |

HEAD lists 1111, which equals 222-full-6 and CI e2e-tests. The arithmetic closes: 1085 + 19 (phase) + 7 (restack base) = 1111. The record's attribution is inaccurate, though. 222-16-SUMMARY.md says "+25 here (perm-question-video and voter-prefs-tracking growth …, plus the icon-centring test)", but voter-prefs-tracking is unchanged at 26, the phase's own delta is +19, and the other +7 came with the 2026-12-17 restack (222-16-PLAN's restated 1110 baseline). Info only: the counts match, and only the prose is wrong.

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `packages/app-shared/src/data/schemas/storedVideo.schema.ts` | strict stored video schema, `noSpeech` rule, safe URLs | VERIFIED | exported, tested (54 tests with the resolver, run here) |
| `packages/app-shared/src/data/resolveVideoContent.ts` | per-locale resolution, file language | VERIFIED | wired from VideoController |
| `apps/frontend/src/lib/components/video/captions/*` | parser, cue tokenizer, decoder, guarded fetch, serializer, active cues, transcript blocks | VERIFIED | all imported by Video.svelte / VideoCaptions |
| `CueText.svelte`, `VideoCaptions.svelte` | HTML-free cue rendering, aria-hidden overlay | VERIFIED | mounted in Video.svelte:1048, 967 |
| `VideoSettings.svelte`, `input/StepSlider.svelte` | settings dialog | VERIFIED | mounted at Video.svelte:1148, writes persisted store |
| `component-stores.svelte.ts` `videoViewerPreferences` | persisted, sanitised preferences | VERIFIED | localStorage, allowlisted |
| `edgeRuntimeRefusal.ts` (deferred item 1) | one retry on runtime refusal | VERIFIED | present; unit tests pass |
| `222-WALK.md` | complete walk record | VERIFIED | B3 row 14 (model/iOS version) not written down |

### Key Link Verification

| From | To | Via | Status |
| ---- | -- | --- | ------ |
| `custom_data.video` | `resolveVideoContent` | `VideoController.load` | WIRED |
| `captions.src` | cues | `loadCaptionCues`, `parseCaptions` in `loadCaptions()` | WIRED (load-token and abort guarded) |
| cues | overlay / track / transcript | `VideoCaptions`, `serializeVtt` blob `<track>`, `buildTranscriptBlocks`, `CueText` | WIRED |
| `VideoSettings` onChange | localStorage | `writeVideoViewerPreferences`, `localStorageState` | WIRED |
| stored preferences | rendering and speed | `readVideoViewerPreferences()` (reactive), `captionStyle`, `applyPlaybackRate` `$effect` | WIRED |
| iOS fullscreen | native track | `webkitEnterFullscreen` + `webkitbegin/endfullscreen` → `setTrackMode`, `nativeFullscreen` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| Video, StepSlider and edge-refusal unit tests | `npx vitest run src/lib/components/video …StepSlider… adapters/supabase/utils` | 38 files, 828 passed | PASS |
| Resolver and schema | `vitest run resolveVideoContent.test.ts storedVideo.schema.test.ts` | 54 passed | PASS |
| Frontend typecheck | `yarn workspace @openvaa/frontend check` | 4224 files, 0 errors, 0 warnings | PASS |
| Suite listing at HEAD | `playwright test --list --grep-invert @probe` | 1111 tests | PASS |
| Full unit suite | `DENO_CERT=… yarn test:unit` (twice) | Run 1: `apps/supabase/scripts/edgeFunctionPins.test.ts` hit the 5 s timeout under parallel load, and passes alone in 788 ms. Run 2: dev-seed `default-template.integration.test.ts` failed with `fetch failed`: it needs a running local Supabase, and none is up in this container (1469 others passed). Neither file is touched by this phase | ENV (not attributable to the phase) |

E2E was not run, as instructed. Run evidence is taken from the summaries and 222-WALK.md.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
| ----------- | ------------ | ------ | -------- |
| VIDEO-06 | 01, 02, 04, 05, 06, 08, 16 | SATISFIED | truth 1 |
| VIDEO-07 | 03, 09, 10, 11, 16 | SATISFIED | truth 2 |
| VIDEO-08 | 12, 13, 14, 15, 16 | SATISFIED, pending the iPhone re-check | truths 3, 6 |

No orphaned requirement: REQUIREMENTS.md maps only VIDEO-06/07/08 to Phase 222. REQUIREMENTS.md still shows them Pending, and ROADMAP still has 222-15/222-16 unchecked. That bookkeeping is the orchestrator's.

### Deferred Items

deferred-items.md: item 1 (edge-runtime `WorkerAlreadyRetired` POST refusal) is RESOLVED. The retry is in `edgeRuntimeRefusal.ts` and covers account-access, send-email, contestant-admin and identity-callback, with targeted green runs. Item 2 (sizing-test mid-transition read) is RESOLVED in `openPlayerBox` (b8e7d6979). No item is open. The two follow-ups 222-16 filed (`.planning/todos/pending/2026-12-18-turbo-cache-hides-ci-only-test-failures.md`, `…-ci-e2e-job-near-timeout.md`) exist and are outside the phase goal.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| apps/frontend/src/lib/components/video/Video.svelte | 841 | `TODO: Consider converting to an init function…` | Info | Predates the phase (c3e948a84, 2026-08); not a TBD/FIXME/XXX debt marker |
| a2f2a39b74 (I2, controls over captions) | — | Fix has no automated assertion | Warning | Plan 222-15 truth 3 asks that each fix be proven by a test or targeted run. I1 has a red-first E2E test, but I2's stacking order (`z-20` on the controls) is asserted nowhere, so only a device re-check covers it |
| 222-16-SUMMARY.md | 47 | Delta attributed to voter-prefs-tracking | Info | Counts reconcile; see the arithmetic table |

### Human Verification Required

#### 1. iPhone re-check of the plan-15 iPhone fixes (I1, I2, I4)

**Test:** On the operator's iPhone, at a head whose code tree equals 88ed88e421 (HEAD a77b4d1e1 qualifies):
- I1: look at each control button and check that its icon is centred.
- I2: in Video settings choose Caption size 200 %, play with the controls showing, and check that no caption paints over a control.
- I4: with VoiceOver on, swipe to the Playback speed and Caption size sliders and swipe up/down on each. With VoiceOver off, drag each slider, choose colour and background thumbnails, close, and reload.
- Record the result per row in 222-WALK.md with the head SHA, and fill in B3 row 14 (model, iOS version).

**Expected:** Icons are centred and the controls stay above the captions. The sliders are announced with label and value and move one step per swipe and by drag. The thumbnails are radio buttons in named groups. Focus returns to Video settings, and the choices persist after the reload.

**Why human:** Plan 222-16 must-have 1 requires this re-check on the same device. The summary records that it was replaced by automated runs. Real iOS VoiceOver and touch on the new sliders have never been exercised, and I2 has no automated assertion.

If the operator accepts the automated re-proof instead, add an override to this frontmatter:

```yaml
overrides:
  - must_have: "Every VoiceOver or iPhone finding fixed in plan 15 has been re-checked by the operator on the same device and passes"
    reason: "I1-I4 re-proved by 222-full-6, 222-15-wk-iphone-4 (WebKit at iPhone viewport) and CI 50254231058; the redesigned dialog re-walked with macOS VoiceOver (V5)"
    accepted_by: "<operator>"
    accepted_at: "<ISO timestamp>"
```

### Gaps Summary

No code gap. All three success criteria are implemented, wired and substantive. The data seam, caption pipeline, HTML-free rendering, persisted style, `prefers-contrast` and the iOS native-track handover were all checked in source. The test count at HEAD (1111) reconciles with the 220-full-3 baseline plus the phase's +19 and the restack base's +7. Both deferred items are resolved. One item remains: the operator's iPhone re-check of the plan-15 iPhone fixes. It is a plan-16 must-have, and the record says it was substituted by automated runs. It is either walked, or accepted by override.

---

_Verified: 2026-12-18_
_Verifier: Claude (gsd-verifier)_
