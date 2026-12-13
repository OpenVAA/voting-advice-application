# Phase 221: Video Audit and Player Rework - Research

**Researched:** 2026-12-13
**Domain:** HTML media playback in Svelte 5 / SvelteKit 3: autoplay policy, CSS container queries, component decomposition, Playwright media testing
**Confidence:** HIGH for the codebase inventory and the registry facts; MEDIUM for browser-behaviour claims (iOS, Low Power Mode, user activation), which come from training knowledge and the project's own PITFALLS research and cannot be checked on a device here

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Waiting loop and autoplay (VIDEO-04)
- **D-01:** A waiting loop exists per video: only when its `VideoContent` has `waitingSources`. A project-level setting can switch every waiting loop off (data cost, policy), and when it is off, behaviour is as if no video had `waitingSources`.
- **D-02:** For a video without a loop, the main video's start becomes a project setting: muted autoplay (today's behaviour, the default) or click-to-play (poster and play button). Existing deployments see no change unless they opt in.
- **D-03:** When a video has a loop and the voter presses play, the main video starts from 0 **with sound on** (the press is the user gesture), and the loop is dropped.
- **D-04:** The loop has its own visible, labelled, keyboard-reachable pause/resume toggle, separate from "play the video" (WCAG 2.2.2). Once the voter pauses the loop, it stays paused for the rest of the session.
- **D-05:** Under `prefers-reduced-motion: reduce`, data saving (`saveData`, where the browser exposes it) or a blocked autoplay, the poster shows instead of the loop (as REQUIREMENTS VIDEO-04 says). The loop is decorative (`aria-hidden`, muted, no captions).

#### Play rejection and errors (VIDEO-05)
- **D-06:** When `play()` is rejected, the voter sees the poster with a large, labelled central play button, the same affordance as click-to-play. No error text: for the voter this is an ordinary state.
- **D-07:** Reporting is filtered. An expected policy rejection (`NotAllowedError`) is handled as a state and logged at debug level only. Any other rejection, and media errors, go to the existing client error-reporting relay. Nothing is swallowed: the bare `.catch()` at `Video.svelte:~518` goes.
- **D-08:** The existing load-error status (`role="status"` text after the error watchdog) is kept. The audit judges its wording, focus and announcement, and no retry control is added.

#### Sizing and layout (VIDEO-03)
- **D-09:** **With a configured `aspectRatio`:** today's behaviour (the box takes the ratio), but bounded with **container query units, not viewport units** (today's `max-height: min(36rem, 100vw/ratio)` and the min-width clamps move to container-relative equivalents). On `loadedmetadata` the measured `videoWidth / videoHeight` replaces the configured ratio silently, guarded against 0.
- **D-10:** **Without a configured ratio** (`aspectRatio` becomes optional in `VideoContent`): the box fills the available container area and the video is `object-fit: cover`. A new per-video alignment option sets `object-position`, nine-point: `center` (default), `top`, `bottom`, `left`, `right` and the four corners. The box does not depend on the metadata, so nothing shifts.
- **D-11:** Sizing is container-query based from now on, and the fitted mode is the preferred way to author content. A mismatch between the configured and measured ratios is not flagged: the measured ratio wins.

#### Audit scope and evidence (VIDEO-01)
- **D-12:** The first plan writes `221-AUDIT.md`: a findings table (id, area, severity, evidence, disposition `fix-in-221` / `fix-in-222` / `accepted` with a reason) covering accessibility, mobile and iOS, autoplay policy, performance and the library decision. Later plans close the `fix-in-221` rows, and verification checks that every row is dispositioned. Each PITFALLS.md Pitfall 5 item is a finding.
- **D-13:** **Library spike: Vidstack.** A throwaway Vidstack prototype of our player is built before the library-versus-native decision. It is judged on four criteria, all of which count: (1) feature parity: the transcript mode, cue jump/skip, `onTrack` analytics, the waiting loop and `VideoController.load` work without fighting the library; (2) captions for 222: whether its caption renderer meets VIDEO-06/07 (SRT, per locale, user styling, the native track in iOS fullscreen) better than building our own; (3) weight and SSR: bundle size, SSR, and Svelte 5 integration through web components and hydration; (4) a11y and iOS: keyboard, screen reader, and inline/fullscreen/Low Power Mode behaviour. The decision and its evidence go into `221-AUDIT.md`. Research leans native (STACK.md "What NOT to Use"), and the spike confirms or overturns that. If Vidstack wins, the component split and the plans that follow are re-scoped around it.
- **D-14:** **Evidence for iOS and Low Power Mode in this phase:** Playwright WebKit and mobile emulation, with `HTMLMediaElement.prototype.play` stubbed to reject and reduced motion emulated, plus unit tests of every state transition. A real-iPhone walk (Low Power Mode on, native fullscreen) is a human verification item that is carried to Phase 222's device walk; it does not block closing 221.

#### Component split (VIDEO-02)
- **D-15:** The player is split into small components and helpers with unit tests. The exported API that `VideoController` and the banner's transcript toggle call (`load`, `toggleTranscript`, …) stays stable, or its consumers are migrated in this phase. The split must not preclude a later playlist (#726).

### Claude's Discretion
- The names and placement of the two new settings (loop kill switch, main-video start mode) and of the alignment field.
- The final component split (research proposes a shell plus `useVideoTracking`, `useVideoErrorWatchdog` and `VideoControls`; the audit decides). Use one `<video>` element with an explicit state machine (`waiting` → `loading-main` → `playing`, extending the existing `status`), or two elements, as the audit measures.
- `preload` policy (`metadata` for the main video until play; `none` under `saveData`).

### Deferred Ideas (OUT OF SCOPE)
- Real-iPhone walk (Low Power Mode, native fullscreen): carried to Phase 222's device walk (D-14).
- A retry control on the load-error state: not taken (D-08).
- Reviewed todos not folded: `.planning/todos/pending/2026-11-28-video-playlist-and-custom-captions.md` (#726, #517): the playlist and scoped callbacks are deferred, and the split keeps them possible (D-15). Custom captions (#517) belong to Phase 222.
- Also out of the phase boundary: app-rendered captions, caption styling and the VoiceOver/keyboard/touch walk (Phase 222, VIDEO-06..08), and the #726 playlist.

**Requirement wording to update at planning (from CONTEXT.md):** the planner updates VIDEO-03 in REQUIREMENTS.md and success criterion 3 in ROADMAP.md § Phase 221 to say: with a configured ratio, the measured ratio replaces it once loaded; without one, the box fills its container and the video covers it with the configured alignment. In both cases the page does not shift on load.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIDEO-01 | An audit of `Video.svelte` is recorded (a11y, mobile/iOS, autoplay, performance, library decision); every finding fixed or dispositioned | § Audit Seed Findings (30 findings, with evidence lines, ready to paste into `221-AUDIT.md`); § Vidstack Spike Plan (criteria, time box, measured bundle size, deprecation fact) |
| VIDEO-02 | Player split into smaller components with unit tests; public API kept or consumers migrated | § Public API Inventory (the whole external surface is 3 calls and 1 binding); § Recommended Component Split; § Validation Architecture (jsdom media stubs, pure state machine) |
| VIDEO-03 | Ratio from metadata / fitted box, no layout shift (reworded per D-09/D-10) | § Pattern 3 (container queries: Tailwind 4.3.3 `@container`, cqw clamps, fallback behaviour); Pitfall 3 (no definite height for `cqh`), Pitfall 4 (a measured ratio that differs from the configured one shifts the page) |
| VIDEO-04 | Muted looping inline waiting video; poster under reduced motion, data saving or blocked autoplay; pausable | § Pattern 1 (playback state machine), § Pattern 2 (two elements: loop overlay plus idle main); Pitfall 1 (the name `waiting` is taken), Pitfall 2 (user activation lost across `setTimeout`) |
| VIDEO-05 | `play()` rejection gives a usable play control; error never swallowed | § Pattern 4 (classify rejection, report via a new `reportClientError` export); Pitfall 5 (`<source>` errors never reach `<video onerror>`); Pitfall 6 (placeholder 404s in E2E would now be reported) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** a failing or "did not run" E2E test blocks the plan. No flaky exemptions. Within the phase: targeted `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` runs (each new or rewritten test red first, then green), plus one targeted green run per affected project after the plan's last code commit; each plan records project test-count deltas and title pins against the last full run (218-full: **1027 passed**). The **phase's final plan** makes one full-suite run, judged against 1027 plus summed deltas. Exit 8 / `VOID-host-suspend.txt` is void, not evidence.
- Before any `yarn db:*`, `yarn dev` or E2E run in this cloud box: `openvaa-stack-up` from the repo root. `E2E_SLOW_HOST=1` is set (3 workers, 180 s ceiling).
- **Comment hygiene** under `apps/`, `packages/`, `tests/`: no historical narrative, no `.planning/` paths or `D-NN` ids, nothing addressed to the reviewer; `yarn assert:comment-hygiene` gates the reference forms.
- **Svelte 5 context rules:** never destructure a reactive accessor (`appSettings` is one), so the new settings are read as `ctx.appSettings.video.X` inside a tracking scope. Never alias `dataRoot`.
- **Components skill conventions:** runes only; props typed in a co-located `*.type.ts`; forward `class` with `concatClass`; `index.ts` barrel per directory; every component has an `@component` docstring (the docs generator reads it; `apps/docs/.../generated/components/video/Video/+page.md` is generated from it); icon-only controls take `aria-label`/`title` from the required `text` prop.
- **Svelte warning acceptance format:** `// svelte-warning: accepted — <rationale>` directly above the line, only when the warning cannot be fixed.
- **WCAG 2.1 AA**, and this phase adds 2.2.2 (Pause, Stop, Hide, level A) for the loop.
- **Localization:** every new user-facing string goes into all 7 catalogs (`apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json`, namespace `components.video.*`); `yarn assert:i18n-catalog-namespaces` and `lib/i18n/tests/translations.test.ts` check them.
- **Settings:** when editing settings, update the docs (`packages/app-shared/src/settings/README.md` says so): `apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md` and `apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md`.
- **Never commit** secrets; do not commit for the orchestrator here.
- **Code review checklist** (`.agents/code-review-checklist.md`) applies to every plan.

## Summary

`Video.svelte` is one 916-line component with one app-wide instance in `Layout.svelte`. Its external API is much smaller than its docblock suggests. Across `apps/frontend/src`, outside tests, exactly three calls and one binding cross the component boundary: `player.load(props)` (from `VideoController.load`), `player.togglePlay('pause')` (from `layoutContext`'s `beforeNavigate`), `player.toggleTranscript()` (from the 218 `VideoTranscriptAction`), and `bind:mode`. Nothing outside the component calls `toggleSound`, `toggleCaptions`, `jump` or `gotoAndPlay`, and nothing reads `atEnd` [VERIFIED: codebase grep]. That makes the split low-risk: keep `Video.svelte` as the shell that exports those functions, and move everything else behind it.

The spike has a decision-changing fact the CONTEXT discussion did not have: **Vidstack is deprecated.** `npm view vidstack deprecated` and the package's own `README.md`/`AGENTS.md` say it is "in security-only maintenance until January 2028" and succeeded by Video.js 10 (`@videojs/html`, 10.9.0, first GA 10.0.0 on 2026-10-01) [VERIFIED: npm registry + package tarball]. The spike stays as D-13 locks it, but this fact belongs in criterion 3 and in `221-AUDIT.md`, and the user should decide whether the spike also, or instead, looks at `@videojs/html` (Open Question 1). Measured: `vidstack/player` plus `vidstack/player/ui` bundle to **47.5 KB gzip** for the entry chunk (59.5 KB with the default layout; about 90–115 KB with every lazy chunk) [VERIFIED: esbuild 0.x bundle in scratch, this session].

The native rebuild needs three non-obvious pieces. (1) **A playback state machine** distinct from the existing buffering `status`. Both use the word "waiting", and they are different concepts. (2) **Gesture-preserving play.** Today's `load()` calls `play()` inside a `setTimeout(225)`, which would drop the user activation that D-03 relies on to start with sound. (3) **Container queries declared on the Layout wrapper** with `cqw`, not `cqh`: the wrapper has no definite height, so `container-type: size` would collapse it. Two environment facts shape the E2E plan. **WebKit is not installed in this container, and its download host (`cdn.playwright.dev`) is blocked by the session's network policy.** CI's `yarn playwright install --with-deps` does install it. And the existing `perm-question-video` E2E uses placeholder URLs that 404, so it never plays anything.

**Primary recommendation:** Run the Vidstack spike first (time-boxed, throwaway branch, evidence into `221-AUDIT.md`, deprecation recorded as a disqualifying maintenance finding unless the user rules otherwise). Then build natively: a pure `videoPlayback.ts` state machine, a `Video.svelte` shell with a stable API, a decorative loop element mounted only in the loop phase over an idle main element, container-query sizing declared in `Layout.svelte`, and a new `reportClientError` export on the existing reporter for D-07.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Playback state machine, waiting loop, play-rejection handling | Browser / Client (`components/video`) | — | Media playback and autoplay policy exist only in the browser; SSR must render poster and box only |
| Sizing (ratio box / fitted cover) | Browser / Client (CSS container queries) | Frontend Server (SSR renders the box with the configured ratio or fitted class, so there is no shift on hydration) | The box must be correct in SSR HTML; only the measured-ratio override is client-side |
| Container declaration | `layouts/main/Layout.svelte` | — | `cq*` units resolve against the nearest ancestor container, never against the element itself |
| Loop kill switch, start mode | Dynamic settings (`app_settings.settings` JSONB → `appSettings`) | `@openvaa/app-shared` type/defaults/schema | Project policy, per deployment, without a rebuild |
| `waitingSources`, `alignment`, optional `aspectRatio` | Per-object `custom_data` (`VideoContent`) | dev-seed templates | Per-video content; `custom_data` has no DB-side validation for `video`, so no migration |
| Error reporting | Browser reporter → `/api/client-error` (SvelteKit server route) → server log | — | Existing relay; only the browser half gets a new export |
| Analytics `video` event | Browser (`onTrack` → `TrackingService`) | — | Unchanged contract; the vocabulary is in `lib/analytics/events.schema.ts` |

## Public API Inventory (VIDEO-02, D-15)

[VERIFIED: codebase grep, `apps/frontend/src`, excluding tests]

| Consumer | File:line | Uses |
|----------|-----------|------|
| `Layout.svelte` (single mount) | `lib/layouts/main/Layout.svelte:120-131` | `bind:this={video.player}`, `bind:mode={video.mode}`, `onTrack`, `hideControls={['transcript']}`, `class`; wrapper `div` with `w-screen sm:w-full max-h-dvh`, `class:!max-h-[0]={!video.show}`, `inert={!video.show}` |
| `VideoController` | `lib/contexts/layout/VideoController.svelte.ts:25-37` | `player.load(props)` → `Promise<boolean>` |
| `layoutContext` `beforeNavigate` | `lib/contexts/layout/layoutContext.svelte.ts:94-99` | `player.togglePlay('pause')` |
| `VideoTranscriptAction` (218) | `lib/dynamic-components/topBarActions/VideoTranscriptAction.svelte:21-27` | `video.hasContent`, `video.mode`, `player.toggleTranscript()`; mounted by `VoterTopBarActions` and `ContestantTopBarActions` |
| `VideoController` type | `lib/contexts/layout/layoutContext.type.ts:109-135` | `load(props: VideoContent & OptionalVideoProps, { autoshow })`, `player: Video \| undefined`, `mode: VideoMode` |
| Content callers | voter `routes/(voters)/(located)/questions/+layout.svelte:111-115` (in an `$effect`); voter `questions/category/[categoryId]/+page.svelte:62-64` (`$effect`); contestant `…/(nominated)/questions/[questionId]/+page.svelte:133-134` (gated by `contestantApp.questions.hideVideo`) | `video.load(customData.video)` |
| Indirect readers of `customData.video` | contestant `…/questions/+page.svelte:276`, `[questionId]/+page.svelte:465`; `QuestionExtendedInfoButton` (popup renders only when `!customData.video`, per `tests/tests/utils/testIds.ts:496`) | presence only; unaffected by new optional fields |

Unused exported functions (`toggleSound`, `toggleCaptions`, `jump`, `gotoAndPlay`) and the `atEnd` bindable have no external caller. They may stay exported (harmless) or be dropped. Keep them: the 222 caption work and a future playlist (#726) are their natural callers.

**Existing tests that touch the player:**

| Test | What it asserts | Impact of the rework |
|------|-----------------|----------------------|
| `lib/contexts/layout/VideoController.svelte.test.ts` (7 tests) | defaults, round-trip, `load` true/false/no-player, `autoshow:false`, detached `load` | Unchanged if `load` keeps its signature |
| `lib/layouts/main/Layout.svelte.test.ts` | drawer focus; mounts the real `Video` with `HTMLMediaElement.prototype.play/pause/load` stubbed ("jsdom implements no media playback: `play()` returns `undefined`…, and the layout's `Video` chains `.catch()` on it", `:80-92`) | The stub comment names `.catch()`; update it with the rework. Layout's fake `getAppContext` (`:28-39`) has no `appSettings.video`: **add it, or Layout must default safely** |
| `lib/dynamic-components/topBarActions/TopBarActions.svelte.test.ts:90` | fake `video: { hasContent:false, … }` | Unaffected |
| E2E `perm-question-video` (4 tests): "video on q1/q3/q5 only; none on q2/q4 or any category intro"; "q1 question video renders on mobile"; "hideVideo=false: candidate editor shows q1 video, hides q2 video"; "hideVideo=true (re-seeded): q1 video suppressed for the contestant app" | Visibility of `data-testid="video"` root only (`toBeVisible`/`toBeHidden`, through `tests/tests/fixtures/shared/video.fixture.ts`); **no playback assertion**; media URLs are `/e2e-placeholder/*.webm|mp4|vtt|jpg`, which 404 | The root must keep `data-testid="video"` and `class:hidden={!hasContent}` semantics (hidden, not destroyed), or the fixture changes with it |
| No unit test covers `Video.svelte` itself | — | Wave 0 gap |

## Standard Stack

### Core (native path, the expected default)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Platform `HTMLVideoElement` | — | playback, `videoWidth/videoHeight`, `TextTrack` cues | Already used; no dependency [VERIFIED: codebase] |
| Svelte | 5.57.1 (repo) | runes, `$state`/`$derived`, `svelte/motion` `prefersReducedMotion` (a reactive `MediaQuery`) | Installed [VERIFIED: node_modules] |
| Tailwind CSS | 4.3.3 (repo) | `@container` (inline-size), `@container-size`, named containers `@container/name`, `object-cover`, `object-top-left` etc. | Built-in in v4 [VERIFIED: tailwindcss dist/lib.js] |
| `#lib/utils/motion.ts` `prefersReducedMotion()` | in repo | the JS half of the reduced-motion gate, used by `viewTransition.ts`, `DrawerHost`, `OpenAnswerField` | Reuse, per CONTEXT [VERIFIED: codebase] |
| `#lib/clientErrors/reporter.ts` | in repo | the client error relay | D-07 [VERIFIED: codebase] |
| `log` from `@openvaa/app-shared` | in repo | `log.debug` for the `NotAllowedError` case | Already configured in `hooks.client.ts` [VERIFIED: codebase] |

### Spike only (never merged)
| Library | Version | Purpose | Status |
|---------|---------|---------|--------|
| `vidstack` | 1.15.7 (2026-10-06) | Prototype player (D-13) | **Deprecated on npm**: "security fixes only until January 2028. Use Video.js 10" [VERIFIED: `npm view vidstack deprecated`, package README/AGENTS.md] |
| `media-captions` | 1.0.4 (`next` tag; `latest` is 0.0.18 from 2024-07) | Vidstack's caption parser/renderer: VTT, SRT, SSA/ASS | Dependency of vidstack 1.15.7 (`^1.0.4`) [VERIFIED: npm registry, tarball README] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Vidstack (deprecated) | `@videojs/html` 10.9.0 (Video.js 10, custom elements, keyword `svelte` but no `@videojs/svelte` package (404)) | Maintained successor, but 10.0.0 was released 2026-10-01 and has had 9 minors in 10 weeks, so it is fast-moving; 14 MB unpacked with 20 optional provider peers [VERIFIED: npm registry]. Only if the user widens D-13 |
| Two `<video>` elements | One element with a source swap | One element: no second decoder, but the loop's metadata is measured first, the track churns (the existing Chrome duplicate-render workaround, `Video.svelte:533-536`), and main cannot keep `preload="metadata"` while the loop plays. See Pattern 2 |
| Tailwind `@container` on Layout | `ResizeObserver` measuring in JS | JS sizing reintroduces a post-hydration shift; CSS container queries size during SSR layout |

**Installation:** none for the product. The spike installs `vidstack@1.15.7` only on a throwaway branch (`yarn workspace @openvaa/frontend add vidstack@1.15.7`), never merged: `assert:declared-imports`, `assert:dependency-audit` and the deprecation warning all argue against it landing.

## Package Legitimacy Audit

slopcheck could not be run in this session (its installation was refused by the session's permission policy), so per protocol every package below is `[ASSUMED]`, and any install goes behind a `checkpoint:human-verify`. Registry facts were checked directly.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| vidstack | npm | 1.x since 2023; 1.15.7 on 2026-10-06 | not checked | github.com/vidstack/player | not run | Spike-only, throwaway branch; **deprecated on npm**; no `postinstall` script [VERIFIED: `npm view … scripts`] |
| media-captions | npm | 0.0.x since 2023; 1.0.4 `next` | not checked | github.com/vidstack/media-captions | not run | Transitive of vidstack; spike-only |
| @videojs/html | npm | first published 2025-10-25; 10.0.0 on 2026-10-01 | not checked | github.com/videojs/video.js | not run | Not recommended for install unless the user widens D-13 |

**Packages removed due to slopcheck [SLOP] verdict:** none (not run)
**Packages flagged as suspicious [SUS]:** none (not run); all `[ASSUMED]`, and the spike's install needs a human-verify checkpoint.

## Architecture Patterns

### System Architecture Diagram

```
 content route $effect ──video.load(customData.video)──▶ VideoController.load
                                                            │ awaits
                                                            ▼
  appSettings.video ──(Layout reads ctx.appSettings.video)──▶ Video.svelte (shell; exports load/togglePlay/toggleTranscript…)
  {waitingLoop, startMode}                                    │
                                                              ▼
                                  ┌──────────── videoPlayback.ts (pure reducer) ─────────────┐
   environment gates ────────────▶│ idle ─content─▶ decide:                                   │
   reducedMotion (svelte/motion)  │   loop allowed? ─yes─▶ loop ─(loop play() rejects)─▶ poster│
   saveData (navigator.connection)│        │no                 │ voter press play            │
   kill switch / startMode        │        ▼                   ▼                             │
                                  │   startMode=autoplay ─▶ starting-main ─resolve─▶ playing  │
                                  │   startMode=click ─▶ poster ─press─▶ starting-main        │
                                  │   starting-main ─NotAllowedError─▶ poster (play button)   │
                                  │   ─other rejection─▶ poster + reportClientError           │
                                  └───────────────────────────────────────────────────────────┘
                                                              │ phase drives
               ┌───────────────────────┬──────────────────────┼─────────────────────┬─────────────────────┐
               ▼                       ▼                      ▼                     ▼                     ▼
     <video> main (poster,     loop <video> (aria-hidden,   VideoControls        center PlayButton     useVideoErrorWatchdog
     preload metadata|none,    muted loop playsinline,      (row; existing)      (poster/rejected)     (buffering status:
     <track>, captions)        mounted only in `loop`)      + LoopToggle (2.2.2)                       normal/buffering/error)
               │                                                                                          │
               ├─ loadedmetadata → measuredRatio (configured-ratio mode only) → --video-aspectRatio       │
               ├─ last <source> error / video.error → reportClientError ◀───────────────────────────────┘
               └─ events → useVideoTracking → onTrack → Layout → track('video', data)
  Layout wrapper div: @container (inline-size) ── cqw clamps resolve here
```

### Recommended Project Structure
```
apps/frontend/src/lib/components/video/
├── Video.svelte                 # shell: props, exported API (load, togglePlay, toggleTranscript, toggleSound, toggleCaptions, jump, gotoAndPlay), wiring
├── Video.type.ts                # props (+ waitingLoop?, startMode?), VideoAlignment re-export
├── videoPlayback.ts             # PURE: PlaybackPhase, events, transition(); classifyPlayRejection(); decideStart()
├── videoPlayback.test.ts        # every transition (D-14 "unit tests of every state transition")
├── videoSizing.ts               # PURE: ratio guard, alignment → object-position, sizing mode
├── videoSizing.test.ts
├── videoCues.ts                 # PURE-ish: buildTranscript, findCue (moved; 222 builds on it)
├── videoCues.test.ts
├── useVideoTracking.svelte.ts   # start/end/addToEvent, stripQueryAndFragment
├── useVideoErrorWatchdog.svelte.ts  # interval watchdog → status (renamed values, see Pitfall 1)
├── VideoControls.svelte (+ .type.ts)  # icon row + progress bar + tap zones
├── VideoPlayButton.svelte (+ .type.ts)  # large central play (D-06), also click-to-play
├── VideoLoopToggle.svelte (+ .type.ts)  # loop pause/resume (D-04)
├── Video.svelte.test.ts         # mount in jsdom: API stability, rejection → button, loop gates
├── component-stores.svelte.ts   # videoPreferences (+ loopPaused for D-04 session persistence)
└── index.ts
packages/app-shared/src/data/customData.type.ts   # VideoContent: aspectRatio?, waitingSources?, alignment?
packages/app-shared/src/settings/                 # video: { waitingLoop, startMode } type/defaults
packages/app-shared/src/data/schemas/storedSettings.schema.ts  # video strictObject
apps/frontend/src/lib/clientErrors/reporter.ts    # + reportClientError(error)
```

### Pattern 1: A pure playback reducer, separate from buffering status
**What:** Model the voter-visible phase as a discriminated union driven by a pure `transition(state, event)` function. Keep the existing network/buffering `status` (renamed) in the watchdog.
**When to use:** All of VIDEO-04/05. It makes D-14's "unit tests of every state transition" a table test with no DOM.
```typescript
// Sketch — names are the planner's to fix.
export type PlaybackPhase =
  | 'idle'            // no content
  | 'loop'            // decorative loop playing (or attempting), main idle
  | 'loop-paused'     // voter paused the loop (D-04; sticky for the session)
  | 'poster'          // poster + central play button (click-to-play, gated loop, or rejected play)
  | 'starting-main'   // play() called on main, promise pending
  | 'playing'
  | 'paused'
  | 'ended';
export type PlaybackEvent =
  | { type: 'content'; hasLoop: boolean; loopAllowed: boolean; startMode: 'autoplay' | 'click'; loopPausedBySession: boolean }
  | { type: 'loopRejected' } | { type: 'toggleLoop' }
  | { type: 'pressPlay' } | { type: 'playResolved' } | { type: 'playRejected'; kind: 'policy' | 'abort' | 'other' }
  | { type: 'pause' } | { type: 'ended' } | { type: 'transcriptShown' };
export function classifyPlayRejection(e: unknown): 'policy' | 'abort' | 'other' {
  const name = typeof e === 'object' && e !== null ? (e as { name?: unknown }).name : undefined;
  return name === 'NotAllowedError' ? 'policy' : name === 'AbortError' ? 'abort' : 'other';
}
```
`loopAllowed = settings.waitingLoop && !prefersReducedMotion && !saveData` (D-01, D-05). An `AbortError` ("play() interrupted by pause()") is benign: no report, and no phase change beyond what the pause already did. The reporter drops `AbortError` anyway (`reporter.ts:74`).

### Pattern 2: Loop as a separate decorative element mounted only in the loop phase (recommended over a source swap)
**What:** The main `<video>` always exists (poster, `<track>`, `preload="metadata"`, or `"none"` under `saveData`) and stays idle while an `{#if phase === 'loop' || phase === 'loop-paused'}` `<video muted loop playsinline autoplay aria-hidden="true" tabindex="-1" preload="auto">` covers it. On "press play": in the **same click handler, synchronously**, set `main.muted = false`, `main.currentTime = 0`, call `main.play()`, and move to `starting-main`, which unmounts the loop.
**Why over one element:** the main's `loadedmetadata` (and so the measured ratio) is never confused with the loop's; no `<track>` churn (the Chrome duplicate-render workaround at `Video.svelte:533-536` stays unnecessary); the main can keep `preload="metadata"` during the loop. An idle `preload="metadata"` element does not decode frames, so the "two decoders" cost in PITFALLS applies only if both play, which never happens here [ASSUMED: browser decoding behaviour]. The audit records the choice (CONTEXT lets it decide).
**Loop pause persistence (D-04):** add `loopPaused` to `videoPreferences` (`component-stores.svelte.ts`, in-memory, which is exactly "for the rest of the session" in a single page session). A full reload resets it. Note this in the audit; `sessionStorage` would survive reloads and is the stricter reading of "session" (Open Question 4).

### Pattern 3: Container-query sizing declared on the Layout wrapper
**What:** Put `@container` (Tailwind 4: `container-type: inline-size`) on the Layout wrapper `div` that holds `<Video>` (`Layout.svelte:121`). In `Video.svelte`, replace `100vw` with `100cqw`:
```svelte
<!-- configured-ratio mode (D-09) -->
style:--video-aspectRatio={measuredRatio ?? aspectRatio}
style:max-height="min(36rem, calc(100cqw / var(--video-aspectRatio)))"
style:min-width="min(100%, calc(36rem * var(--video-aspectRatio)))"
<!-- fitted mode (D-10): fixed box, video covers it -->
class="h-[var(--video-fittedHeight)] w-full" and on <video>: class="h-full w-full object-cover" style:object-position={OBJECT_POSITION[alignment ?? 'center']}
```
- `cq*` units resolve against the nearest **ancestor** query container. A container declared on the Video root would not apply to its own styles [CITED: developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_size_and_style_queries]. With no container ancestor (e.g. a future content-page video block, Phase 224), `cqw` falls back to the small-viewport unit `svw`, so the component still works outside Layout [CITED: MDN, container query length units].
- Use `inline-size`, **not** `@container-size`: size containment ignores content height, and the wrapper has only `max-h-dvh`, no definite height, so it would collapse to 0 (Pitfall 3).
- Map alignment through a static table to a CSS `object-position` value (`'top-left' → 'left top'` …), set as an inline style. That avoids dynamic Tailwind class names, which the scanner cannot see. Tailwind 4.3.3 does ship `object-top-left` etc. if static classes are preferred [VERIFIED: tailwindcss dist].
- SSR renders the configured ratio or the fitted height, so the box is right before hydration.

### Pattern 4: Report through the existing relay with a new explicit export
**What:** The reporter today only listens to `window` `error`/`unhandledrejection` and `handleError` navigation errors; it has **no public "report this caught error" function** [VERIFIED: `lib/clientErrors/reporter.ts`]. Add:
```typescript
/** Report an error the app caught and handled, as an unhandled rejection would be. */
export function reportClientError(error: unknown): void {
  pageReporter ??= createClientErrorReporter();
  pageReporter.reportCaught(error);   // internally: report('rejection', error, page.route.id)
}
```
Reuse kind `'rejection'` (for a rejected `play()`) or `'error'` (for a media error). **Do not add a new kind**: `CLIENT_ERROR_KINDS` is a closed vocabulary that the server re-scrubs (`lib/server/clientErrors/handler.ts`), and a new kind means server, scrub and spec changes.
- A `MediaError` has `code`/`message` but **no `name`**, so the reporter would type it `NonError`. Wrap it: `Object.assign(new Error(), { name: MEDIA_ERROR_NAMES[code] })` with names like `MediaErrSrcNotSupported` (they must match `ERROR_TYPE_PATTERN` `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$`). Messages of non-engine types are dropped by design (`ENGINE_ERROR_TYPES`), so no URL leaks [VERIFIED: `clientErrorReport.ts`].
- Dedup is per page by fingerprint, capped at 10 per page (`MAX_REPORTS_PER_PAGE`), so a looping failure cannot flood.

### Anti-Patterns to Avoid
- **`video.play().catch()`** with no handler (`Video.svelte:518`): it swallows `NotAllowedError` and leaves no affordance. Always `.then(resolve-event, classify-and-dispatch)`.
- **Calling `play()` after `setTimeout`/`await`** when sound must start: it loses transient user activation (Pitfall 2).
- **Destructuring `appSettings`** in Layout: read `ctx.appSettings.video.startMode` inside the template or a `$derived`.
- **Dynamic Tailwind class strings** like `` `object-${alignment}` ``: the scanner cannot see them.
- **`aria-live` on the loop or on a new state change**: the loop is `aria-hidden`; the play button's appearance needs no announcement (D-06: an ordinary state).
- **`{@html}` of cue text**: `buildTranscript` already interpolates raw cue text into `<p>` and relies on `sanitizeHtml` at render. Keep the sanitizer; 222 owns the caption renderer.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Reduced-motion detection | a new `matchMedia` wrapper | `#lib/utils/motion.ts` `prefersReducedMotion()` (one-shot), or `svelte/motion` `prefersReducedMotion.current` (reactive `MediaQuery`) | The project's gate already exists; the reactive one reacts if the OS setting changes mid-session |
| Error transport | a `fetch('/api/client-error')` in Video | `reportClientError` export on `reporter.ts` | Scrubbing, size cap, dedup, per-page cap and `credentials:'omit'` already exist |
| Responsive bounds | `ResizeObserver` + JS math | CSS container queries + `cqw` | No JS, works in SSR, no shift |
| Caption parsing (for SRT, in 222) | a hand SRT parser | decide in 222; native `<track>` needs VTT, and `media-captions` parses SRT if a library is accepted | Out of scope here; record it as a `fix-in-222` audit row |
| Logging | `console.debug` | `log.debug` from `@openvaa/app-shared` | Level-gated, configured in `hooks.client.ts` |

**Key insight:** the risky parts of this phase are policy and timing (autoplay, user activation, metadata order), not rendering. Keep those decisions in a pure, table-tested reducer and leave the DOM layer thin.

## Common Pitfalls

### Pitfall 1: The word "waiting" is already taken
**What goes wrong:** CONTEXT suggests extending `status` with `waiting → loading-main → playing`, but `status = 'waiting'` already means *buffering*: it is set by the media `waiting` event (`Video.svelte:198, 708`) and drives the spinner (`:855`).
**How to avoid:** Two separate fields: the watchdog's `status: 'normal' | 'buffering' | 'error-pending' | 'error'` (renamed) and the new `phase` (Pattern 1). Name the waiting loop `loop` in code.
**Warning signs:** a spinner showing while the loop plays, or the loop disappearing on a buffering event.

### Pitfall 2: User activation lost before `play()` with sound
**What goes wrong:** D-03 needs the main video to start unmuted on the press. Browsers allow unmuted playback only within a user activation. `load()` today defers `togglePlay('play')` by `setTimeout(225)` (`Video.svelte:568-576`), and WebKit is the strictest about activation that crosses a timer or `await` [ASSUMED].
**How to avoid:** The press handler sets `muted=false` and calls `main.play()` synchronously. With two elements there is no source swap to wait for. If `play()` still rejects with `NotAllowedError`, fall back to `muted=true; play()` and keep the button (record it in the audit).
**Warning signs:** a WebKit E2E where pressing play leaves the poster and button visible.

### Pitfall 3: `cqh` / `@container-size` with no definite height
**What goes wrong:** `container-type: size` applies size containment. The Layout wrapper's height comes from content (`max-h-dvh` only), so it collapses to 0 and the video disappears.
**How to avoid:** `@container` (inline-size) and `cqw` only. The fitted mode needs an explicit height rule, which is an open design value (Open Question 3).

### Pitfall 4: "Measured ratio replaces configured ratio" does shift the page
**What goes wrong:** If a configured ratio is wrong, swapping in the measured one on `loadedmetadata` resizes the box after first paint. That is a CLS event, and it contradicts the "does not shift" wording.
**How to avoid:** Accept it per D-11 and say so precisely in the reworded VIDEO-03 ("does not shift when the configured ratio matches the video; the fitted mode never shifts"). Test both: equal ratios give a zero size delta; unequal ratios resize once and only once. Guard `videoWidth`/`videoHeight` > 0 and finite.

### Pitfall 5: Errors on `<source>` children never reach `<video onerror>`
**What goes wrong:** With `<source>` children (which is how this player loads), a failed source fires `error` **at that `<source>` element**. The media element's own `error` event and `video.error` are not set when every source fails (the network state becomes `NETWORK_NO_SOURCE`) [CITED: developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/error_event; html.spec.whatwg.org "resource selection algorithm"]. Today's `onerror={() => status='error-pending'}` (`:709`) therefore never fires for 404s; only the 4 s watchdog notices.
**How to avoid:** Attach `onerror` to the **last** `<source>` (all sources failed) as well as to `<video>` (decode errors, `video.error`), and report both through `reportClientError`.

### Pitfall 6: The E2E placeholder media now generates reports
**What goes wrong:** `perm-question-video` seeds `/e2e-placeholder/*.webm|mp4|vtt|jpg`, which all 404. Once D-07 reports media errors, every video question in that project (and any spec on that seed) sends client error reports. The tests do not fail, but the dev server log fills, and a future "no client errors" assertion would trip.
**How to avoid:** Serve real tiny fixtures for the video specs (see Validation Architecture, "Media fixtures"), and assert the report only in the test that means to provoke it.

### Pitfall 7: `videoPreferences` defaults make two props dead
**What goes wrong:** `textTracksHidden = videoPreferences.current.textTracksHidden ?? !showCaptions` (`:160`) and `transcriptVisible = … ?? showTranscript` (`:284`): the store initialises those fields to `false`, not `undefined`, so `??` never falls back. `showCaptions` and `showTranscript` have no effect at mount.
**How to avoid:** Use `undefined`-initialised preferences, or an explicit "has the user chosen" flag. Record it as an audit finding (fix-in-221, since the split touches it).

### Pitfall 8: Overlapping `load()` calls
**What goes wrong:** Content routes call `video.load()` from `$effect`s, and the voter questions layout and the category page can both fire during one navigation. `load()` schedules an untracked `setTimeout(225)` per call with no cancellation, so two calls interleave their writes and play attempts.
**How to avoid:** A load token: each `load` increments a counter, and the deferred work checks it is still current. With two elements the 225 ms delay may be droppable entirely; measure it in the audit.

### Pitfall 9: jsdom has no media
**What goes wrong:** jsdom's `play/pause/load` are "not implemented" (`play` returns `undefined`), and `videoWidth`/`videoHeight` are always 0.
**How to avoid:** Follow `Layout.svelte.test.ts:80-92`: stub the prototype in `beforeAll` and restore it in `afterAll`. Define `videoWidth`/`videoHeight` per instance with `Object.defineProperty` and dispatch `new Event('loadedmetadata')`. Make `play` return `Promise.reject(new DOMException('x', 'NotAllowedError'))` for the rejection tests.

### Pitfall 10: Chromium in Playwright and H.264
**What goes wrong:** Playwright's Chromium build is open-source Chromium, which typically lacks proprietary codecs, so an `.mp4`/H.264 fixture will not decode [ASSUMED].
**How to avoid:** Generate WebM (VP8/VP9) fixtures with the system `ffmpeg` (`/usr/bin/ffmpeg` is present) and list the WebM source first. WebKit on Linux decodes through GStreamer, so also check which format it plays there; that check needs WebKit (see Environment).

## Code Examples

### Rejection-safe start (shell)
```typescript
// Sketch, consistent with Pattern 1/4.
function startMain(fromGesture: boolean): void {
  if (!main) return;
  if (fromGesture) { main.muted = false; main.currentTime = 0; }
  dispatch({ type: 'pressPlay' });
  const attempt = main.play();            // synchronous within the click handler
  attempt.then(
    () => dispatch({ type: 'playResolved' }),
    (e: unknown) => {
      const kind = classifyPlayRejection(e);
      if (kind === 'policy') log.debug('Video play() blocked by autoplay policy');
      else if (kind === 'other') reportClientError(e);
      dispatch({ type: 'playRejected', kind });
    }
  );
}
```

### E2E: stub play to reject, emulate reduced motion and saveData
```typescript
// Source: Playwright API — page.addInitScript, page.emulateMedia({ reducedMotion }) [CITED: playwright.dev/docs/api/class-page]
await page.addInitScript(() => {
  HTMLMediaElement.prototype.play = function () {
    return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
  };
});
await page.emulateMedia({ reducedMotion: 'reduce' });
// saveData (Chromium exposes navigator.connection; stub it for the gate):
await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
// Control assertion inside the page (the repo has two contradictory claims about emulateMedia reaching matchMedia — voter-results-redraw.spec.ts:19):
expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
```

### E2E: assert the relay report without the dev-server log
```typescript
const report = page.waitForRequest((r) => r.url().endsWith('/api/client-error') && r.method() === 'POST');
// … provoke a non-policy rejection (stub play → DOMException 'NotSupportedError') …
expect(JSON.parse((await report).postData()!)).toMatchObject({ kind: 'rejection', error: { type: 'NotSupportedError' } });
```
Check the exact path against `CLIENT_ERROR_PATH` (`${API_ROOT}/client-error`).

## Settings and Data Model Changes

**Recommended names** (Claude's discretion):

| Where | Change | Default |
|-------|--------|---------|
| `DynamicSettings` (`packages/app-shared/src/settings/dynamicSettings.type.ts`), new top-level `video` | `video: { waitingLoop: boolean; startMode: 'autoplay' \| 'click' }`, each with TSDoc | `dynamicSettings.ts`: `video: { waitingLoop: true, startMode: 'autoplay' }` (no change for existing deployments: D-02) |
| `StoredSettingsSchema` (`packages/app-shared/src/data/schemas/storedSettings.schema.ts`) | `video: z.strictObject({ waitingLoop: z.boolean().optional(), startMode: z.enum(VIDEO_START_MODES).optional() }).optional()` | Export `VIDEO_START_MODES = ['autoplay','click'] as const` from the settings module, as `HEADER_BACKGROUNDS` is |
| Guard test | `storedSettings.schema.test.ts` "accepts the package's own shipped `dynamicSettings` as a representative full payload" **fails until the schema has `video`** (top-level strict) | Good built-in guard; add LEVEL-2 unknown-key and wrong-enum tests |
| `VideoContent` (`packages/app-shared/src/data/customData.type.ts:215-240`) | `aspectRatio?: number`; `waitingSources?: Array<string>`; `alignment?: VideoAlignment` with `VIDEO_ALIGNMENTS = ['center','top','bottom','left','right','top-left','top-right','bottom-left','bottom-right'] as const` | `LocalizedVideoContent = LocalizedObject<VideoContent>` follows automatically |
| DB | **No migration.** `custom_data` has no schema validation for `video` (only number and multiple-choice bounds keys are checked in `103-questions.sql`/`105-answers.sql`); `app_settings.settings` is JSONB validated client-side by `StoredSettingsSchema` | [VERIFIED: schema grep] |
| dev-seed | `perm-question-video.ts` `placeholderVideo()`: add one carrier with `waitingSources` and one without `aspectRatio` (fitted) for the E2E; keep the existing q1/q3/q5 titles (spec pins `[VIDEO-…]` titles and `[QU1-VIDEO]`) | `packages/dev-seed/tests/templates/*` may snapshot settings (`base-app-settings.test.ts:110`) |
| Docs | `publishers-guide/app-settings/+page.md` (prose list) and `developers-guide/configuration/app-settings/+page.md` (table); regenerate component docs (`yarn workspace @openvaa/docs generate:component-docs`) after the `@component` docstring changes | — |
| Reading the settings | `Layout.svelte` passes `waitingLoop={ctx.appSettings.video?.waitingLoop}` / `startMode=…` to `<Video>` (Video stays a base component with no app-context read). `Layout.svelte.test.ts`'s fake `getAppContext` must gain `appSettings.video`, or Layout must default safely | Admin App also mounts Layout; harmless |

`translateVideoContent` (`lib/api/utils/translateVideoContent.ts`) has **no caller** outside its own file [VERIFIED: grep]. `custom_data.video` reaches routes untranslated. Record that as an audit row for 222 (per-locale captions).

## Audit Seed Findings (for `221-AUDIT.md`, D-12)

Evidence is `Video.svelte:<line>` unless stated. The dispositions are proposals; the audit plan confirms or changes them.

| # | Area | Finding | Sev. | Proposed disposition |
|---|------|---------|------|----------------------|
| A1 | Autoplay | `video.play().catch()` swallows every rejection (`:518`) | High | fix-in-221 (VIDEO-05) |
| A2 | Autoplay/iOS | Low Power Mode rejects muted autoplay; WebKit may still fire play events (PITFALLS 5, WebKit bug 216887) | High | fix-in-221 (state from the promise, not events); device walk → 222 |
| A3 | Autoplay | `autoplay` attribute (`:711`) **and** a programmatic `togglePlay('play')` in `load` (`:571`) double-start | Med | fix-in-221 |
| A4 | Autoplay | Chrome Media Engagement Index makes "autoplays for me" meaningless (PITFALLS 5) | Info | accepted (tests use fresh profiles plus stubs) |
| A5 | Motion | No reduced-motion gate; a loop would violate 2.2.2 without a pause control | High | fix-in-221 (D-04/D-05) |
| A6 | Data | `preload="auto"` (`:716`) on every video question | Med | fix-in-221 (`metadata`; `none` under `saveData`) |
| A7 | Data | `navigator.connection.saveData` is Chromium-only; `prefers-reduced-data` is unshipped | Info | accepted, with the kill switch as the operator control (D-01) |
| A8 | Element strategy | One vs two elements; track churn workaround (`:533-536`, `:572`) | Med | decide in the audit (Pattern 2 recommends two) |
| A9 | Errors | `<source>` errors never reach `<video onerror>` (`:709`); only the 4 s watchdog detects 404s | Med | fix-in-221 (Pitfall 5) |
| A10 | Errors | Error panel: `role="status"` **and** `aria-live="polite"` (redundant), focus not moved, close is a bare `✕` (`:858-873`); D-08 asks for a wording/focus/announcement judgement | Low | fix-in-221 (wording/roles); no retry (D-08) |
| A11 | Errors | `setInterval` cleared with `clearTimeout` (`:269`); `NodeJS.Timeout` type in browser code (`:206`) | Low | fix-in-221 (during the watchdog extraction) |
| A12 | Sizing | Ratio fixed by the prop; `100vw` clamps (`:670-675`) | High | fix-in-221 (VIDEO-03, D-09/10) |
| A13 | Sizing | Default `aspectRatio = 1` (`:121`) when absent | Med | fix-in-221 (fitted mode) |
| A14 | A11y | Progress bar is `role="progressbar"` labelled "Time remaining" (`components.video.progessbarLabel`, misspelt key) but shows elapsed; `aria-valuemax={duration}` can be `NaN`; not seekable (`:839-847`) | Med | fix-in-221 (label/valuemax); seekable slider → accepted or 222 |
| A15 | A11y | Three invisible tap zones are `aria-hidden` buttons with `tabindex=-1` containing sr-only text; the middle one's sr-only label says "jumpBack" (`:755`) | Low | fix-in-221 (label; still aria-hidden) |
| A16 | A11y | Transcript region `overflow-scroll` without `tabindex="0"`/role/label: axe `scrollable-region-focusable` | Med | fix-in-221 |
| A17 | A11y | `title` attribute and `aria-label` both on `<video>` (`:717-718`), so a tooltip duplicates the name | Low | fix-in-221 |
| A18 | A11y | `transition:fade` on the error panel ignores reduced motion | Low | fix-in-221 or accepted |
| A19 | A11y | No visible "play" affordance when paused at start (mute/play icons only in the row) | High | fix-in-221 (D-06 central button) |
| A20 | Captions | Browser-rendered captions with WebKit pseudo-element hacks (`:881-894`) | Med | fix-in-222 (VIDEO-06) |
| A21 | Captions | `<track srclang={locale}>` uses the UI locale, not the file's (`:729`) | Med | fix-in-222 |
| A22 | Captions | SRT unsupported by `<track>` (VTT only); D7 intro video ships `.srt` | Med | fix-in-222 (library vs own parser) |
| A23 | Captions | `translateVideoContent` is dead code; per-locale captions are not modelled | Med | fix-in-222 |
| A24 | Content | WCAG 1.2.5 audio description obligation (PITFALLS 6) | Info | fix-in-222 (docs/admin copy) |
| A25 | State | `showCaptions`/`showTranscript` props dead because the prefs default to `false` (`:160`, `:284`) | Med | fix-in-221 (Pitfall 7) |
| A26 | State | Overlapping `load()` calls race through untracked `setTimeout(225)` (`:568`) | Med | fix-in-221 (Pitfall 8) |
| A27 | Tracking | `startWithCaptions`/`endWithCaptions` record the `showCaptions` prop, not the real `textTracksHidden` (`:345`, `:367`) | Low | fix-in-221 (analytics truthfulness; check `events.schema.ts` vocabulary) |
| A28 | Transcript | `buildTranscript` interpolates raw cue text into HTML (`:624`), made safe only by `sanitizeHtml` at render (`:693`) | Low | accepted (sanitised); 222 revisits |
| A29 | Mobile | `disablepictureinpicture`; iOS native fullscreen drops app overlays (PITFALLS 6) | Med | fix-in-222 (native track in fullscreen) |
| A30 | Library | Vidstack spike outcome (with the deprecation) | — | decided by the spike |

## Vidstack Spike Plan (D-13)

**Time box:** one plan, one working session (about 4 hours of execution). Stop at the box, record what was learned, and decide. **Location:** a throwaway branch or worktree (`spike/221-vidstack`) off the phase branch, never merged. Only `221-AUDIT.md` § Library decision (and optionally a short `221-SPIKE-NOTES.md` in the phase dir) lands. The install sits behind a `checkpoint:human-verify` (Package Legitimacy).

**Known before the spike (measured this session):**
- `vidstack@1.15.7` is **deprecated on npm** with security-only maintenance until 2028-01; successor `@videojs/html` 10.x [VERIFIED].
- Svelte typings: the package ships `svelte.d.ts`, which declares `svelteHTML.IntrinsicElements` for `media-player`, `media-provider`, `media-captions`, … (web components, no Svelte components) [VERIFIED: tarball].
- SSR: the `exports` map routes `default`/`worker` to `./server/*.js` and `browser` to `./prod|dev/*`, so a plain import is SSR-safe in principle; custom-element upgrade happens on the client [VERIFIED: package.json exports]. Hydration of unknown elements under Svelte 5 is a spike check.
- Size: entry chunk 47.5 KB gzip (`vidstack/player` + `/player/ui`), 59.5 KB with `/player/layouts/default`; all chunks, lazy included, about 90 / 115 KB gzip (esbuild, minified, browser conditions) [VERIFIED: measured]. Compare with the current player's own chunk from `yarn workspace @openvaa/frontend build`.
- Captions: `media-captions` parses VTT, SRT and SSA/ASS and renders with CSS-customisable cues [VERIFIED: tarball README]. Vidstack contains a `NativeTextRenderer` that it switches to when native controls are shown, and it drives iOS fullscreen through `webkitSetPresentationMode` [VERIFIED: dev chunks]. Whether it puts the native track in `showing` during iOS native fullscreen is **unverified** (vidstack.io docs are blocked in this session).

**Prototype tasks (each pass/fail):**
1. Mount `<media-player>`/`<media-provider>` in a scratch `VidstackVideo.svelte` replacing `Video` in `Layout` behind a flag; SSR renders, hydration clean, no console errors.
2. `load(VideoContent)` swaps sources, poster and track and returns `Promise<boolean>`, with `VideoController.svelte.test.ts` semantics preserved.
3. Transcript mode: toggle between player and transcript; `toggleTranscript` callable from `VideoTranscriptAction`.
4. Cue jump: ±1 cue using the library's text-track API.
5. `onTrack`: produce the same `VideoTrackingEventData` (start/end muted, captions, transcript, jump string, `endAt`, `ended`, `error`).
6. Waiting loop: a muted loop then main-with-sound on press, without fighting the library's state (a second `<media-player>`? a source swap?).
7. Rejection: stub `play` to reject and observe the `auto-play-fail` event / `autoPlayError` state, then show our central play button.
8. Captions: load an `.srt` per locale; restyle the cues with CSS vars; check for a user-style hook.
9. a11y: jsdom axe (`lib/testing/axe.ts`) plus a keyboard pass on the default layout in Chromium.

**Decision rule (all four D-13 criteria count):** Vidstack wins only if 1–7 pass without patching internals **and** criterion 2 shows captions clearly better than a native-plus-own-renderer plan for 222 **and** the weight is acceptable **and** the deprecation is judged acceptable for the project's support horizon. **Recommendation:** treat deprecation as failing criterion 3 ("weight and SSR" read as long-term integration cost) unless the user explicitly rules otherwise. Native is then the expected outcome, and the later plans branch only if the spike overturns it.

## Runtime State Inventory

Not a rename/migration phase in the strict sense, but `VideoContent` and settings shapes change:

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | `custom_data.video` in questions/categories of existing projects: all have `aspectRatio` (required today) and none has `waitingSources`/`alignment` | None: additive, optional fields; existing data keeps configured-ratio mode |
| Live service config | `app_settings.settings` rows: none has `video` | None: optional, defaults apply |
| OS-registered state | None (verified: no OS-level registration involves the player) | None |
| Secrets/env vars | None | None |
| Build artifacts | `packages/app-shared` dist must be rebuilt for the frontend to see the new types (`yarn build --filter=@openvaa/app-shared`) | Build step in the plan |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Viewport-unit clamps | Container query units (`cqw`), Baseline widely available | 2023 | D-09 |
| Vidstack as the "modern" player | Vidstack deprecated → Video.js 10 (`@videojs/html`) | 10.0.0 on 2026-10-01; vidstack deprecation notice on 1.15.7 (2026-10-06) | Spike premise |
| `play()` returning void | `play()` returns a Promise that rejects (`NotAllowedError`, `AbortError`, `NotSupportedError`) | long-standing | Must be handled (A1) |

**Deprecated/outdated:** `vidstack` (all versions, per npm deprecation); `media-captions@latest` (0.0.18, 2024) vs `next` 1.0.4.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | WebKit requires `play()` with sound within the synchronous click handler; activation does not survive `setTimeout(225)` | Pitfall 2 | Sound start fails on iOS; the fallback (muted play plus button) still keeps VIDEO-05 |
| A2 | An idle `preload="metadata"` element does not decode frames, so two elements cost little | Pattern 2 | Memory on low-end phones; the audit can measure with DevTools |
| A3 | Playwright's Chromium lacks H.264 | Pitfall 10 | Low: use WebM regardless |
| A4 | iOS Low Power Mode rejects muted autoplay and may still fire play events (WebKit 216887) | Audit A2 | From PITFALLS research; verified only on a device (222 walk) |
| A5 | `page.emulateMedia({ reducedMotion })` reaches `matchMedia` | Code Examples | The spec includes an in-page control assertion, so a wrong assumption shows up as a clear failure |
| A6 | Vidstack's iOS fullscreen caption behaviour | Spike | Decided in the spike |
| A7 | All package dispositions (slopcheck not run) | Package audit | Human checkpoint before install |

## Open Questions (RESOLVED)

1. **Spike subject, given the deprecation.** D-13 locks Vidstack, which is now deprecated with a 2028 end of security support.
   - Recommendation: keep D-13 as written, record the deprecation as a finding, and ask the user at the start of the spike plan whether to (a) proceed with Vidstack only, (b) add `@videojs/html` 10.x as a second subject, or (c) close the spike on the deprecation alone. Plan for (a) with the decision rule above.
   - **RESOLVED:** D-16 — the spike subject is Video.js 10 (`@videojs/html`), not Vidstack (plan 221-05).
2. **WebKit in this container.** WebKit 26.6 (playwright webkit v2359) is not in `/opt/pw-browsers` (only Chromium), and `cdn.playwright.dev` / `playwright.download.prss.microsoft.com` are refused by the session proxy. CI's `yarn playwright install --with-deps` would install it.
   - Recommendation: ask the user to allow `cdn.playwright.dev` so that `yarn playwright install --with-deps webkit` works here (system deps also need apt). Until then, the WebKit project cannot meet the hard rule's local runs. **Do not** add an unconditional WebKit project: it would be red or "did not run" in every local full run. Fallback if the host stays blocked: cover D-14 in Chromium (mobile emulation, play stub, reduced motion, saveData stub) in this phase, and declare a WebKit project only behind an explicit env opt-in that CI sets, with a loud assertion (in the `assert-a11y-scan-wiring` spirit) that it is declared in CI. The user must accept that WebKit evidence then comes from CI.
   - **RESOLVED:** D-17 — Chromium locally (mobile emulation, play stub, reduced motion, saveData stub); WebKit only in CI, as the env-gated `perm-question-video-webkit` project with a wiring guard (plan 221-14), its CI result recorded at closure (plan 221-15).
3. **Fitted-mode box height.** "Fills the available container area" has no defined height, because the Layout wrapper's height is content-driven.
   - Recommendation: a token `--video-fittedHeight: min(36rem, 100cqw)` (square cap on phones, 36rem on desktop), confirmed at the UI checkpoint; or a project setting later.
   - **RESOLVED:** `min(36rem, 100cqw)` exposed as `--video-fittedHeight`, recorded in 221-AUDIT.md § Decisions (plan 221-01), confirmed at the 221-14 UI checkpoint (the 221-13 checkpoint before plan 221-11 was inserted and later plans renumbered).
4. **"Session" for loop-pause persistence (D-04).** In-memory (until reload) or `sessionStorage` (survives reload in the tab)?
   - Recommendation: `sessionStorage`, which is closer to the user's wording; one key, no personal data.
   - **RESOLVED:** `sessionStorage`, key `video-loopPaused`, through `sessionStorageState` (plans 221-10 and 221-12).
5. **Settings visibility for closed projects.** `get_public_app_settings` serves only four values to callers who cannot read the settings row. The Voter App is off in a closed project, so the new `video` settings are irrelevant there. No action, but note it.
   - **RESOLVED:** no action.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build/tests | ✓ | 24.21.0 | — |
| Playwright (`@playwright/test`) | E2E | ✓ | 1.63.0 | — |
| Chromium (Playwright) | E2E | ✓ | chromium-1243 in `/opt/pw-browsers` | — |
| **WebKit (Playwright)** | D-14 WebKit coverage | **✗** | needs webkit-2359; download host **blocked** | Chromium emulation plus CI-only WebKit (Open Question 2) |
| ffmpeg | generating WebM/MP4 test fixtures | ✓ | `/usr/bin/ffmpeg` | — |
| Docker/Supabase | E2E | ✓ after `openvaa-stack-up` | — | — |
| npm registry | spike install | ✓ | — | — |
| vidstack.io, github.com/vidstack | spike docs | ✗ (DNS/proxy refused; GitHub repo access not enabled) | — | Read the npm tarball's `.d.ts`/source (done here) |

**Missing dependencies with no fallback:** none block the native rework itself.
**Missing dependencies with fallback:** WebKit (above); Vidstack docs (tarball).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.1 (jsdom 30, `conditions: ['browser']`); Playwright 1.63.0 |
| Config file | `apps/frontend/vitest.config.ts`; `packages/app-shared` vitest; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend test:unit src/lib/components/video src/lib/contexts/layout src/lib/clientErrors src/lib/layouts/main` |
| app-shared | `yarn workspace @openvaa/app-shared test:unit` |
| Full unit | `yarn test:unit` |
| Targeted E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/221-NN-<p> --no-db-reset --no-watch --project perm-question-video` (pulls its perm-chain dependencies: the 218-02 targeted run executed **482** tests for this project's 4); likewise `--project client-error-reporting` if its spec changes, and `--project voter-journey` / `voter-journey-mobile` when Layout changes |
| Full suite (final plan only) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/221-full --no-db-reset --no-watch`, judged against **1027** plus summed deltas |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| VIDEO-01 | Every audit row dispositioned | doc check (verifier greps `221-AUDIT.md` for rows without a disposition) | `grep -c` in verification | ❌ Wave 0 (the audit plan creates it) |
| VIDEO-02 | Shell API stable: `load`→`Promise<boolean>`, `togglePlay('pause')`, `toggleTranscript()`, `bind:mode` | unit (mount) | `… test:unit src/lib/components/video/Video.svelte.test.ts` | ❌ |
| VIDEO-02 | VideoController unchanged | unit | `… test:unit src/lib/contexts/layout/VideoController.svelte.test.ts` | ✅ |
| VIDEO-02 | Every reducer transition | unit (table) | `… test:unit src/lib/components/video/videoPlayback.test.ts` | ❌ |
| VIDEO-03 | Ratio guard (0, NaN, Infinity), measured replaces configured, alignment map | unit | `videoSizing.test.ts` | ❌ |
| VIDEO-03 | No shift: fitted box `boundingBox()` equal before/after `loadedmetadata`; configured-equal-ratio equal | E2E (Chromium) | perm-question-video new test | ❌ |
| VIDEO-04 | Loop shown when `waitingSources` and allowed; hidden under reduced motion / saveData / kill switch / rejected loop; loop toggle labelled and keyboard-operable; pause sticky | unit (mount) + E2E (reduced motion, saveData stub, mobile) | Video.svelte.test.ts; perm-question-video | ❌ |
| VIDEO-04 | Start mode `click` shows poster plus button | unit + E2E (re-seeded setting via `updateAppSettings`, restored in `afterAll`, as the hideVideo slice does) | perm-question-video | ❌ |
| VIDEO-05 | `play` → `NotAllowedError` gives a visible labelled central button and no report; other rejection gives the button plus a POST `/api/client-error` with the type | unit + E2E (`addInitScript` stub; `waitForRequest`) | perm-question-video | ❌ |
| VIDEO-05 | `reportClientError` scrub/dedup/cap | unit | `src/lib/clientErrors/reporter.test.ts` | ✅ (extend) |
| Settings | Schema accepts the shipped defaults with `video`; rejects unknown key / bad enum | unit | `packages/app-shared …/storedSettings.schema.test.ts` | ✅ (extend) |
| D-14 WebKit | Rejection/loop/reduced-motion specs under WebKit | E2E (WebKit) | blocked here (Open Question 2) | ❌ |

### Media fixtures (Wave 0)
Generate tiny deterministic fixtures with `ffmpeg -f lavfi -i testsrc=size=320x180:rate=10 -t 2 -c:v libvpx-vp9 …` (main 16:9, 2 s), a 9:16 loop (1 s), a 0.8-ratio clip for the D7 shape, a 1-cue `.vtt`, and a JPEG poster, all a few KB. Serve them for the `/e2e-placeholder/**` URLs with `page.route(…, r => r.fulfill({ path }))` in the video fixture, so the dev-seed URLs stay as they are. **Verify media interception in a red-first run**: if range requests through `route.fulfill` misbehave, upload the fixtures to the seed's public storage bucket instead, as portraits are. Keep the existing visibility-only tests unchanged, so their titles stay pinned.

### Sampling Rate
- **Per task commit:** the quick unit command above (under 30 s).
- **Per plan close:** `yarn test:unit` + `yarn lint:check` (includes the comment hygiene and i18n gates) + one targeted green E2E run per affected project, with test-count deltas and title pins recorded against 218-full.
- **Phase gate:** the final plan's full-suite run green (1027 + deltas), no void.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/components/video/videoPlayback.test.ts`, `videoSizing.test.ts`, `videoCues.test.ts`
- [ ] `apps/frontend/src/lib/components/video/Video.svelte.test.ts`, with shared jsdom media stubs (extract the `Layout.svelte.test.ts:80-92` stub into `lib/testing/` and reuse it)
- [ ] `tests/tests/fixtures/media/*` (generated WebM, VTT, JPEG) and the route-fulfil helper in `video.fixture.ts`
- [ ] `tests/tests/fixtures/shared/video.fixture.ts`: add a play-button locator, a loop-toggle locator and a loop element locator (new `testIds.shared.*`)
- [ ] WebKit browser install (blocked; Open Question 2)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | — (settings writes already go through the existing admin/RLS path) |
| V5 Input Validation | yes | `StoredSettingsSchema` (zod strictObject) for `video`; `VideoContent` URLs come from operator-authored `custom_data`; transcript HTML through `sanitizeHtml`; enum-check `alignment` before mapping (an unknown value falls back to `center`) |
| V6 Cryptography | no | — |
| V7 Error Handling and Logging | yes | Report via the scrubbing relay only; no media URL or message for non-engine types; `NotAllowedError` at debug level only |
| V14 Configuration | yes | `crossorigin="anonymous"` kept on both elements (a CORS-tainted track would otherwise fail on cross-origin captions) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| HTML injection via transcript or cue text | Tampering | `sanitizeHtml` at render; never `{@html}` raw cue text |
| Report flooding from a looping failure | DoS | Per-page fingerprint dedup and `MAX_REPORTS_PER_PAGE=10`; server bucket 60/1 s |
| Personal data in reports (video URLs with tokens) | Information disclosure | Non-engine messages dropped, frames path-only; wrap `MediaError` with a code-derived name only |
| CSS injection via `alignment` into `style:object-position` | Tampering | Static lookup table, never interpolate the raw value |

## Sources

### Primary (HIGH confidence)
- Codebase, read directly: `apps/frontend/src/lib/components/video/{Video.svelte,Video.type.ts,component-stores.svelte.ts}`, `lib/contexts/layout/{VideoController.svelte.ts,.test.ts,layoutContext.svelte.ts,layoutContext.type.ts}`, `lib/layouts/main/{Layout.svelte,Layout.svelte.test.ts}`, `lib/dynamic-components/topBarActions/VideoTranscriptAction.svelte`, the content routes, `lib/clientErrors/{reporter.ts,clientErrorReport.ts}`, `hooks.client.ts`, `lib/utils/motion.ts`, `packages/app-shared/src/{data/customData.type.ts,settings/dynamicSettings*.ts,data/schemas/storedSettings.schema.ts}`, `packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts`, `tests/tests/specs/perm/perm-question-video.spec.ts`, `tests/tests/fixtures/shared/video.fixture.ts`, `tests/playwright.config.ts`, `.github/workflows/main.yaml`
- npm registry (`npm view`, 2026-12-13): vidstack 1.15.7 (deprecated), media-captions 0.0.18/1.0.4, @videojs/html 10.9.0, video.js dist-tags
- vidstack 1.15.7 tarball: `README.md`, `AGENTS.md`, `package.json` exports, `svelte.d.ts`, dev chunks; media-captions 1.0.4 README
- tailwindcss 4.3.3 `dist/lib.js` (`@container` variants, `object-*` values, `cq*` units)
- `npx playwright install --dry-run webkit` (webkit v2359, WebKit 26.6) and proxy refusal of its hosts

### Secondary (MEDIUM confidence)
- MDN: container query length units and the no-container fallback; `HTMLMediaElement` `error` event with `<source>` children
- Playwright API docs: `page.emulateMedia({ reducedMotion })`, `addInitScript`, `waitForRequest`, `route.fulfill`
- Project research: `.planning/workstreams/voter-production/research/{ARCHITECTURE.md §4, PITFALLS.md 5–6, STACK.md}`

### Tertiary (LOW confidence)
- iOS Low Power Mode and user-activation details (training knowledge plus PITFALLS); Vidstack's iOS fullscreen caption handling (inferred from source names only)

## Metadata

**Confidence breakdown:**
- Codebase inventory / API surface: HIGH (grep-verified)
- Standard stack: HIGH (installed versions and registry checked)
- Spike facts: HIGH for deprecation and size; MEDIUM/LOW for runtime behaviour (docs unreachable)
- Pitfalls: HIGH for 1, 3, 5, 6, 7, 8, 9 (code- and spec-based); MEDIUM for 2, 4, 10

**Research date:** 2026-12-13
**Valid until:** 2027-01-12 for the codebase facts; re-check the Video.js 10 / Vidstack status before the spike if it starts later than a week from now (fast-moving)
