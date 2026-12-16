# Phase 222: App-Rendered Captions - Research

**Researched:** 2026-12-16
**Domain:** Svelte 5 video player: an in-house caption parser and renderer (WebVTT and SRT), viewer caption settings, the native-track handover in iOS fullscreen, and keyboard, VoiceOver and touch accessibility
**Confidence:** MEDIUM-HIGH. The codebase findings are HIGH: every file named was read. iOS fullscreen behaviour is LOW-MEDIUM: it rests on WebKit bug reports and needs the real-iPhone pass.

**Checkout note:** this research read the tree at `8a34b0bbe`, on branch `claude/project-thread-22eag7`. That is the 222 context commit on top of the 220 close. The orchestrator named `feat/voter-production-readiness`. The plans should state which branch they run on.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Data model (VIDEO-06, A21, A23)
- **D-01:** `captions` becomes a locale map (`{ fi: url, en: url, … }`) on one video. A whole video per locale stays possible through the existing localized fields. `translateVideoContent` is wired so routes get the current locale's content (or removed in favour of the path that does).
- **D-02:** When the current locale has no caption file, fall back to the project's default locale's file, and mark the caption layer and native track with that file's language (`lang`/`srclang` from the file's locale, never the UI's).
- **D-03 (Kalle):** Caption-less videos are allowed, but only with an explicit flag. Proposed name `noSpeech: true` (final name the planner's call, documented): the video has no speech or meaningful audio, so captions are not required. Such a video must carry a localized `description` (its text alternative, WCAG 1.2.1 video-only), used as the video's accessible description; no caption button and no caption-derived transcript. A purely decorative clip (the waiting loop) stays `aria-hidden` as in 221 D-05 and needs no description. Without the flag, a missing caption file in every locale is refused on write/seed as today.

#### Caption language
- **D-04:** Captions follow the UI locale only; no language picker in the player.

#### Settings button (VIDEO-07)
- **D-05:** One settings button in the video controls opens a small panel with:
  - caption size, 4 steps in `em` (scales with zoom, 1.4.4/1.4.10);
  - colour presets: white, yellow, black text, each with a background that always passes contrast;
  - background: solid, semi-transparent, none (none adds a text outline);
  - **(Kalle)** playback speed with YouTube's picks: 0.25, 0.5, 0.75, Normal (1), 1.25, 1.5, 1.75, 2. Captions and the native track follow `currentTime`, so they stay in sync at every speed; a test pins that.
- **D-06:** Saved on the device (localStorage) and applied to every video. Respect `prefers-contrast`.
- **D-07:** In iOS native fullscreen (`webkitbeginfullscreen`) the native track is switched to `showing`, and back to `hidden` on end; the app layer hides meanwhile.

#### Rendering (VIDEO-06)
- **D-08:** The caption layer is `aria-hidden="true"`, never live. The transcript stays the screen-reader path.
- **D-09:** Supported markup: `<i>`, `<b>`, `<u>` mapped to elements built by the app; voice tags shown as plain text; line breaks kept. Placement honours only top or bottom (`line`); finer positioning ignored. Cue text is never inserted as HTML. The transcript is built from the same parsed cues (closes A28's reliance on `sanitizeHtml`).

#### Parsing (A22)
- **D-10:** Own parser, no library, for VTT and SRT, detected by content not by extension. The same cues feed the app layer, the native track (as a generated VTT blob) and the transcript.
- **D-11 (Kalle):** Lenient, "less prissy than the built-in ones": accept `,` or `.` before milliseconds, missing hours, 1–3 digit fractions, stray spaces, BOM, CRLF/CR, missing or extra blank lines and missing cue numbers; skip a broken cue rather than the whole file; sort cues by start. Unit tests with a malformed-file corpus.

#### The walk (VIDEO-08, A14)
- **D-12:** macOS VoiceOver walk automated with Guidepup on Kalle's Mac (like the ranking walk in the `voiceover` project). Keyboard and touch covered by Playwright specs. Kalle does one short real-iPhone pass (VoiceOver, native fullscreen captions, Low Power Mode, carried from 221 D-14) from a checklist the phase writes. Every finding is fixed.
- **D-13:** The progress bar becomes a seekable slider (A14 remainder), keyboard operable.

#### Content duty (A24)
- **D-14:** WCAG 1.2.5 audio-description duty documented in the docs only; Admin copy follows with the Admin App video editor.

### Claude's Discretion
- Component split (e.g. `VideoCaptions.svelte`, `VideoSettings.svelte`, parser module), the panel's widget (popover vs dialog), preset colour values, the storage key and schema of the saved preferences, the final name of the D-03 flag.

### Deferred Ideas (OUT OF SCOPE)
CONTEXT.md has no `## Deferred Ideas` section. Its Phase Boundary puts these outside the phase: a viewer-facing caption language picker, the Admin App video editor, and the #726 playlist.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIDEO-06 | Captions are drawn by the app from VTT or SRT files, per locale. They use the file's own language and never inject cue HTML. | § Data model and validation; § Pattern 1 (parser), Pattern 2 (cue tree rendering), Pattern 3 (caption box over the picture), Pattern 4 (native track blob); Pitfalls 1-6, 9 |
| VIDEO-07 | A viewer can set caption size, colour and background, and the choice is remembered. In iOS native fullscreen, the native caption track is shown instead. | § Pattern 5 (preferences store), Pattern 6 (settings modal), Pattern 4 (fullscreen handover); § Contrast table; Pitfalls 7, 8, 10, 11 |
| VIDEO-08 | The video and caption behaviour is walked by keyboard, with VoiceOver on iOS and macOS, and on touch. Every finding is fixed. | § Pattern 7 (seek slider); § The walk: VoiceOver harness status; § Validation Architecture; Open Questions 1 and 2 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule.** A failing or "did not run" test blocks the plan, and no test may be called flaky. Within the phase, use targeted runs: each new or rewritten test goes red first, then green, and each plan makes one targeted green run per affected project after its last code commit. The wrapper keeps only its last `--project`, so that means one `tests/scripts/e2e-run.sh … --project <p>` per project. Every plan records per-project test-count deltas and title pins against the last full run. **One full run at the phase's end**, judged against `220-full-3`: 1085 tests in 147 projects, `perm-question-video` 18 and `voter-prefs-tracking` 26 (counted from `tests/e2e-runs/220-full-3/results.json`) [VERIFIED: codebase]. Run `openvaa-stack-up` before any E2E run in this cloud box. `E2E_SLOW_HOST=1` is set.
- **Void runs:** exit 8 together with `VOID-host-suspend.txt` is not evidence. Rerun it under a new `--run-dir`.
- **Comment hygiene** under `apps/`, `packages/` and `tests/`:
  - no history in comments;
  - no planning references beyond `see phase N`;
  - nothing addressed to the reviewer;
  - TSDoc on every exported symbol.

  `yarn assert:comment-hygiene` gates this.
- **Svelte 5 context rule.** Never destructure a reactive accessor such as `appSettings` or `locale` from `getVoterContext()` or `getAppContext()`. Never alias `dataRoot`. The component context's `locale` is a plain string; `Video.svelte:117-119` already reads it that way.
- **Components skill:**
  - runes only;
  - the prop type lives in a co-located `.type.ts`;
  - `concatClass` for classes;
  - an `index.ts` barrel;
  - a load-bearing `@component` docstring, regenerated into the docs with `yarn workspace @openvaa/docs generate:docs`;
  - WCAG 2.1 AA, gated by axe.
- **Svelte warnings:** an accepted warning carries `// svelte-warning: accepted — <reason>` directly above the line.
- **Localization:** every user-facing string goes into all 7 catalogues (en, fi, sv, da, et, fr, lb), and `src/lib/types/generated/translationKey.ts` is regenerated with `yarn workspace @openvaa/frontend generate:translation-key-type`. `translations.test.ts` fails on a string identical to the base locale's unless its allowlist names it [VERIFIED: codebase].
- **TypeScript strictly:** no `any`.
- **Never commit secrets.**
- **Check `.agents/code-review-checklist.md`.**
- **Results-navigation invariants:**
  - `viewTransition.ts:60` strips the view-transition names whenever any `dialog[open]` exists, so a settings `<dialog>` is safe during a navigation;
  - add no tracked `url` read to the `(located)` load.

## Summary

Phase 221 left the player on the native `<video>` with browser-rendered captions. The Video.js comparison chose native because Video.js offers no app-rendered layer and no SRT support (221-AUDIT § Library decision) [VERIFIED: codebase]. Phase 222 replaces the browser renderer with three in-house pure modules and two small components:

- **The parser:** one lenient parser turns a VTT or SRT file into one cue model.
- **The VTT serializer:** turns that model into the VTT blob behind the native `<track>`.
- **The cue-tree and transcript builder:** produces the caption nodes and the transcript paragraphs.
- **The caption overlay:** a component drawn from `currentTime`.
- **The settings dialog:** a component holding the size, colour, background and speed choices.

The `currentTime` binding in Svelte 5.57.1 is updated every animation frame while playing (`node_modules/svelte/src/internal/client/dom/elements/bindings/media.js`) [VERIFIED: codebase]. Looking up the active cues from `currentTime` therefore stays in sync at any `playbackRate` without `cuechange`.

The data side is thinner than CONTEXT.md assumes:

- **Nothing refuses a caption-less video on write or seed today.** The only gate is the player's `hasContent = !!title && !!sources?.length && !!captions` (`Video.svelte:125`), which simply hides the player. No zod schema, dev-seed pass or database check looks at `custom_data.video` [VERIFIED: codebase grep].
- **`custom_data.video` reaches the routes raw.** `toDataObject` does not localize `customData` (`supabaseDataProvider.ts:739-766`).
- **Three call sites pass it straight to `video.load(…)`:** the voter questions layout, the category intro, and the contestant question page.
- **`translateVideoContent` has no callers.**

The clean seam is in three parts:

- an app-shared `StoredVideoContentSchema` plus a pure `resolveVideoContent(stored, locale, defaultLocale)`;
- the resolution called once, in `VideoController.load`, so all three sites and Phase 223's content-page block go through it;
- a dev-seed writer pass that refuses an invalid video before anything is written, as Pass 0c does for customization.

The walk needs infrastructure that is not on this branch. The Guidepup `voiceover` project lives on `origin/feat/voiceover-tests` (PR #946), which is **closed and unmerged**: its base `feat/preference-order-question` was shipped as a restacked review stack, and the voiceover layer was never carried across [VERIFIED: `gh api repos/OpenVAA/voting-advice-application/pulls/946`, `git merge-base`]. The plans must port about seven files and three `@guidepup/*` devDependencies.

There is a bigger gap. With `playsinline` set, no `controls` attribute and no fullscreen button, an iPhone user has no way into native fullscreen. D-07's handover and the checklist's "native fullscreen captions" item cannot be exercised until a fullscreen control exists, or the team accepts that D-07 is defensive only. See Open Question 1.

**Primary recommendation:**

- **Content:** resolve stored video content in `VideoController.load` through an app-shared schema and resolver, and validate it in the dev-seed writer.
- **Captions:** parse captions with one lenient pure parser into a node tree rendered by a recursive Svelte snippet (text interpolation only), and feed the same cues to a VTT blob `<track>` that is `hidden` and switched to `showing` on `webkitbeginfullscreen`.
- **Settings:** keep the viewer's choices in one `localStorageState` key, applied through lookup tables, and edit them in the existing `Modal` with four `RadioGroup`s.
- **Progress:** make the progress bar a native `<input type="range">`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Stored video shape and the D-03 rule (`noSpeech` + `description`, captions required otherwise) | Shared package (`@openvaa/app-shared` zod schema) | dev-seed writer (refuses on seed); frontend resolver (drops invalid on read) | One schema shared by the writer and the reader, as `StoredSettingsSchema` and `StoredCustomizationSchema` are |
| Per-locale resolution (captions locale map, whole video per locale, default-locale fallback, file language) | Shared package (pure `resolveVideoContent`) | `VideoController.load` (supplies `locale` and the project default locale) | Pure and unit-testable; one call site serves the 3 routes and Phase 223 |
| Fetching, decoding and parsing caption files | Browser / client (`Video` player) | — | Caption files are fetched only in the browser; SSR renders an empty player |
| Drawing captions over the picture, the native track blob, fullscreen handover | Browser / client | — | DOM, `currentTime`, `TextTrack` and blob URLs |
| Caption style and speed preferences | Browser / client (`localStorage` via `localStorageState`) | — | D-06: device-only; never sent anywhere |
| Database enforcement of the video shape | Database / Storage | — | **Not in this phase.** No writer outside dev-seed writes `custom_data.video`; flag for the Admin video editor phase |

## Standard Stack

### Core
No new runtime package. Everything is in-house or already installed.

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| svelte | 5.57.1 | `bind:currentTime` (requestAnimationFrame while playing), `bind:playbackRate`, recursive `{#snippet}` | Already the stack [VERIFIED: node_modules/svelte/package.json] |
| zod | catalog (app-shared depends on it; 4.3.6 per `storedImage.schema.ts` docblock) | `StoredVideoContentSchema` with `superRefine` for D-03 | The pattern of `src/data/schemas/*.schema.ts` [VERIFIED: codebase] |
| Native `HTMLTrackElement` / `TextTrack` | platform | Native track for iOS fullscreen, fed by a `Blob` URL | D-10 locks it |
| `TextDecoder` | platform | UTF-8 (fatal), then a `windows-1252` fallback for legacy SRT | Platform API, no dependency |

### Supporting (already in the tree, reuse)

| Component / helper | Path | Use |
|--------------------|------|-----|
| `Modal` / `ModalContainer` | `apps/frontend/src/lib/components/modal/` | The settings panel: top layer, Escape, focus handling, `openDialogs` stack [VERIFIED: codebase] |
| `RadioGroup` | `apps/frontend/src/lib/components/input/RadioGroup.svelte` | Each setting is one `<fieldset>`/`<legend>` group with `selected` + `onchoose` [VERIFIED: codebase] |
| `localStorageState` | `apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts:37` | Versioned, cross-tab-following preferences handle [VERIFIED: codebase] |
| `Button` (icon variant), `Icon` `settings` | `components/button`, `components/icon/icons.ts:73` | The settings button [VERIFIED: codebase] |
| `expectNoAxeViolations` (jsdom), `assertAxeScan` (Playwright) | `#lib/testing/axe.ts`, `tests/tests/utils/axeScan.ts` | The a11y gates [VERIFIED: codebase] |
| `reportClientError` | `#lib/clientErrors/reporter.ts` | Report a caption fetch or parse failure, as media errors are reported [VERIFIED: codebase] |

### Dev-only, Mac-only (the VoiceOver walk, if ported)

These packages come from the closed PR #946's lockfile (they were in use before) and must be re-approved.

| Package | Version on PR #946 | Latest (npm) | Purpose |
|---------|--------------------|--------------|---------|
| `@guidepup/guidepup` | 0.40.0 | 0.41.0 | Drives VoiceOver |
| `@guidepup/playwright` | 0.21.0 | 0.21.0 (peer `@playwright/test >=1.62.1`, `@guidepup/guidepup >=0.38.0`) | `voiceOverTest` fixture |
| `@guidepup/setup` | 0.29.3 | 0.30.0 | One-off machine setup script |

Recommendation: port the PR's pinned versions. They are older than the repo's `npmMinimalAgeGate: 7d`. The newer 0.41.0 and 0.30.0 were published 2026-12-04, also older than 7 days, but nobody has run them here.

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Own parser | `vtt.js`, `subsrt`, `srt-parser-2` | Locked out by D-10 |
| `<track src=blob:>` | `video.addTextTrack()` + `addCue(new VTTCue(...))` | **Rejected:** there is no `removeTextTrack`. The single app-wide Layout player would accumulate one track per `load()` for the life of the tab, and a track's language is fixed at creation. A `<track>` element can be removed and re-keyed [ASSUMED: platform knowledge; HTML has no removeTextTrack API] |
| `Modal` dialog for settings | Popover API (`popover="auto"`) or an in-box disclosure | An in-box panel is clipped by the player's `overflow-hidden` box and the Layout's `max-h-dvh overflow-hidden` wrapper (`Layout.svelte:122`), and a 16:9 box on a 360 px phone is about 200 px tall. A popover escapes clipping, but `dialog[open]` (the VT name strip) does not see it, CSS anchor positioning is not universal, and it has no focus containment |
| Native `<input type="range">` | An ARIA `role="slider"` div | The native input gives keyboard, touch and VoiceOver adjustment for free; a custom slider must re-implement all three |

**Installation:** none for the app. For the voiceover port only: `yarn add -D @guidepup/guidepup@0.40.0 @guidepup/playwright@0.21.0 @guidepup/setup@0.29.3`, at the root, as on the PR. Gate it behind `checkpoint:human-verify`.

## Package Legitimacy Audit

slopcheck could not be run. Its installation was refused by this session's permission classifier, so every package below is tagged `[ASSUMED]`.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `@guidepup/guidepup` | npm | latest modified 2026-12-04; line exists since well before PR #946 | not checked | github.com/guidepup/guidepup | not run | `[ASSUMED]`: planner adds `checkpoint:human-verify` before install |
| `@guidepup/playwright` | npm | latest modified 2026-10-25 | not checked | github.com/guidepup/guidepup-playwright | not run | `[ASSUMED]`: checkpoint |
| `@guidepup/setup` | npm | latest modified 2026-12-04 | not checked | github.com/guidepup/setup | not run | `[ASSUMED]`: checkpoint. It also pulls `@guidepup/record@0.3.0` (PR lockfile) |

**Packages removed due to slopcheck [SLOP] verdict:** none (not run).
**Packages flagged as suspicious [SUS]:** none (not run). `npm view … scripts.postinstall` printed nothing for the three packages [VERIFIED: npm registry].
*slopcheck was unavailable, so every package above is `[ASSUMED]` and the planner must gate each install behind `checkpoint:human-verify`. The app itself installs nothing.*

## Architecture Patterns

### System Architecture Diagram

```
custom_data.video (DB jsonb, raw)          dev-seed template
        │                                        │
        │                        Writer Pass 0d: StoredVideoContentSchema.safeParse
        │                        (refuse → throw before any write)
        ▼
route effect (voter questions layout │ category intro │ contestant question page)
        │  video.load(customData.video)
        ▼
VideoController.load ──► resolveVideoContent(stored, getLocale(), getDefaultLocale())
        │                   ├─ whole-video-per-locale? pick locale (translateObject rules)
        │                   ├─ invalid shape → undefined (log + report) → player stays hidden
        │                   └─ captions: {src, lang} from locale map, else default locale, else first
        ▼
Video.load(resolved)
        ├─ noSpeech → no caption fetch, no caption button, aria-describedby=description
        └─ captions.src ──fetch (AbortController, load token, size cap)──► bytes
                              ▼
                        decodeCaptionBytes (UTF-8 fatal → windows-1252; BOM)
                              ▼
                        parseCaptions(text)  → Cue[] (sorted, broken cues skipped)
              ┌───────────────┼──────────────────────────┐
              ▼               ▼                          ▼
   activeCues(cues,      serializeVtt(cues)        buildTranscript(cues)
   currentTime)          → Blob → objectURL        → paragraphs of nodes
              ▼               ▼                          ▼
   <VideoCaptions>       <track kind=captions        transcript region
   aria-hidden, lang,    srclang={file lang}         (rendered as elements)
   style from prefs      mode='hidden'>
   over picture rect          │
              ▲               │ webkitbeginfullscreen → mode='showing', overlay hidden
              │               │ webkitendfullscreen  → mode='hidden',  overlay shown
              │
   videoCaptionPreferences (localStorage) ◄── <VideoSettings> modal (size/colour/bg/speed)
                                                    └─► video.playbackRate + defaultPlaybackRate
```

### Recommended Project Structure

```
packages/app-shared/src/data/
├── schemas/storedVideo.schema.ts        # StoredVideoContentSchema (+ .test.ts), D-03 superRefine
├── resolveVideoContent.ts               # pure resolver (+ .test.ts): locale map, fallback, file lang
└── customData.type.ts                   # VideoContent becomes the RESOLVED shape; StoredVideoContent added
apps/frontend/src/lib/components/video/
├── captions/
│   ├── parseCaptions.ts                 # lenient VTT+SRT → Cue[] (+ corpus tests)
│   ├── cueText.ts                       # cue payload → CueNode tree (i/b/u/text), entity decode
│   ├── serializeVtt.ts                  # Cue[] → VTT text for the native track
│   ├── decodeCaptionBytes.ts            # BOM, UTF-8 fatal, windows-1252 fallback
│   └── activeCues.ts                    # cues active at t (binary search or linear)
├── captionStyle.ts                      # prefs + prefersMoreContrast → classes (lookup tables)
├── VideoCaptions.svelte (+ .type.ts)    # the aria-hidden overlay
├── VideoSettings.svelte (+ .type.ts)    # Modal + 4 RadioGroups + live sample
├── component-stores.svelte.ts           # + videoCaptionPreferences (localStorageState)
├── videoCues.ts                         # buildTranscript re-based on Cue[]; findCue on Cue[]
└── VideoControls.svelte                 # + settings button, range slider replacing progressbar
apps/frontend/src/lib/api/utils/translateVideoContent.ts   # DELETE (dead; replaced by resolver)
```

### Data model and validation (D-01, D-02, D-03)

Types. Keep the player's prop type as the *resolved* shape and add a stored shape:

```ts
// Stored (custom_data.video) — what authors and the seed write
type StoredVideoContent = {
  title: LocalizedString | string;
  sources: Array<string>;
  poster: string;
  captions?: LocalizedString | string;     // string = legacy single file, language = project default locale
  noSpeech?: true;                          // D-03 flag (name: planner's call; `noSpeech` recommended)
  description?: LocalizedString;            // required when noSpeech
  transcript?: LocalizedString | string;    // authored HTML, still sanitised at render
  waitingSources?: Array<string>; aspectRatio?: number; alignment?: VideoAlignment;
};
// custom_data.video: StoredVideoContent | Record<locale, StoredVideoContent>  (whole video per locale)

// Resolved (player props)
type VideoContent = { title: string; sources; poster; captions?: { src: string; lang: string };
  noSpeech?: true; description?: string; transcript?: string; waitingSources?; aspectRatio?; alignment? };
```

- **Telling the two stored shapes apart:** a single video has a `sources` array; a whole-video-per-locale value is an object whose values are such videos. The resolver picks the locale with `translateObject`'s rules: exact locale, then a soft match, then the default locale, then the first key (`i18n/init.ts:87-102`) [VERIFIED: codebase].
- **Caption fallback (D-02):** `captions[locale]`, else `captions[defaultLocale]`, else the first non-empty entry. `lang` is the **key it came from**. A legacy string gets `lang = defaultLocale` (documented).
- **Schema rules (`superRefine`):**
  - if `noSpeech !== true`, there must be at least one non-empty caption URL;
  - if `noSpeech === true`, `description` needs at least one non-empty locale string, and captions must be absent, so a contradiction is refused rather than ignored;
  - every object is `z.strictObject`, because strictness does not descend (the documented lesson in `storedImage.schema.ts:17`).
- **Where the rule is enforced:**
  - (1) dev-seed `Writer.write` gets a new **Pass 0d** next to 0b/0c (`packages/dev-seed/src/writer.ts:146-161`) that parses every `questions[*].custom_data.video` and `question_categories[*].custom_data.video` and throws, naming the template, the row and the issue paths, before `bulkImport`;
  - (2) the frontend resolver `safeParse`s and returns `undefined` on failure (log, and report through `reportClientError` as a content error), so a bad row hides the player instead of crashing the route;
  - (3) the admin writer's `merge_question_custom_data` is used only by argument condensation and question info, which never write `video`.
  - **No database check in this phase:** it would need a migration and pgTAP, and the Admin video editor phase owns writes. Record this as a known gap.
- `translateVideoContent.ts` is **deleted**. The resolver replaces it, and `TemporarySetQuestionData.customData.video?: LocalizedVideoContent` (`dataWriter.type.ts:985`) moves to the stored type.
- **Where to resolve:** `VideoController.load` (`contexts/layout/VideoController.svelte.ts:25`) with `getLocale()` and `getDefaultLocale()`. A locale switch is a full reload (`LanguageSelection.svelte:38` uses `data-sveltekit-reload`), so reading the locale at load time is correct [VERIFIED: codebase].

### Pattern 1: Lenient parser (D-10, D-11)

**What:** one tokenizer over lines. A line that matches the timing regex starts a cue; everything up to the next blank line or the next timing line is its payload.

**Content detection:** after stripping the BOM and leading whitespace, the file is VTT if it starts with `WEBVTT`; otherwise it is treated as SRT. Detection only decides two things:

- whether `NOTE`, `STYLE` and `REGION` blocks are skipped (VTT);
- whether `{\anN}` override tags are read for placement (SRT).

Timing regex, prescriptive:

```ts
// hours optional, any digit count; minutes/seconds 1-2 digits; fraction optional, 1+ digits, '.' or ','; stray spaces
const TS = String.raw`(?:(\d+)\s*:\s*)?(\d{1,2})\s*:\s*(\d{1,2})(?:\s*[.,]\s*(\d+))?`;
const TIMING = new RegExp(String.raw`^\s*${TS}\s*(?:-->|->|[–—]>)\s*${TS}(.*)$`);
// fraction "5" = 0.5 s (decimal fraction, right-padded), not 5 ms — document this choice
```

The rules:

- Normalise `\r\n` and `\r` to `\n`.
- A cue number is the bare-integer line immediately before a timing line. Drop it when the cue had no blank line before it; this handles a missing blank line. A file with no cue numbers parses the same.
- Skip a cue when the end is not after the start, the payload is empty, or a timestamp is unparseable. Never abort the file.
- VTT cue settings after the end time: read only `line:` (Pattern 3) and ignore the rest.
- SRT trailing `X1:… Y1:…` coordinates are ignored. `{\an7}`, `{\an8}` and `{\an9}` mean top; every other `{\…}` override is stripped.
- Sort stably by `start`, then by `end`.
- Cap the input, for example at 1 MiB of text and 10 000 cues. Beyond the cap, stop parsing and report.
- The output is `type Cue = { start: number; end: number; nodes: Array<CueNode>; placement: 'top' | 'bottom' }`.

**Corpus for the unit tests**, one fixture per row:

- a BOM file;
- CRLF and CR line endings;
- `,` and `.` before the fraction;
- 1-, 2- and 3-digit fractions, and a missing fraction;
- missing hours;
- `0:00:01,000` (one-digit hours);
- stray spaces around the arrow and the separators;
- no blank line between cues;
- extra blank lines;
- missing cue numbers;
- a cue with end before start, skipped while its neighbours are kept;
- an unparseable timestamp, skipped;
- unsorted cues;
- overlapping cues;
- a VTT file with `NOTE`, `STYLE` and `REGION` blocks;
- VTT `line:0`, `line:-1`, `line:10%` and `line:90%,end`;
- SRT `{\an8}`;
- a payload containing `-->` (treated as a new timing line only when the whole line matches);
- a windows-1252 SRT with `ä ö å`;
- a UTF-16LE file with a BOM, if supported, or an explicit refusal;
- an empty file;
- a file of garbage, which parses to 0 cues without throwing.

### Pattern 2: Cue text to a node tree, rendered without HTML (D-09)

```ts
type CueNode = { type: 'text'; text: string } | { type: 'i' | 'b' | 'u'; children: Array<CueNode> };
```

The tokenizer:

- **Tags it knows:** `<i>`, `<b>` and `<u>` (with their closers) become element nodes.
- **Tags it unwraps:** `<v Name>` (plain text; the annotation is not shown, which matches browser rendering; see Assumptions A4), `<c.cls>`, `<lang xx>`, `<ruby>`, `<rt>`, `<font …>` and `<span>`. The tag is dropped and its text kept.
- **Timestamp tags** `<00:00:01.000>` are dropped.
- **Anything else that starts with `<`** and does not match `^</?(i|b|u|v|c|lang|ruby|rt|font|span)\b[^>]*>` or a timestamp is **literal text**, so "a < b" and "<3" survive.
- **Unbalanced tags** close at the end of the cue.
- **Character references:** decode `&amp; &lt; &gt; &nbsp; &lrm; &rlm;`, `&#NN;` and `&#xHH;`; leave any other `&name;` as written.
- **Line breaks** stay `\n` inside text nodes. The container sets `white-space: pre-line`.

Rendering:

```svelte
{#snippet node(n: CueNode)}
  {#if n.type === 'text'}{n.text}{:else if n.type === 'i'}<i>{#each n.children as c}{@render node(c)}{/each}</i>{:else if n.type === 'b'}<b>{#each n.children as c}{@render node(c)}{/each}</b>{:else}<u>{#each n.children as c}{@render node(c)}{/each}</u>{/if}
{/snippet}
```

Text interpolation escapes everything. **No `{@html}` anywhere on the cue path.** The transcript built from cues renders the same nodes in `<p>` elements, keeping the existing rule that a trailing dash continues into the next cue (`videoCues.ts:19-50`). The authored `transcript` HTML stays on `{@html sanitizeHtml(...)}`, the only HTML path, unchanged. That closes A28.

### Pattern 3: Caption box over the picture, in both sizing modes

- **`ratio` mode** (`object-contain`; the box ratio R_b is the configured `aspectRatio`). Once metadata gives the media ratio R_m = `videoWidth / videoHeight`, the picture rectangle in percentages is:
  - when R_m > R_b: `width: 100%; height: (R_b / R_m) * 100%; top: (100 − h) / 2 %`;
  - otherwise: `height: 100%; width: (R_m / R_b) * 100%; left: (100 − w) / 2 %`.

  This is a pure `pictureRect(boxRatio, mediaRatio)` with **no ResizeObserver**. 221 Decision 9 allows the measured dimensions for internal placement [VERIFIED: 221-AUDIT Decisions 9]. Before the metadata arrives, use the full box.
- **`fitted` mode** (`object-cover`): the picture covers the box, so the caption area is the box.
- **Bottom placement:** the cue block sits at the bottom of the picture rectangle, lifted above the controls row and slider while the controls are shown. Use one CSS custom property for the lift, about `4.5rem` with the slider. **Top placement:** the cue block sits at the top, below the spinner and error zone (`top-[3.1rem]`).
- The overlay is `pointer-events: none`, so the tap zones keep working. It is `aria-hidden="true"`, carries `lang={captions.lang}`, has `max-width: 90%` of the picture rectangle, and centres its text.
- Size is in `em`. Recommended steps: `1em`, `1.25em`, `1.5em`, `2em` (default `1em`). The top step doubles the base, matching 1.4.4's 200%. The em resolves against the player root's font size, which follows the user's text size and zoom.

### Pattern 4: Native track from a VTT blob, and the fullscreen handover (D-07, D-10)

```ts
// after parse:
const url = URL.createObjectURL(new Blob([serializeVtt(cues)], { type: 'text/vtt' }));
// markup: {#key url}<track kind="captions" src={url} srclang={captions.lang} label={…} bind:this={trackEl} />{/key}
// on mount of the track element: trackEl.track.mode = 'hidden'   // loads the cues; NO `default` attribute
// on content change / onDestroy: URL.revokeObjectURL(previousUrl)
$effect(() => {
  const v = video; if (!v) return;
  const begin = () => { fullscreenNative = true; if (trackEl) trackEl.track.mode = captionsOn ? 'showing' : 'hidden'; };
  const end = () => { fullscreenNative = false; if (trackEl) trackEl.track.mode = 'hidden'; };
  v.addEventListener('webkitbeginfullscreen', begin); v.addEventListener('webkitendfullscreen', end);
  return () => { v.removeEventListener('webkitbeginfullscreen', begin); v.removeEventListener('webkitendfullscreen', end); };
});
```

- **The serializer:**
  - writes `WEBVTT\n\n`, then one block per cue: `hh:mm:ss.mmm --> hh:mm:ss.mmm`, plus ` line:0` for a top cue;
  - writes the payload with `&`, `<` and `>` escaped and `<i>`, `<b>`, `<u>` re-emitted from the tree;
  - collapses blank lines inside a payload;
  - replaces any `-->` in the payload;
  - emits no cue ids.
- **Why `addEventListener` rather than an `onwebkitbeginfullscreen` attribute:** the event is not in `svelte/elements`' `HTMLVideoAttributes`, so the attribute would fail `svelte-check` [ASSUMED: type surface not inspected line by line].
- **A track element loads cues only when its mode is not `disabled`.** A non-`default` track starts `disabled`, so setting `hidden` after mount is what loads it [ASSUMED: HTML track loading rules].
- **Remove `default={…}` and the `track.mode = 'showing'` writes in `load()`** (`Video.svelte:566-567, 609`). With the native track never `showing` inline, Chrome's duplicate-render workaround can go.
- **Delete the three `::cue` / `::-webkit-media-text-track-*` rules** (`Video.svelte` styles; A20).

### Pattern 5: Preferences store (D-06)

```ts
// component-stores.svelte.ts
export type VideoViewerPreferences = {
  captionSize: 's' | 'm' | 'l' | 'xl';
  captionColour: 'white' | 'yellow' | 'black';
  captionBackground: 'solid' | 'translucent' | 'none';
  playbackRate: 0.25 | 0.5 | 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2;
};
export const videoViewerPreferences = localStorageState<VideoViewerPreferences>('video-viewerPreferences', DEFAULTS);
```

- **Sanitise on read.** A stored value is untrusted, so map every member through an allowlist and fall back to the default per member. Never let a stored string reach a class or style. Use lookup tables only, as `OBJECT_POSITION` does (`videoSizing.ts:16`; threat T-221-04).
- **`localStorageState` writes its default at construction**, and the module loads on every page because Layout mounts the player. The key must therefore go into `ALLOWED_DEVICE_STATE.localStorage.exact` (`tests/tests/utils/privacyAllowlists.ts:50`) in the same change, with the unit row red first. The targeted runs must include **`voter-prefs-tracking`**. This is the exact defect that turned `221-full` red (221-15-SUMMARY § Diagnosis) [VERIFIED: codebase].
- **Caption on/off** stays in the in-memory `videoPreferences.textTracksHidden`, as today. D-06 covers style and speed only.
- **Speed:** `video.load()` resets `playbackRate` to `defaultPlaybackRate`, per the HTML media load algorithm [ASSUMED]. Set both `defaultPlaybackRate` and `playbackRate` on the main element after every `load()` and on `loadedmetadata`. Do not apply the speed to the waiting loop.
- **`prefers-contrast: more`:** force the `solid` background whatever the stored choice. Read it in `captionStyle(prefs, prefersMoreContrast)` from `matchMedia('(prefers-contrast: more)')`, or with a CSS `@media (prefers-contrast: more)` override on the overlay class. Playwright 1.63 `page.emulateMedia({ contrast: 'more' })` exists for the E2E [VERIFIED: node_modules/playwright-core/types/types.d.ts:2794].

**Contrast of the presets.** These ratios were computed here with the WCAG relative-luminance formula, against the worst-case video pixel under a translucent background [VERIFIED: computed in-session]:

| Text / background | alpha 1 (solid) | 0.85 | 0.75 | 0.6 | 0.5 |
|---|---|---|---|---|---|
| white `#fff` on black | 21.00 | 15.13 | 10.37 | 5.74 | 3.95 (fails) |
| yellow `#ff0` on black | 19.56 | 14.09 | 9.66 | 5.35 | 3.68 (fails) |
| black `#000` on white | 21.00 | 14.88 | 11.42 | 7.37 | 5.32 |

**Recommendation:** "semi-transparent" is alpha **0.75**: at least 9.66:1 in the worst case, AAA-safe. Anything below 0.6 fails 4.5:1 for light text. "None" draws an outline in the background colour (black for white and yellow text, white for black text) with multi-direction `text-shadow`, for example eight 1px offsets plus a 2px blur. `text-shadow` works everywhere, whereas `paint-order` on HTML text is uneven [ASSUMED]. Under `forced-colors`, leave `forced-color-adjust: auto`.

### Pattern 6: The settings panel: `Modal` with four `RadioGroup`s (D-05)

- **Trigger:** an icon `Button` (`icon="settings"`, text `components.video.settings`) in `VideoControls`, after the caption button. Add a `VideoControl` value `'settings'` so `hideControls` can hide it.
- **Panel:** `Modal` titled "Video settings". It is in the top layer, so it escapes the player's and the Layout's `overflow-hidden`. It handles Escape through `openDialogs` (`modal/openDialogs.ts`), takes focus on open and returns it to the trigger. The `dialog[open]` VT strip already covers it.
- **Inside:**
  - four `RadioGroup` fieldsets: Caption size, Caption colour, Caption background, Playback speed;
  - a **live sample** caption rendered with the same overlay classes (`aria-hidden`, sample text from the catalogue);
  - the caption groups are hidden or disabled for a `noSpeech` video, which keeps only the speed group.
- **Speed labels:** `Intl.NumberFormat(locale, { maximumFractionDigits: 2 })` + `×` for the numbers ("0,25×" in fi), and a catalogue key for "Normal". The numbers stay out of the catalogue, so they do not trip the same-as-base check.
- **The video keeps playing** while the dialog is open; nothing pauses it.
- **Choices apply at once**, with no Save button. Each `onchoose` writes the store.
- **Six round icon buttons in one row at 320 px:** check 1.4.10 at 320 CSS px. The existing row has `justify-between`.

### Pattern 7: Seekable slider (D-13, A14)

```svelte
<input type="range" min="0" max={hasDuration ? duration : 0} step="1" value={progressNow}
  aria-label={t('components.video.progressLabel')}
  aria-valuetext={t('components.video.progressValue', { current: fmt(currentTime), total: fmt(duration) })}
  disabled={!hasDuration}
  oninput={(e) => onSeek(Number(e.currentTarget.value))}
  onkeydown={seekKeys} />
```

- **Keys:** ArrowLeft/ArrowRight ±5 s, PageUp/PageDown ±10 % of the duration, Home to 0, End to the end. `preventDefault` takes over from the browser's step behaviour, whose PageUp/PageDown and `step` handling differ between browsers [ASSUMED]. The arrow step and the jump amounts are the planner's to fix.
- **`onSeek`** goes through the existing `gotoAndPlay` clamping (`END_EPS`), or a new `seek(t)` that keeps the paused state.
- **Touch target:** a hit area of at least 24 px in height, with a thin visible track and the `primary` colour fill. Restyle with `appearance: none`, plus `::-webkit-slider-thumb` and `::-moz-range-thumb`. These pseudo-elements are scoped to the input, so they are not the A20 caption hack.
- **iOS VoiceOver** adjusts a native range by swiping up and down, macOS VoiceOver with VO-Shift-Down then the arrows [ASSUMED]. The walk verifies both.

### Anti-Patterns to Avoid

- **`{@html}` on cue text, or on a transcript built from cues:** the whole point of D-09.
- **`aria-live` on the caption overlay:** D-08. The overlay is `aria-hidden`.
- **Reading `video.textTracks[0].cues` for `jump`, the transcript or captions:** switch everything to the parsed `Cue[]`. jsdom has no `TextTrack`, which is why the tests had to stub it (`Video.svelte.test.ts:121-125`).
- **`addTextTrack()` in the app-wide player:** tracks cannot be removed and would accumulate.
- **A stored preference value interpolated into a class or style:** use lookup tables.
- **Putting caption style or speed into analytics:** an accessibility preference can hint at a disability. Leave `events.schema.ts`'s strict `video` vocabulary as it is, and only make `startWithCaptions`/`endWithCaptions` read the app layer's real state.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Settings dialog focus, Escape and stacking | A custom popup | `Modal` / `ModalContainer` + `openDialogs` | Escape ordering, the backdrop and the platform-close handling are already solved and tested |
| Option groups | Custom toggles | `RadioGroup` | fieldset/legend semantics and arrow-key behaviour, already axe-gated |
| Seek control | An ARIA slider div | `<input type="range">` | Keyboard, touch and both VoiceOvers natively |
| Persisted preferences | Raw `localStorage` calls | `localStorageState` | Versioned envelope, SSR gate, cross-tab follow |
| HTML sanitising of cue text | A sanitiser on cues | No HTML: the node tree and text interpolation | Nothing to sanitise when nothing is parsed as HTML |
| Locale fallback | Ad-hoc `obj[locale] ?? obj.en` | `translateObject` rules / `getDefaultLocale()` | The project default locale comes from the database (`setDefaultLocale`) |

**Key insight:** the parser is the one piece the phase genuinely builds (locked by D-10). Everything around it, including the dialog, the radios, the persistence, the slider and the locale fallback, already exists in the tree.

## Common Pitfalls

### Pitfall 1: The new localStorage key turns `voter-prefs-tracking` red
**What goes wrong:** the privacy journeys fail with "the device holds state outside the allowlist: localStorage: video-…".
**Why it happens:** `localStorageState` persists its default at construction, and the player module loads on every page.
**How to avoid:**
- Add the key to `ALLOWED_DEVICE_STATE` with a red unit row first.
- Include `voter-prefs-tracking` in the plan's targeted runs.
**Warning signs:** a plan whose targeted set is only `perm-question-video`, as 221-12's was.

### Pitfall 2: `playbackRate` silently resets
**What goes wrong:** the viewer picks 1.5×, the next question plays at 1×.
**Why it happens:** `HTMLMediaElement.load()` resets `playbackRate` to `defaultPlaybackRate` [ASSUMED], and `Video.load()` calls `video.load()` (`Video.svelte:605`).
**How to avoid:** set `defaultPlaybackRate` as well, and re-apply the rate after every load and on `loadedmetadata`.
**Warning signs:** an E2E that checks the speed only on the first video.

### Pitfall 3: Fullscreen `showing` set too late on iOS
**What goes wrong:** captions are missing in iPhone native fullscreen even though the code sets `mode = 'showing'` on `webkitbeginfullscreen`.
**Why it happens:** WebKit bug 258116 (iOS 16) reports that setting `textTracks[0].mode = 'showing'` while in native fullscreen does not update the subtitles menu. Bugs 212102, 287027 and 287867 report fullscreen caption disappearance and illegibility [CITED: bugs.webkit.org 258116, 212102, 287027, 287867 via search results; LOW-MEDIUM].
**How to avoid:**
- Make it a named item on the real-iPhone checklist.
- Prepare a fallback: when fullscreen is entered through an app button (Open Question 1), set `showing` **before** calling `webkitEnterFullscreen()`.
**Warning signs:** only Chromium event-dispatch tests exist for D-07.

### Pitfall 4: Caption files on another host, and encodings
**What goes wrong:** the caption fetch fails, or the text comes out as mojibake (`Ã¤`).
**Why it happens:**
- `fetch()` needs CORS, as `<track crossorigin="anonymous">` did already, so the requirement is unchanged.
- Legacy Finnish and Swedish SRT files are often windows-1252.
**How to avoid:**
- Decode with `TextDecoder('utf-8', { fatal: true })` and fall back to `windows-1252`.
- Report a fetch failure through `reportClientError` and keep the video playing without captions.
- The repo has no CSP `connect-src` (grep of `kit.config.js` and `hooks.server.ts` found none) [VERIFIED: codebase], so no CSP change is needed.

### Pitfall 5: A stale caption fetch lands on the next video
**What goes wrong:** question 2's captions render on question 3.
**Why it happens:** the overlapping `load()` race that A26 closed for playback; caption fetching would reopen it.
**How to avoid:**
- Tie each fetch to `playback.loadToken` and an `AbortController`.
- Ignore any result whose token is stale.
- Revoke the previous blob URL.

### Pitfall 6: A heuristic eats a real caption line
**What goes wrong:** a VTT cue whose last text line is "42" loses it.
**Why it happens:** the "number before a timing line is a cue id" heuristic.
**How to avoid:** drop the number only when no blank line precedes the timing line *and* the number is the cue's last payload line. Pin it with a test.

### Pitfall 7: The panel is clipped or unreachable on a phone
**What goes wrong:** an in-player panel is cut off by the player's `overflow-hidden`, by Layout's `max-h-dvh overflow-hidden`, or by a 200 px-tall 16:9 box.
**How to avoid:** use `Modal` (top layer).

### Pitfall 8: The contrast claim fails at low alpha
See the table: a translucent background below alpha 0.6 fails 4.5:1. Pin the chosen alpha with a unit test that computes the ratio.

### Pitfall 9: `hasContent` gates the whole player on captions
**What goes wrong:** a `noSpeech` video never shows.
**Why it happens:** `hasContent` requires `captions` (`Video.svelte:125`).
**How to avoid:** `hasContent = !!title && !!sources?.length && (!!captions || noSpeech === true)`.
**Also:** the caption button (and the caption groups in settings) hides for `noSpeech`. The watchdog and tracking read `hasContent`, so test them.

### Pitfall 10: The ported VoiceOver project drags in the perm chain
**What goes wrong:** the voiceover video spec depends on `data-setup-perm-question-video`, which sits deep in `PERM_CHAIN`, so a Mac run pulls the whole serial chain (full-suite time).
**How to avoid:** give the opt-in voiceover project its own video data setup. It seeds the `perm-question-video` template outside the chain, after `data-setup-base`. That is safe only because the project is env-gated, Mac-only and run alone, so state the gate and keep it out of every default run. Or accept the long run. Planner's call (Open Question 2).

### Pitfall 11: The settings button and new labels break translations
- Every new key goes into all 7 catalogues.
- "Normal" is the same word in some locales, so it needs the same-as-base allowlist (`translations.test.ts:151`).
- Regenerate `translationKey.ts`.

## Code Examples

### Active cues at a time (rate-independent)
```ts
// Cues sorted by start; returns all cues with start <= t < end (overlaps allowed)
export function activeCues(cues: ReadonlyArray<Cue>, t: number): Array<Cue> {
  const out: Array<Cue> = [];
  for (const cue of cues) {
    if (cue.start > t) break;
    if (t < cue.end) out.push(cue);
  }
  return out;
}
```

### Picture rectangle for contained video
```ts
export function pictureRect(boxRatio: number, mediaRatio: number): { left: number; top: number; width: number; height: number } {
  if (!(boxRatio > 0) || !(mediaRatio > 0)) return { left: 0, top: 0, width: 100, height: 100 };
  if (mediaRatio > boxRatio) { const h = (boxRatio / mediaRatio) * 100; return { left: 0, top: (100 - h) / 2, width: 100, height: h }; }
  const w = (mediaRatio / boxRatio) * 100; return { left: (100 - w) / 2, top: 0, width: w, height: 100 };
}
```

### Decoding caption bytes
```ts
export function decodeCaptionBytes(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Browser-rendered `<track default>` styled by `::cue` / `-webkit-media-text-track-*` | App overlay from parsed cues; native track kept `hidden` for iOS fullscreen | this phase | A20, A22 and A29 close; EN 301 549 7.1.4 makes the app own caption styling once it renders captions (PITFALLS 6) |
| `buildTranscript(TextTrack)` producing HTML for `sanitizeHtml` | Transcript from `Cue[]` as element nodes | this phase | A28 closes |
| `srclang={locale}` (UI locale) | `srclang`/`lang` from the caption file's locale key | this phase | A21 closes |
| `translateVideoContent` (dead) | `resolveVideoContent` in app-shared, called by `VideoController.load` | this phase | A23 closes |

**Deprecated/outdated:** `translateVideoContent.ts` (delete); the `progessbar`/`role="progressbar"` div (replaced by the range input); the `textTracks` stub in `Video.svelte.test.ts` (rewrite against parsed cues).

## The walk: VoiceOver harness status (D-12)

- **Not on this branch.** The `voiceover` project lives on `origin/feat/voiceover-tests`, 9 voiceover commits on top of `feat/preference-order-question`. PR #946 is closed and unmerged (draft, base `feat/preference-order-question`). The ranking feature reached this branch through the `ship/preference-order-*` restack; the voiceover layer did not [VERIFIED: gh api, git].
- **What to port** (voiceover files only; not the ranking specs, which may lean on fixture changes that branch carries):
  - `tests/tests/utils/voiceOver.ts`: `voiceOverLoggedTest`, `expectSpoken`, `expectSpokenAfter`, `tabTo`, `findUntil`, and the spoken-log attachment;
  - `tests/tests/setup/voiceover/voiceover-warmup.setup.ts`;
  - `tests/scripts/voiceover-setup.mjs`;
  - the `PLAYWRIGHT_VOICEOVER` conditional projects (`voiceover-warmup`, then `voiceover`: Desktop Safari, headed, 1 worker, 5 min timeout) in `tests/playwright.config.ts`;
  - the root `package.json` scripts `test:e2e:voiceover` and `test:e2e:voiceover:setup`, and the 3 devDependencies;
  - the `tests/README.md` project-table rows;
  - `yarn.lock`.
- **Optional:** a wiring guard like `assert-video-webkit-wiring.mjs`, so a local run never declares the project.
- **The video VoiceOver spec should assert:**
  - every control is spoken with its name and role (the settings button; the slider with its value text);
  - the dialog name and each radio group legend;
  - VoiceOver does **not** speak cue text while captions play (`aria-hidden` overlay);
  - the transcript region is announced and readable;
  - the `noSpeech` description is spoken as the video's description;
  - focus returns to the settings button on close.
- **Mac media:** WebKit on macOS should play the H.264 twins that `serveVideoMedia` already serves [ASSUMED].
- **The real-iPhone checklist:** write it as `222-DEVICE-WALK.md`, modelled on `.planning/milestones/v2.19-phases/216-…/216-VOICEOVER-WALK.md` (seeded instance steps, then a table of #, Where, Do, Expected). Items:
  - iOS VoiceOver over the controls, slider and settings;
  - the captions overlay not being read;
  - Low Power Mode on, then the play button path (A2, A34);
  - native fullscreen captions (A29, D-07), which depends on Open Question 1;
  - `prefers-contrast` (Increase Contrast);
  - text size at 200 %;
  - the touch tap zones.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `HTMLMediaElement.load()` resets `playbackRate` to `defaultPlaybackRate` | Pattern 5, Pitfall 2 | The speed may already persist, so the extra code would be harmless |
| A2 | A non-`default` `<track>` loads its cues only after its mode leaves `disabled`; a blob `src` works in Safari, iOS included | Pattern 4 | The native track would be empty in iOS fullscreen. The device walk catches it; fallback: a `data:` URL |
| A3 | There is no API to remove a track added with `addTextTrack()` | Alternatives | None for the recommendation, which uses `<track>` either way |
| A4 | D-09's "voice tags shown as plain text" means: drop the `<v>` tag and keep its text, not showing the speaker name | Pattern 2 | If Kalle wants "Name: text", it is a small change in `cueText.ts`. Confirm with him |
| A5 | iPhone Safari with `playsinline` and no `controls` offers no user path into native fullscreen | Summary, Open Question 1 | If pinch-to-fullscreen works, D-07 is reachable without a button |
| A6 | Native range-input key steps differ between browsers, hence the custom keydown | Pattern 7 | None; the custom handler is deterministic |
| A7 | VoiceOver adjusts a native range by swipe up/down on iOS, and VO-Shift-Down plus arrows on macOS | Pattern 7 | The walk finds it either way |
| A8 | `text-shadow` is the most portable outline; `paint-order` on HTML text is uneven | Contrast | Cosmetic only |
| A9 | The `@guidepup/*` versions from PR #946 still work with Playwright 1.63 | Walk | The Mac walk would fail to start; `@guidepup/playwright` declares the peer `>=1.62.1`, which 1.63 satisfies [VERIFIED: npm view] |
| A10 | macOS WebKit decodes the H.264 MP4 fixture twins | Walk | The video VoiceOver spec would stall; regenerate the media |
| A11 | Decoding a fraction such as `,5` as 0.5 s rather than 5 ms | Pattern 1 | A file written with unpadded milliseconds would shift by up to 0.9 s. Document the choice; it is a D-11 leniency judgement |

## Open Questions (RESOLVED)

1. **How does an iPhone user enter native fullscreen at all?** **RESOLVED (D-15):** a fullscreen button is added; on iPhone it sets the native track to `showing` before `webkitEnterFullscreen()`, elsewhere it uses the Fullscreen API on the player box (plan 11).
   - What we know: the player sets `playsinline`, has no `controls`, disables picture-in-picture, and has no fullscreen button. WebKit's iOS policy says `playsinline` videos do not enter fullscreen on play [CITED: webkit.org/blog/6784].
   - What's unclear: whether any gesture enters native fullscreen without native controls (A5).
   - Recommendation: ask Kalle before planning the walk.
     - (a) Add a fullscreen button: `requestFullscreen()` on the player box where supported, which keeps the app captions and settings, and `video.webkitEnterFullscreen()` on iPhone, with the native track set to `showing` *before* the call. That is a small addition inside VIDEO-07's "in iOS native fullscreen…".
     - (b) Keep D-07 defensive only, and mark the device item "not reachable".
     - (a) is recommended: otherwise the success criterion "in iOS native fullscreen the native caption track shows" cannot be demonstrated.
2. **The voiceover project's data dependency.** Should it get its own video setup outside the perm chain (fast, env-gated) or depend on the chain (slow)? Recommendation: its own setup (Pitfall 10). **RESOLVED (D-19):** the ported harness gets its own env-gated video data setup outside the perm chain (plan 13).
3. **What does the transcript toggle show for a `noSpeech` video?** D-03 says "no caption-derived transcript". Recommendation: show the author `transcript` if there is one, else the `description`, so sighted users who prefer text also get the text alternative. The description is also wired with `aria-describedby` on `<video>`. Confirm with Kalle. **RESOLVED (D-18):** the transcript toggle shows the author transcript when given, else the description (plan 07).
4. **Legacy `captions: string` rows in deployed databases.** The recommendation is to accept them, with language = the project default locale. Confirm that no deployment relies on another reading. **RESOLVED (D-17):** a legacy `captions: string` is accepted and read as the project default locale's file (plans 01, 06).
5. **Seek step sizes and default caption size.** These are the planner's call. Suggested: ±5 s arrows, ±10 % page keys; default size `1em`. **RESOLVED (planner):** arrows ±5 s, PageUp/PageDown ±10 % of the duration, Home/End; default caption size 1em (plans 03 and 12).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, tests | ✓ | v24.21.0 | — |
| Docker + `openvaa-stack-up` | E2E runs | ✓ | Docker 29.9.3; `/usr/local/bin/openvaa-stack-up` | — |
| Playwright Chromium | E2E | ✓ | `/opt/pw-browsers/chromium-1243` | — |
| Playwright WebKit | WebKit evidence | ✗ (proxy blocks the download, as in 221) | — | CI `webkit-video` job (`PLAYWRIGHT_WEBKIT=1`) |
| ffmpeg (libvpx-vp9, libx264, libopus) | generating a longer captioned clip for the speed/slider tests | ✓ | 6.1.1 | — |
| macOS + VoiceOver + Guidepup | D-12 automated walk | ✗ here | — | Run on Kalle's Mac only (`yarn test:e2e:voiceover`) |
| Real iPhone | D-12 device pass | ✗ here | — | Kalle, from `222-DEVICE-WALK.md` |

**Missing dependencies with no fallback:** none block the code plans. The Mac and iPhone walks are human-run by design (D-12).
**Missing dependencies with fallback:** WebKit goes through the CI `webkit-video` job. The perm-question-video spec additions also run there, so keep the new tests WebKit-safe. Event dispatch for `webkitbeginfullscreen` works in both browsers.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (frontend: `apps/frontend/vitest.config.ts`, jsdom; app-shared and dev-seed: node) + Playwright 1.63 |
| Config file | `apps/frontend/vitest.config.ts`, `packages/app-shared` and `packages/dev-seed` vitest defaults, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run src/lib/components/video` (and `yarn workspace @openvaa/app-shared vitest run src/data`) |
| Full suite command | `yarn test:unit`; E2E per project: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project perm-question-video` (and `--project voter-prefs-tracking`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| VIDEO-06 | Lenient parse of the malformed corpus; broken cues skipped; sorted | unit | `yarn workspace @openvaa/frontend vitest run src/lib/components/video/captions/parseCaptions.test.ts` | ❌ Wave 0 |
| VIDEO-06 | Cue text → nodes: i/b/u elements, voice/c/lang unwrapped, literal `<`, entities, `<script>`/`<img onerror>` as text | unit | `… vitest run src/lib/components/video/captions/cueText.test.ts` | ❌ Wave 0 |
| VIDEO-06 | VTT serializer round-trips through the parser; escapes; `line:0` for top | unit | `… vitest run src/lib/components/video/captions/serializeVtt.test.ts` | ❌ Wave 0 |
| VIDEO-06 | Encoding: UTF-8, BOM, windows-1252 fallback | unit | `… vitest run src/lib/components/video/captions/decodeCaptionBytes.test.ts` | ❌ Wave 0 |
| VIDEO-06 | Stored schema: D-03 rules, strict at every level | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedVideo.schema.test.ts` | ❌ Wave 0 |
| VIDEO-06 | Resolver: locale map, default-locale fallback, `lang` from the file key, whole video per locale, legacy string, invalid → undefined | unit | `yarn workspace @openvaa/app-shared vitest run src/data/resolveVideoContent.test.ts` | ❌ Wave 0 |
| VIDEO-06 | dev-seed refuses an invalid video before any write | unit | `yarn workspace @openvaa/dev-seed vitest run tests/writerVideo.test.ts` | ❌ Wave 0 |
| VIDEO-06 | Overlay mount: `aria-hidden`, `lang`, no live region, renders the active cue at t, no `{@html}` injection; transcript from cues | mount (jsdom) | `… vitest run src/lib/components/video/VideoCaptions.svelte.test.ts` and `Video.svelte.test.ts` | ❌ / ✅ (rewrite the textTracks stub) |
| VIDEO-06 | E2E: `/fi/` shows the fi SRT cue with `lang="fi"`; `/sv/` falls back to the en file with `lang="en"`; track `srclang` matches; markup elements built; no injected element | e2e | `tests/scripts/e2e-run.sh … --project perm-question-video` | ❌ (extend the spec, template and `serveVideoMedia` with `.srt`) |
| VIDEO-07 | Preferences sanitised on read; style lookup; `prefers-contrast` forces solid; contrast ratios of the presets ≥ 4.5 | unit | `… vitest run src/lib/components/video/captionStyle.test.ts` | ❌ Wave 0 |
| VIDEO-07 | Settings modal: opens from the button, four radio groups, applies at once, returns focus, axe-clean | mount (jsdom) | `… vitest run src/lib/components/video/VideoSettings.svelte.test.ts` | ❌ Wave 0 |
| VIDEO-07 | E2E: choose size, colour, background and speed by keyboard; reload; still applied; next question keeps the speed; the localStorage key is present and allowlisted | e2e | `--project perm-question-video`; `--project voter-prefs-tracking` | ❌ / ✅ (allowlist unit row + journeys) |
| VIDEO-07 | Sync at speed: at 2×, the rendered cue equals `activeCues(cues, video.currentTime)` sampled in one `evaluate` | e2e + unit | `--project perm-question-video`; `activeCues.test.ts` | ❌ (needs a longer multi-cue clip) |
| VIDEO-07 | Fullscreen handover: dispatching `webkitbeginfullscreen` sets track mode `showing` and hides the overlay; `webkitendfullscreen` restores | mount + e2e | `Video.svelte.test.ts` (stub track) + `--project perm-question-video` | ❌ |
| VIDEO-07 | `prefers-contrast: more` → solid background | e2e | `--project perm-question-video` with `page.emulateMedia({ contrast: 'more' })` | ❌ |
| VIDEO-08 | Seek slider: arrows, page keys, Home, End move `currentTime`; `aria-valuetext`; disabled without a duration | mount + e2e | `VideoControls` mount test + `--project perm-question-video` | ❌ |
| VIDEO-08 | Keyboard walk: Tab order through every control incl. settings and slider; Escape closes settings; focus returns | e2e | `--project perm-question-video` | ❌ |
| VIDEO-08 | Touch: phone viewport with `hasTouch` taps settings, an option and the tap zones; overlay does not block the taps | e2e | `--project perm-question-video` (phone describe) | ❌ |
| VIDEO-08 | axe with captions showing and with the settings dialog open | e2e | `--project perm-question-video` (`assertAxeScan`) | ❌ |
| VIDEO-08 | `noSpeech` video: no caption button, no caption fetch, description reachable | mount + e2e | `Video.svelte.test.ts`; e2e via a template carrier | ❌ |
| VIDEO-08 | macOS VoiceOver walk | e2e (Mac only, operator) | `yarn test:e2e:voiceover` (after the port) | ❌ (port from PR #946) |
| VIDEO-08 | iOS VoiceOver, fullscreen captions, Low Power Mode | manual-only (real device) | `222-DEVICE-WALK.md`, walked by Kalle | ❌ |

### Sampling Rate
- **Per task commit:** the quick vitest commands above for the touched modules.
- **Per plan:** red-then-green one-project runs for each new or rewritten E2E test, plus one targeted green run per affected project after the last code commit:
  - `perm-question-video` for any player, spec, template or fixture change;
  - `voter-prefs-tracking` for the new storage key and for any change to the player module that every page loads.

  Record the deltas against `220-full-3`.
- **Phase gate:** one full run, green, judged against `220-full-3` (1085 tests, 147 projects) plus the summed deltas. Then the CI evidence run, which includes `webkit-video`.

### Wave 0 Gaps
- [ ] `captions/*.test.ts` corpus fixtures (malformed VTT and SRT, a windows-1252 SRT)
- [ ] `packages/app-shared/src/data/schemas/storedVideo.schema.test.ts`, `resolveVideoContent.test.ts`
- [ ] `packages/dev-seed/tests/writerVideo.test.ts`
- [ ] `VideoCaptions.svelte.test.ts`, `VideoSettings.svelte.test.ts`, `captionStyle.test.ts`; rewrite of `Video.svelte.test.ts`'s `stubTextTrack` usage
- [ ] `tests/tests/fixtures/media/`: an `.srt` (fi, with i/b/u, a windows-1252 variant optional), a multi-cue VTT, and a longer clip (for example 8 s, still under 60 KB) for the speed and slider tests; README rows; `serveVideoMedia` gains `.srt` → `application/x-subrip` and the new labels
- [ ] `perm-question-video` template: q1 `captions: { en: …vtt, fi: …srt }`; a `noSpeech` carrier that does not disturb the visibility matrix (the matrix allows video only on q1, q3 and q5, so convert one of them deliberately, or re-seed in a serial describe as the click-mode tests do)
- [ ] `privacyAllowlists.test.ts` row for the new key
- [ ] Voiceover harness port (if Open Question 2 is settled): files listed in § The walk

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | Video content is public published content |
| V5 Input Validation | yes | zod `StoredVideoContentSchema` (strict at every level) on seed and on read; the caption parser treats file text as data; stored preferences sanitised through allowlists |
| V6 Cryptography | no | — |
| V12 Files / Resources | yes | Caption fetch size cap and cue cap; blob URLs revoked; fetch aborted on reload |
| V14 Configuration | partial | No CSP today (checked); nothing to change |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS through cue markup (`<img onerror>`, `<script>` in a VTT or SRT) | Tampering / Elevation | Node tree plus Svelte text interpolation only; no `{@html}` on the cue path; a unit test and an E2E test with a hostile cue |
| CSS or class injection via stored preferences or a stored `alignment` | Tampering | Allowlist lookups (`OBJECT_POSITION`-style); a stored value never reaches a style |
| DoS by a huge or pathological caption file | Denial of service | Byte and cue caps; a linear parser with no catastrophic-backtracking regex (anchor the timing regex, avoid nested quantifiers) |
| Stale-load race showing the wrong captions | Tampering (integrity) | The load token and an `AbortController` |
| Disability-revealing analytics | Information disclosure | No caption style or speed fields in the `video` event |
| VTT injection into the native track via `-->` or blank lines in the payload | Tampering | The serializer escapes and collapses them; round-trip test |

## Bundle weight

Measure the question route the way 221's spike did (`221-SPIKE-NOTES.md` § Weight):

1. `yarn workspace @openvaa/frontend build`.
2. Sum the gzip of every client JS and CSS file that route `/(voters)/(located)/questions/[questionId]` loads (its nodes plus `entry/start`, `entry/app` and their static imports, from `.vite/manifest.json`).
3. Compare before and after.

Baseline at 221: 560.7 KB gzip. Ceiling for added code: 50 KB. The expected addition is small (parser, serializer, two components; `Modal` and `RadioGroup` are likely already in the layout graph) [ASSUMED: not measured]. Record the figure in the closing plan.

## Docs to update

- **New publishers-guide content** for video authors, either a page or a section under `publishers-guide/preparing/the-statements-or-questions-posed` or `publishers-guide/data-collection/additional-data-for-the-voter`. It covers:
  - the stored `custom_data.video` fields;
  - captions per locale (VTT or SRT), the default-locale fallback and its language;
  - `noSpeech` with a localized `description` (WCAG 1.2.1);
  - the transcript;
  - **the WCAG 1.2.5 audio-description duty (D-14):** a video with visual-only information needs a described version; a transcript satisfies only 1.2.3 (A), not 1.2.5 (AA) (PITFALLS 6).

  A new page needs the docs navigation entry; `generate:docs` validates the links.
- **`developers-guide/backend/data-import-and-deletion`** if it lists `custom_data` shapes. It currently does not mention video [VERIFIED: grep].
- **Component docs:** update the `@component` docstrings of `Video`, `VideoControls` and the new components, then run `yarn workspace @openvaa/docs generate:docs` (221-14 recorded that `generate:component-docs` alone writes only to a gitignored temp dir) [VERIFIED: 221-14-SUMMARY].
- **The analytics page** (`developers-guide/configuration/analytics` line 61) stays unchanged if no event fields are added.

## Sources

### Primary (HIGH confidence)
- Codebase:
  - `apps/frontend/src/lib/components/video/*` (Video.svelte 853 lines, VideoControls, videoCues, component-stores, videoSizing, useVideoTracking, Video.svelte.test.ts);
  - `packages/app-shared/src/data/{customData.type,localized.type,isLocalized}.ts`, `schemas/storedImage.schema.ts`;
  - `apps/frontend/src/lib/api/utils/translateVideoContent.ts`, `contexts/layout/VideoController.svelte.ts`, `layouts/main/Layout.svelte`;
  - the three `video.load` routes;
  - `supabaseDataProvider.ts:700-770`, `i18n/init.ts`, `persistedState.svelte.ts`, `modal/*`, `input/RadioGroup.type.ts`, `analytics/events.schema.ts:93-124`;
  - `packages/dev-seed/src/writer.ts`, `templates/e2e/perm/perm-question-video.ts`;
  - `tests/tests/fixtures/shared/video.fixture.ts`, `tests/tests/fixtures/media/README.md`, `tests/tests/utils/privacyAllowlists.ts`, `tests/playwright.config.ts`;
  - `tests/e2e-runs/220-full-3/results.json`.
- Svelte 5.57.1 source: `bindings/media.js` (`bind_current_time` requestAnimationFrame loop).
- Planning: 221-AUDIT (carried rows, Decisions, Library decision), 221-SPIKE-NOTES § Weight, 221-14 and 221-15 SUMMARY, PITFALLS Pitfall 6, ARCHITECTURE § Video, FEATURES D7, `216-VOICEOVER-WALK.md`.
- `origin/feat/voiceover-tests` (git show of `voiceOver.ts`, `playwright.config.ts`, `package.json`, `tests/README.md`); `gh api …/pulls/946` (closed, unmerged).
- npm registry: `npm view @guidepup/{guidepup,playwright,setup}` (versions, repos, peer deps, no postinstall).

### Secondary (MEDIUM confidence)
- [webkit.org: New video Policies for iOS](https://webkit.org/blog/6784/): `playsinline` keeps playback inline and no fullscreen on play.
- Playwright 1.63 type surface: `emulateMedia({ contrast })`.

### Tertiary (LOW confidence, flagged)
- WebKit bugs from search results: [258116](https://onbugs.webkit.org/show_bug.cgi?id=258116) (mode change not reflected in fullscreen), [212102](https://auto-bugs.webkit.org/show_bug.cgi?id=212102), [287027](https://bugs.webkit.org/show_bug.cgi?id=287027), [287867](https://bugs.webkit.org/show_bug.cgi?id=287867).
- WebVTT grammar from search snippets ([MDN WebVTT format](https://developer.mozilla.org/en-US/docs/Web/API/WebVTT_API/Web_Video_Text_Tracks_Format), [W3C draft](https://lists.w3.org/Archives/Public/public-texttracks/2011Nov/att-0017/webvtt.html)): optional hours, three-digit milliseconds with `.`, cue settings after the end time, `line` as a number or percentage with negative numbers from the bottom. Direct fetches of w3.org and developer.mozilla.org were blocked by this session's network allowlist, so the parser corpus, not the spec text, is the authority for this phase's leniency.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. No new app packages; every reused piece was read.
- Architecture (data seam, resolver, overlay, track, store, modal, slider): HIGH for the codebase fit; MEDIUM for platform details tagged `[ASSUMED]`.
- Pitfalls: HIGH for the codebase-derived ones (1, 5, 7, 9, 10, 11), MEDIUM for 2, 4 and 6, LOW-MEDIUM for 3 (iOS fullscreen).

**Research date:** 2026-12-16
**Valid until:** 2027-01-15 (stable codebase facts); recheck the iOS fullscreen behaviour at the device walk.
