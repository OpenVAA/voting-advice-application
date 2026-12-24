# Phase 221: Video Audit and Player Rework - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning

<domain>
## Phase Boundary

`Video.svelte` (916 lines, one app-wide instance mounted in `Layout.svelte` and driven by `VideoController`) is audited, a Vidstack spike settles library versus native, and the player is rebuilt as small tested components. The rebuilt player sizes itself from the video or its container, can play a muted waiting loop before the voter presses play, and never leaves the voter without a working play control. VIDEO-01..VIDEO-05.

Not in this phase: app-rendered captions, caption styling and the VoiceOver/keyboard/touch walk (Phase 222, VIDEO-06..08), and the #726 playlist.

**Requirement wording to update at planning:** D-09 changes how a video with no configured ratio is shaped (a fitted, cropped box instead of a shape taken from the metadata). The planner updates VIDEO-03 in REQUIREMENTS.md and success criterion 3 in ROADMAP.md § Phase 221 to say: with a configured ratio, the measured ratio replaces it once loaded; without one, the box fills its container and the video covers it with the configured alignment. In both cases the page does not shift on load. *(The configured-mode half is superseded by D-18: with a configured ratio the box keeps it and the video is letterboxed inside.)*

</domain>

<decisions>
## Implementation Decisions

### Waiting loop and autoplay (VIDEO-04)
- **D-01:** A waiting loop exists per video: only when its `VideoContent` has `waitingSources`. A project-level setting can switch every waiting loop off (data cost, policy), and when it is off, behaviour is as if no video had `waitingSources`.
- **D-02:** For a video without a loop, the main video's start becomes a project setting: muted autoplay (today's behaviour, the default) or click-to-play (poster and play button). Existing deployments see no change unless they opt in.
- **D-03:** When a video has a loop and the voter presses play, the main video starts from 0 **with sound on** (the press is the user gesture), and the loop is dropped.
- **D-04:** The loop has its own visible, labelled, keyboard-reachable pause/resume toggle, separate from "play the video" (WCAG 2.2.2). Once the voter pauses the loop, it stays paused for the rest of the session.
- **D-05:** Under `prefers-reduced-motion: reduce`, data saving (`saveData`, where the browser exposes it) or a blocked autoplay, the poster shows instead of the loop (as REQUIREMENTS VIDEO-04 says). The loop is decorative (`aria-hidden`, muted, no captions).

### Play rejection and errors (VIDEO-05)
- **D-06:** When `play()` is rejected, the voter sees the poster with a large, labelled central play button, the same affordance as click-to-play. No error text: for the voter this is an ordinary state.
- **D-07:** Reporting is filtered. An expected policy rejection (`NotAllowedError`) is handled as a state and logged at debug level only. Any other rejection, and media errors, go to the existing client error-reporting relay. Nothing is swallowed: the bare `.catch()` at `Video.svelte:~518` goes.
- **D-08:** The existing load-error status (`role="status"` text after the error watchdog) is kept. The audit judges its wording, focus and announcement, and no retry control is added.

### Sizing and layout (VIDEO-03)
- **D-09:** **With a configured `aspectRatio`:** today's behaviour (the box takes the ratio), but bounded with **container query units, not viewport units** (today's `max-height: min(36rem, 100vw/ratio)` and the min-width clamps move to container-relative equivalents). On `loadedmetadata` the measured `videoWidth / videoHeight` replaces the configured ratio silently, guarded against 0. *(This last sentence is superseded by D-18: the configured ratio stays.)*
- **D-10:** **Without a configured ratio** (`aspectRatio` becomes optional in `VideoContent`): the box fills the available container area and the video is `object-fit: cover`. A new per-video alignment option sets `object-position`, nine-point: `center` (default), `top`, `bottom`, `left`, `right` and the four corners. The box does not depend on the metadata, so nothing shifts.
- **D-11:** Sizing is container-query based from now on, and the fitted mode is the preferred way to author content. A mismatch between the configured and measured ratios is not flagged: the measured ratio wins. *("The measured ratio wins" is superseded by D-18: the configured ratio wins, and the video is letterboxed inside it.)*

### Audit scope and evidence (VIDEO-01)
- **D-12:** The first plan writes `221-AUDIT.md`: a findings table (id, area, severity, evidence, disposition `fix-in-221` / `fix-in-222` / `accepted` with a reason) covering accessibility, mobile and iOS, autoplay policy, performance and the library decision. Later plans close the `fix-in-221` rows, and verification checks that every row is dispositioned. Each PITFALLS.md Pitfall 5 item is a finding.
- **D-13:** **Library spike: Vidstack.** A throwaway Vidstack prototype of our player is built before the library-versus-native decision. It is judged on four criteria, all of which count: (1) feature parity: the transcript mode, cue jump/skip, `onTrack` analytics, the waiting loop and `VideoController.load` work without fighting the library; (2) captions for 222: whether its caption renderer meets VIDEO-06/07 (SRT, per locale, user styling, the native track in iOS fullscreen) better than building our own; (3) weight and SSR: bundle size, SSR, and Svelte 5 integration through web components and hydration; (4) a11y and iOS: keyboard, screen reader, and inline/fullscreen/Low Power Mode behaviour. The decision and its evidence go into `221-AUDIT.md`. Research leans native (STACK.md "What NOT to Use"), and the spike confirms or overturns that. If Vidstack wins, the component split and the plans that follow are re-scoped around it.
- **D-14:** **Evidence for iOS and Low Power Mode in this phase:** Playwright WebKit and mobile emulation, with `HTMLMediaElement.prototype.play` stubbed to reject and reduced motion emulated, plus unit tests of every state transition. A real-iPhone walk (Low Power Mode on, native fullscreen) is a human verification item that is carried to Phase 222's device walk; it does not block closing 221.

### Component split (VIDEO-02)
- **D-15:** The player is split into small components and helpers with unit tests. The exported API that `VideoController` and the banner's transcript toggle call (`load`, `toggleTranscript`, …) stays stable, or its consumers are migrated in this phase. The split must not preclude a later playlist (#726).

### Decisions after research (2026-12-13)
- **D-16 (supersedes D-13's library):** Research found Vidstack deprecated (security fixes only until January 2028; its successor is Video.js 10, `@videojs/html`). The spike prototypes **Video.js 10 (`@videojs/html`)** instead of Vidstack, on the same four criteria. The time-box, the throwaway branch and the decision rule stay as D-13 describes. The decision and its evidence still go into `221-AUDIT.md`.
- **D-17 (refines D-14):** WebKit cannot be installed in this container (the proxy blocks `cdn.playwright.dev`). Local evidence is Chromium mobile emulation with `play()` stubbed to reject and reduced motion emulated. A WebKit video project is declared **only in CI** (where `yarn playwright install --with-deps` provides WebKit), so local runs stay green under the E2E hard rule.
- **D-18 (2026-12-13, supersedes the "measured replaces configured" part of D-09 and D-11):** When a video has a configured `aspectRatio`, the configured ratio stays: the measured ratio never replaces it, and the page never shifts on load. The measured ratio is not applied to the box in either mode (without a ratio the box fills its container with `object-fit: cover`, so metadata does not change the layout). The video is drawn inside the configured box with `object-fit: contain` (letterboxed if the configured ratio is wrong). Measured `videoWidth`/`videoHeight` may still be read for internal uses (e.g. placing controls or captions over the picture), but never to resize the box.
- **Claude's discretion (research open questions 3 and 4):** the fitted-mode box height (research proposes `min(36rem, 100cqw)`), and whether the paused loop state lasts until reload or for the tab session.

### Claude's Discretion
- The names and placement of the two new settings (loop kill switch, main-video start mode) and of the alignment field.
- The final component split (research proposes a shell plus `useVideoTracking`, `useVideoErrorWatchdog` and `VideoControls`; the audit decides). Use one `<video>` element with an explicit state machine (`waiting` → `loading-main` → `playing`, extending the existing `status`), or two elements, as the audit measures.
- `preload` policy (`metadata` for the main video until play; `none` under `saveData`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 221 (success criterion 3 to be reworded per D-09/D-10/D-18)
- `.planning/workstreams/voter-production/REQUIREMENTS.md`: VIDEO-01..05 (VIDEO-03 to be reworded), VIDEO-06..08 for what 222 owns

### Research
- `.planning/workstreams/voter-production/research/ARCHITECTURE.md` § 4 (`Video.svelte` structure, consumers, state; the recommended decomposition)
- `.planning/workstreams/voter-production/research/PITFALLS.md` Pitfall 5 (autoplay, Low Power Mode, reduced motion, data saving, two elements) and Pitfall 6 (app captions, for the spike's caption criterion)
- `.planning/workstreams/voter-production/research/STACK.md`: the aspect ratio, waiting video and library rows; "What NOT to Use"
- `.planning/workstreams/voter-production/research/FEATURES.md`: D7 (the 0.8-ratio intro video with `.srt`), which a later phase needs

### Prior phases
- `.planning/workstreams/voter-production/phases/218-static-banner-and-settings-driven-top-bar/218-CONTEXT.md`: D-02, the video transcript toggle as a shared static component in the banner actions

### Code
- `apps/frontend/src/lib/components/video/Video.svelte`, `Video.type.ts`, `component-stores.svelte.ts`
- `apps/frontend/src/lib/contexts/layout/VideoController.svelte.ts` (+ `.test.ts`), `layoutContext.svelte.ts` (navigation pause/auto-hide)
- `apps/frontend/src/lib/layouts/main/Layout.svelte` (the single mount)
- `packages/app-shared/src/data/customData.type.ts` (`VideoContent`)
- The content callers: voter `routes/(voters)/(located)/questions/+layout.svelte`, `questions/category/[categoryId]/+page.svelte`, and the contestant question page (gated by `contestantApp.questions.hideVideo`)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `status` state (`'waiting' | 'error' | 'error-pending' | 'normal'`) and the error watchdog: extend into the playback state machine rather than adding booleans.
- `buildTranscript` / cue helpers already parse the VTT cues (the base for 222's captions).
- The client error-reporting relay (E2E project `client-error-reporting`), for D-07.
- `viewTransition.ts` already treats reduced motion as a gate: reuse its approach.

### Established Patterns
- One app-wide player instance behind `VideoController` (`show`, `hasContent`, `mode`, `player`), loaded with `video.load(customData.video)`.
- `autoPlay` defaults to `true` today (`Video.svelte:124`); `muted` starts true with `playsinline`; `preload="auto"` (`:716`).
- The container sizes from `--video-aspectRatio` with `100vw`-based clamps (≈`:664-680`), which D-09 replaces with container query units.

### Integration Points
- `VideoContent` gains `waitingSources?`, optional `aspectRatio` and an alignment field; stored-data schemas and dev-seed content follow.
- The settings for D-01/D-02 go into the dynamic settings, their schema and defaults.
- E2E: `perm-question-video` (desktop Chrome today) gains WebKit/mobile and reduced-motion coverage per D-14.

</code_context>

<specifics>
## Specific Ideas

- The user prefers the fitted, container-driven box as the default way to author videos. A configured ratio is the exception.
- The library question is to be settled by building something, not argued from research alone.

</specifics>

<deferred>
## Deferred Ideas

- Real-iPhone walk (Low Power Mode, native fullscreen): carried to Phase 222's device walk (D-14).
- A retry control on the load-error state: not taken (D-08).

### Reviewed Todos (not folded)
- `.planning/todos/pending/2026-11-28-video-playlist-and-custom-captions.md` (#726, #517): the playlist and scoped callbacks are deferred, and the split keeps them possible (D-15). Custom captions (#517) belong to Phase 222.

</deferred>

---

*Phase: 221-video-audit-and-player-rework*
*Context gathered: 2026-12-13*
