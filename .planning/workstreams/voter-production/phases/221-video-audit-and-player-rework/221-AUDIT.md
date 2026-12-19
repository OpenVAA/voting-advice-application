# Phase 221: Video Player Audit (VIDEO-01)

**Written:** 2026-12-13 (plan 221-01)
**Subject:** `apps/frontend/src/lib/components/video/Video.svelte` (916 lines) and its surroundings
**Status:** Closed (plan 221-15). Every row is dispositioned; every `fix-in-221` row names the commit that closed it. See § Closure.

## Scope and evidence

**Read for this audit (line numbers as of commit `79ae1e267`):**

- `apps/frontend/src/lib/components/video/Video.svelte`, the whole file (1-916): the docstring (1-70), props (115-135), state and preferences (155-300), the error watchdog (198-270), tracking (330-370), controls (400-470), `togglePlay` (505-520), `load()` (520-578), `buildTranscript` (595-625), the markup (665-875) and the styles (877-916).
- `apps/frontend/src/lib/components/video/component-stores.svelte.ts` (1-24): the in-memory `videoPreferences` (`muted`, `textTracksHidden`, `transcriptVisible`), all initialised to `false`.
- `apps/frontend/src/lib/layouts/main/Layout.svelte` (115-135): the single app-wide `<Video>` mount and its wrapper `div` (the future `@container`).
- `apps/frontend/src/lib/api/utils/translateVideoContent.ts` (1-12): no caller outside its own file.
- `packages/dev-seed/src/templates/e2e/perm/perm-question-video.ts` (35-40): the `/e2e-placeholder/*` media that 404.
- Research: `221-RESEARCH.md` § Audit Seed Findings (A1-A30), § Pattern 2, Pitfalls 1-10, Open Questions 3 and 4, § Settings and Data Model Changes; `research/PITFALLS.md` Pitfall 5 and Pitfall 6; `221-CONTEXT.md` D-01..D-17.

**Evidence policy (D-14, D-17):**

- Every playback transition is unit tested against a pure reducer (no DOM), and the components are mount-tested in jsdom with `HTMLMediaElement.prototype.play` stubbed (Pitfall 9).
- Browser evidence in this container is Chromium only: mobile emulation, `play()` stubbed to reject with `NotAllowedError`, reduced motion emulated, `saveData` stubbed. WebKit cannot be installed here (the proxy blocks `cdn.playwright.dev`).
- A WebKit video project is declared in CI only (env-gated, with a wiring guard, plan 221-14), and its CI result is recorded at closure (plan 221-15).
- A real iPhone walk (Low Power Mode on, native fullscreen) is a human verification item carried to Phase 222's device walk. It does not block closing 221.

Evidence references are `Video.svelte:<line>` unless another file is named.

## Findings

Severity: High (the voter can be left without a working control or the requirement fails), Med (wrong behaviour or a WCAG failure with a workaround), Low (polish, analytics truthfulness, redundancy), Info (environmental fact, no code defect).

| ID | Area | Finding | Severity | Evidence | Disposition | Reason | Plan | Status |
|----|------|---------|----------|----------|-------------|--------|------|--------|
| A1 | Autoplay | `video.play().catch()` swallows every rejection, so a blocked start leaves no affordance and no report | High | `:518` | fix-in-221 | VIDEO-05, D-07: classify the rejection; `NotAllowedError` is a state, others go to the relay | 221-10 | closed (716ad0d7b) |
| A2 | Autoplay / iOS | iOS Low Power Mode rejects even muted inline autoplay, and WebKit may still fire play events (WebKit bug 216887), so event-driven state believes it is playing | High | PITFALLS 5; `:705-711` (state from events) | fix-in-221 | Take state from the `play()` promise, not events; the real-device check goes to Phase 222's walk. Closed in code: the phase is taken from the `play()` promise; the real-device walk stays with Phase 222 | 221-10 | closed (716ad0d7b) |
| A3 | Autoplay | The `autoplay` attribute and a programmatic `togglePlay('play')` in `load()` both start the video | Med | `:711`, `:571` | fix-in-221 | One start path, driven by the reducer and `startMode` | 221-10 | closed (716ad0d7b, 139cbc01e) |
| A4 | Autoplay | Chrome's Media Engagement Index makes autoplay behaviour differ between a developer profile and a fresh one | Info | PITFALLS 5 | accepted | Environmental; tests run in fresh profiles with `play()` stubbed, so no test relies on engagement | — | open |
| A5 | Motion | No reduced-motion gate and no pause control for a looping video (WCAG 2.2.2) | High | no `prefersReducedMotion` use in the file | fix-in-221 | D-04, D-05: poster under reduced motion; a visible, labelled loop pause toggle. Closed: `VideoLoopToggle` (`video-loop-toggle`), a labelled icon button in the loop's bottom-left corner, reachable by keyboard and separate from the play button, pauses and resumes the loop; the choice lasts the tab's session (`loopPausedPreference`, also after a reload). Reduced motion, data saving and a rejected loop `play()` show the poster and the play button; `video.waitingLoop: false` removes the loop. E2E (perm-question-video): "the waiting loop's pause toggle works by keyboard and stays paused after a reload", "reduced motion: the poster and play button show instead of the waiting loop", "data saving: the poster and play button show instead of the waiting loop", "waitingLoop off: q3 has no loop and starts like a video without one", "phone: a rejected waiting loop falls back to the poster and play button" | 221-12 | closed (392cd3dc9) |
| A6 | Data | `preload="auto"` downloads every video question's media | Med | `:716` | fix-in-221 | `metadata` for the main element, `none` under `saveData` | 221-10 | closed (139cbc01e) |
| A7 | Data | `navigator.connection.saveData` is Chromium-only and `prefers-reduced-data` is unshipped | Info | PITFALLS 5 | accepted | No better signal exists; `saveData` is used where present and the `video.waitingLoop` kill switch is the operator control (D-01) | — | open |
| A8 | Element strategy | One element would swap sources between the loop and the main video, needing the Chrome track-churn workaround | Med | `:533-536`, `:572` | fix-in-221 | Decided: two elements (see Decisions); the loop is mounted only while the loop phase lasts | 221-10 | closed (716ad0d7b) |
| A9 | Errors | Errors on `<source>` children never reach `<video onerror>`, so a 404 is noticed only by the 4 s watchdog and never reported | Med | `:709`, `:720-724` | fix-in-221 | Listen on the last `<source>` and on `<video>`, report through the relay (RESEARCH Pitfall 5) | 221-10 | closed (139cbc01e) |
| A10 | Errors | The error panel has both `role="status"` and `aria-live="polite"`, focus is not managed, and the close control is a bare `✕`; D-08 asks for a wording, focus and announcement judgement | Low | `:858-874` | fix-in-221 | Wording and roles fixed; no retry control (D-08). Closed: wording kept; redundant aria-live removed; close control labelled; no retry (D-08). Focus stays where it is: a status message does not take focus | 221-11 | closed (a71ba080c) |
| A11 | Errors | `setInterval` cleared with `clearTimeout`; `NodeJS.Timeout` type in browser code | Low | `:246`, `:269`, `:206` | fix-in-221 | Corrected during the watchdog extraction | 221-08 | closed (bce3ac113) |
| A12 | Sizing | The ratio is fixed by the prop and clamped with viewport units | High | `:673-675` | fix-in-221 | VIDEO-03, D-09, D-18: the configured ratio stays and the video is letterboxed inside it (`object-fit: contain`), the measured ratio never resizes the box; container units | 221-13 | closed (2cc060b3e) |
| A13 | Sizing | `aspectRatio` defaults to 1 when absent, so an unconfigured video is a square | Med | `:121` | fix-in-221 | D-10: fitted mode when no ratio is configured | 221-13 | closed (2cc060b3e) |
| A14 | A11y | The progress bar is labelled "time remaining" (misspelt key `progessbarLabel`) but shows elapsed time; `aria-valuemax={duration}` can be `NaN`; it is not seekable | Med | `:839-847` | fix-in-221 | Label (`progressLabel`) and the `NaN`/`Infinity` valuemax fixed in `VideoControls.svelte`; a seekable slider is fix-in-222 (the keyboard walk owns it) | 221-09, 222-12 | closed (97cec5fda, f3aeeb40c) |
| A15 | A11y | The middle invisible tap zone's sr-only label says "jumpBack" | Low | `:755` | fix-in-221 | Correct the label; the zones stay `aria-hidden` | 221-09 | closed (97cec5fda) |
| A16 | A11y | The transcript region scrolls (`overflow-scroll`) with no `tabindex="0"`, role or label (axe `scrollable-region-focusable`) | Med | `:689` | fix-in-221 | Make the region focusable and named | 221-09 | closed (97cec5fda) |
| A17 | A11y | `title` and `aria-label` both on `<video>`, so a tooltip duplicates the name | Low | `:717-718` | fix-in-221 | Keep `aria-label` only | 221-09 | closed (97cec5fda) |
| A18 | A11y | `transition:fade` on the error panel ignores reduced motion | Low | `:862` | fix-in-221 | Gate the fade on reduced motion. Closed: the fade lasts 0 ms under reduced motion | 221-11 | closed (a71ba080c) |
| A19 | A11y | No visible play affordance when paused at the start; only the small row icons | High | `:765-836` (the icon row) | fix-in-221 | D-06: poster with a large, labelled central play button | 221-10 | closed (716ad0d7b) |
| A20 | Captions | Captions are browser-rendered and styled through WebKit pseudo-element hacks | Med | `:881-894` | fix-in-222 | VIDEO-06 (app-rendered captions) | 222-08 | closed (518574124) |
| A21 | Captions | `<track srclang={locale}>` uses the UI locale, not the caption file's | Med | `:729` | fix-in-222 | Per-locale captions are modelled in 222 | 222-06, 222-08 | closed (437936a6f, 518574124) |
| A22 | Captions | `<track>` accepts only VTT; the D7 intro video ships `.srt` | Med | `:726-730`; FEATURES D7 | fix-in-222 | Library parser or own, decided in 222 | 222-02, 222-08 | closed (a1d28abdd, 518574124) |
| A23 | Captions | `translateVideoContent` is dead code; `custom_data.video` reaches routes untranslated, so per-locale captions are not modelled | Med | `translateVideoContent.ts:1-12` | fix-in-222 | Belongs with per-locale captions | 222-06 | closed (d673b61f6, 437936a6f) |
| A24 | Content | WCAG 1.2.5 audio description obligation is not documented for authors | Info | PITFALLS 6 | fix-in-222 | Docs and admin copy | 222-14 | closed (a9a5a34a5) |
| A25 | State | `showCaptions` and `showTranscript` props are dead at mount: the preferences default to `false`, so `??` never falls back | Med | `:160`, `:284`; `component-stores.svelte.ts` | fix-in-221 | RESEARCH Pitfall 7; the split touches it | 221-08 | closed (afded3b9b, c54b6a671, a8ce03679) |
| A26 | State | Overlapping `load()` calls race through an untracked `setTimeout(225)` with no cancellation | Med | `:568-577` | fix-in-221 | A load token (RESEARCH Pitfall 8) | 221-10 | closed (716ad0d7b) |
| A27 | Tracking | `startWithCaptions` and `endWithCaptions` record the `showCaptions` prop, not the real `textTracksHidden` | Low | `:345`, `:367` | fix-in-221 | Analytics truthfulness; check the `events.schema.ts` vocabulary | 221-08 | closed (bce3ac113, afded3b9b) |
| A28 | Transcript | `buildTranscript` interpolates raw cue text into HTML, safe only because `sanitizeHtml` runs at render | Low | `:624`, `:693` | accepted | The sanitiser is applied at the only render site; Phase 222 replaces the caption and transcript renderer (threat T-221-01) | 222-08 | closed (518574124) |
| A29 | Mobile | `disablepictureinpicture`; iOS native fullscreen drops app overlays, so app captions vanish there | Med | `:714`; PITFALLS 6 | fix-in-222 | The native track in fullscreen is part of 222's caption work | 222-11 | closed (4fad34ed0) |
| A30 | Library | Library versus native: the Video.js 10 (`@videojs/html`) spike outcome; Vidstack is deprecated (D-16) | — | RESEARCH § Summary; `221-SPIKE-NOTES.md` | accepted | Verdict: native. Parity was reachable, but captions are the browser's own (no SRT, `::cue` only, same iOS fullscreen path), the question route gains 82.1 KB gzip (ceiling 50 KB) and the 10.x line is ten weeks old; see § Library decision | 221-05 | closed |
| A31 | Autoplay / Motion | The main video still autoplays (muted) under reduced motion when no loop exists | Low | `:711` | accepted | The main video shows a visible pause control, and the operator can choose click-to-play (D-02), so existing deployments see no change | — | open |
| A32 | State | The buffering status is named `waiting`, which collides with the waiting loop | Med | `:198`, `:708`, `:855` | fix-in-221 | RESEARCH Pitfall 1: rename to `buffering`, separate from the playback phase | 221-08 | closed (bce3ac113) |
| A33 | Testing | The E2E placeholder media 404, so the visibility spec never plays, and once media errors are reported every video question would send reports | Med | `perm-question-video.ts:37-39` | fix-in-221 | RESEARCH Pitfall 6: serve real tiny fixtures. Closed: generated VP9/H.264 clips, a one-cue VTT and a poster answer the seed's `/e2e-placeholder/**` URLs through `serveVideoMedia`, installed by the spec's file-level `beforeEach`; the seed is used by no other spec | 221-04 | closed (27026fca4) |
| A34 | Autoplay | A gesture play with sound can still be rejected by policy | High | D-03; RESEARCH Pitfall 2 | fix-in-221 | Retry muted once, then fall back to the poster and play button | 221-10 | closed (716ad0d7b) |
| A35 | A11y | The caption toggle's label names the current state, not the action (`hideCaptions` shown while captions are hidden) | Low | `:788` | fix-in-221 | A toggle's label names what pressing it does | 221-09 | closed (97cec5fda) |
| A36 | A11y / Controls | The control row's buttons (`bg-white/30`, white icon) fall below WCAG 1.4.11's 3:1 non-text contrast over white or light picture areas (1:1 over white), and the loop toggle's `bg-black/60` disc vanishes over black; found at the plan 221-14 UI review (`fitted-desktop`, `ratio-16x9-letterboxed`, `loop-paused`) | Med | `VideoControls.svelte`, `VideoLoopToggle.svelte`, `VideoPlayButton.svelte` | fix-in-221 | One treatment for all three: a `bg-black/60` disc inside a 2px white ring, so the ring holds against dark areas and the disc against light ones (worst case 3.45:1 at mid grey; the white icon on the disc at least 5.7:1); black and white literals, so both themes draw it alike; a two-tone focus indicator. Closed by `ab180cc09` (control row, play button) with `c7a43a885` (loop toggle) | 221-14 | closed (ab180cc09, c7a43a885) |

**Pitfall 5 mapping (PITFALLS.md Pitfall 5 → rows):** muted autoplay blocked in Low Power Mode with events still firing → A2; the swallowed rejection → A1; Chrome Media Engagement Index → A4; reduced motion and WCAG 2.2.2 → A5; `preload="auto"` data cost → A6; `saveData` being Chromium-only (and `prefers-reduced-data` unshipped) → A7; two elements versus one → A8.

**Counts:** 36 rows. fix-in-221: 25 (A1-A3, A5, A6, A8-A19, A25-A27, A32-A36). fix-in-222: 6 (A20-A24, A29). accepted: 5 (A4, A7, A28, A30, A31).

## Decisions

1. **Element strategy: two elements (A8).** The main `<video>` always exists (poster, `<track>`, `preload="metadata"`) and stays idle while a separate decorative loop element covers it, mounted only while the playback phase is `loop` or `loop-paused`. Reasons: the main element's `loadedmetadata`, and so its measured dimensions, are never the loop's; there is no `<track>` churn, so the Chrome duplicate-render workaround stays unnecessary; the main element keeps `preload="metadata"` during the loop. Both never play at once, so the double-decode cost PITFALLS names does not arise.
2. **Playback phase separate from buffering status.** The voter-visible phase is `idle`, `loop`, `loop-paused`, `poster`, `starting-main`, `playing`, `paused`, `ended`, driven by a pure reducer. The network/buffering status is a separate field with the values `normal`, `buffering`, `error-pending`, `error`. Reason: `waiting` already means buffering (A32, RESEARCH Pitfall 1), and a single field would let a buffering event remove the loop or show the spinner over it.
3. **Setting names.** `video.waitingLoop: boolean` (default `true`) and `video.startMode: 'autoplay' | 'click'` (default `'autoplay'`), as a new top-level `video` object in `DynamicSettings`. Reason: one namespace for player settings; the defaults keep existing deployments unchanged (D-02). Per video, `VideoContent` gains `waitingSources?: Array<string>`, an optional `aspectRatio` and `alignment?: VideoAlignment` with the nine values `center`, `top`, `bottom`, `left`, `right`, `top-left`, `top-right`, `bottom-left`, `bottom-right` (default `center`). The alignment maps through a static lookup to a CSS `object-position` value (threat T-221-04), never into a dynamic class name.
4. **Kill switch versus gates.** With `video.waitingLoop` off, every video behaves as if it had no `waitingSources` (D-01): the main video starts per `startMode`. Reduced motion, `saveData` or a rejected loop `play()` instead show the poster and play button (D-05). Reason: the kill switch is an operator choice about the content; the gates are the voter's environment.
5. **Fitted-mode box height (research open question 3).** `min(36rem, 100cqw)`, exposed as the custom property `--video-fittedHeight`: a square cap on phones, 36rem on desktop. Reason: the Layout wrapper's height is content-driven, so "fill the container" needs an explicit height, and `cqh` is unusable without size containment (RESEARCH Pitfall 3). Confirmed at the plan 221-14 UI checkpoint.
6. **Loop-pause persistence (research open question 4).** The paused loop persists in `sessionStorage` for the tab session, key `video-loopPaused`, through `sessionStorageState`. Reason: it is the closer reading of D-04's "for the rest of the session" (it survives a reload in the tab), and it holds no personal data.
7. **`preload` policy.** `metadata` for the main element; `none` when `saveData` is true. Reason: A6; the poster and the first frame need no more than metadata.
8. **The loop element** is `aria-hidden`, muted, `playsinline`, `tabindex="-1"` and has no captions (D-05: decorative).
9. **Sizing (D-18, 2026-12-13, supersedes D-09/D-11's "the measured ratio wins").** With a configured `aspectRatio` the box keeps that ratio before and after load and the main video is drawn inside it with `object-fit: contain`, letterboxed when the video's own ratio differs. Without one, the box fills its container (decision 5) and the video covers it at its alignment. The measured `videoWidth`/`videoHeight` never resize the box in either mode, so the page never shifts on load; they may be read only for internal placement (controls or captions over the picture). Closed by plan 221-13 (A12, A13).

## Library decision

**Subject:** `@videojs/html` 10.9.0, Video.js 10 (D-16, replacing Vidstack, which is deprecated with security fixes only until January 2028). Prototyped by plan 221-05 in a throwaway worktree (`spike/221-videojs` from `1c33f31aa`, never pushed, removed with its branch): a `VideojsVideo.svelte` with the same `load`/`togglePlay`/`toggleTranscript`/`bind:mode`/`onTrack` contract, mounted in place of `Video` in `Layout.svelte`. Per-check evidence, sizes and versions: `221-SPIKE-NOTES.md`.

**Approvals.** Package: the user approved `@videojs/html@10.9.0` at the legitimacy checkpoint; the installed tarball's integrity equals the approved `sha512-/qa5/PXbCyTJEEXke1y7aI/aZ8mc2DIE8LUjPXCnVO3oe3SPfDgqBIks+GmI8KUscVrZXrkYjTilhfqpK4KPvA==`. Age gate: the repo's `npmMinimalAgeGate: 7d` blocked the 2-day-old release; the user chose to override it for 10.9.0 in the throwaway worktree only. It was done in the worktree's own `.yarnrc.yml` (`npmPreapprovedPackages: ['@videojs/*', 'video.js@10.9.0']`; the unscoped `video.js@10.9.0` is a 48 KB, script-free dependency of `@videojs/core` from the same repository and release). The main tree's `.yarnrc.yml` and lockfile never changed.

### 1. Feature parity (checks 2–7)

All six pass without patching library internals: `load` swaps sources, poster and track and returns `Promise<boolean>`; transcript mode and `toggleTranscript` work; ±1 cue jump runs on the library's `watchTextCues`/`textCues`/`seek`; `onTrack` produces every `VideoTrackingEventData` field; a muted `<background-video>` loop hands over to the main video with sound on a real press; a stubbed `play()` rejection surfaces as a rejected `store.play()` and our play button appears. What the library leaves to us is what plans 06–15 already build: the loop is a second element outside the player store (Decision 1 with a library element in it, and no reduced-motion or pause handling of its own); `store.error` stays `null` on a rejection, so classifying and reporting it (A1, D-07) remains our code; the packaged skin's markup is private, so the transcript and skip controls either sit outside it or require ejecting the skin source, and the skin keeps its own two play buttons next to ours.
Criterion verdict: library

### 2. Captions for Phase 222 (check 8)

No gain over native. Video.js 10 renders captions with the browser ("Style them with the `::cue` pseudo-element"); there is no app-rendered caption layer (A20) and no SRT parser (a `.srt` track loads with 0 cues, A22). Per-locale selection is the platform's `textTracks` behind `selectSubtitlesTrack` or a radio-group component. In iOS fullscreen it falls back to `webkitSetPresentationMode('fullscreen')` on the `<video>`, where the system player draws the native track, the same path a native player has (A29). Phase 222's own renderer would still be needed on top of the library.
Criterion verdict: native

### 3. Weight and SSR (check 1 and the measured weight)

SSR renders the custom-element markup with no errors, hydration logs nothing, and the production build passes with static imports; the skin's shadow DOM and controls exist only after the client upgrade. Weight fails the rule: the voter question route's client assets grow from 560.7 to 642.8 KB gzip, **+82.1 KB** net of the removed `Video.svelte` (ceiling 50 KB), in one 87.6 KB chunk loaded by the main layout on every page. Footprint: 15 packages, 20 optional peers. Maturity: 10.0.0 shipped 2026-10-01 and nine minors followed in ten weeks; adopting it means taking releases newer than the repo's 7-day age gate or lagging them, on a line with no track record over the project's support horizon.
Criterion verdict: native

### 4. A11y and iOS (check 9 and the source)

The library's controls are accessible: jsdom axe passes, Chromium axe finds 0 WCAG 2.1 AA violations, and a keyboard walk reaches every control with a name. It adds nothing on iOS: inline playback is the `playsinline` attribute we already set, fullscreen on iPhone is the native presentation (above), and Low Power Mode appears only as a documented constraint ("can block even muted autoplay … keep a manual play control"), with no detection or state of its own. Both the library and the native plan reach the same a11y and iOS outcome; the library adds a second set of play buttons to reconcile.
Criterion verdict: native

**Decision rule:** Video.js wins only if checks 2–7 pass without patching internals (met), criterion 2 is clearly better than native plus our own renderer (not met), the added gzip on question routes is at most 50 KB (not met: 82.1 KB), and maturity is acceptable for the support horizon (not met). Three of the four conditions fail.

Verdict: native

Plans 221-06..221-15 proceed as written.

## Carried to Phase 222

- A14 (part): a seekable progress slider, owned by the keyboard walk (VIDEO-08).
- A20: app-rendered captions in place of the browser renderer (VIDEO-06).
- A21: `srclang` from the caption file, not the UI locale.
- A22: SRT support.
- A23: per-locale captions; `translateVideoContent` wired or removed.
- A24: WCAG 1.2.5 audio description guidance for authors.
- A29: the native track in iOS fullscreen.
- The real-iPhone walk: Low Power Mode on (A2, A34) and native fullscreen (A29), per D-14.

## Closure

**Closed:** 2026-12-14 (plan 221-15).

| Count | Rows |
|-------|------|
| Rows total | 36 (A1-A36) |
| fix-in-221 closed | 25 of 25 (A1-A3, A5, A6, A8-A19, A25-A27, A32-A36), each with its closing commit in the Status column |
| fix-in-222 carried | 6 (A20, A21, A22, A23, A24, A29), plus the seekable-slider part of A14 |
| accepted | 5 (A4, A7, A28, A30, A31) |

No `fix-in-221` row is open, and no row was re-dispositioned at closure. A33 had been closed in code by plan 221-04 (`27026fca4`) and only its Status flipped here. A36 was added at the plan 221-14 UI review and closed in the same phase.

**Carried to Phase 222 (fix-in-222):**

- A14 (part): a seekable progress slider (VIDEO-08, the keyboard walk).
- A20: app-rendered captions in place of the browser renderer (VIDEO-06).
- A21: `<track srclang>` from the caption file, not the UI locale.
- A22: SRT support.
- A23: per-locale captions; `translateVideoContent` wired or removed.
- A24: WCAG 1.2.5 audio description guidance for authors.
- A29: the native track in iOS fullscreen.
- Not a row: the real-iPhone walk (Low Power Mode on for A2 and A34, native fullscreen for A29), per D-14.

**Closed in Phase 222** (2026-12-17, plan 222-14): every carried row is closed. A14's seekable slider by 222-12 (`f3aeeb40c`); A20, app-rendered captions, by 222-08 (`518574124`); A21, the caption layer's `lang` and the track's `srclang` from the caption file, by 222-06 (`437936a6f`) and 222-08 (`518574124`); A22, SRT, by the parser of 222-02 (`a1d28abdd`) wired in 222-08; A23, per-locale captions resolved once in `VideoController.load` with `translateVideoContent` removed, by 222-06 (`d673b61f6`, `437936a6f`); A24, the WCAG 1.2.5 duty in the developers' and publishers' docs, by 222-14 (`a9a5a34a5`); A28, the transcript built from parsed cues with no HTML, by 222-08 (`518574124`); A29, the native track `showing` in iOS native fullscreen, by 222-11 (`4fad34ed0`). The real-iPhone walk (Low Power Mode for A2 and A34, native fullscreen for A29) is not a row; it runs in plan 222-15 from `222-DEVICE-WALK.md`.
