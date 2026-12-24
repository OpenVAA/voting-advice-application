# Roadmap: OpenVAA

This file is the roadmap of the `voter-production` workstream (branch `feat/voter-production-readiness`). Phase numbers are shared across the workstreams; the highest phase before this milestone was 216 (`preference-order`), so this workstream starts at 217. The next milestone in any workstream continues from the highest phase number in any workstream.

**Base:** cut from the v2.19 review stack's tip (`ship/preference-order-8-planning`, `46183e4b2`), which is still in review. Expect rebases with `--onto`; every restack is recorded in STATE.md with the old and new base tips, and each restack invalidates the comparison with the last full E2E run until a new one is made.

## Milestones

- 🚧 **v2.20 Voter App — Readiness for Production Release** — Phases 217-229 (in progress)

## Phases

### 🚧 v2.20 Voter App — Readiness for Production Release (In Progress)

**Milestone Goal:** Any OpenVAA deployment can brand itself per project and ship a production-quality Voter App, including the field-proven voter features of the Luxembourg and DUF deployments, reimplemented on the current stack.

- [x] **Phase 217: Theme Derivation Foundation** - One pure `deriveTheme` in app-shared turns brand colours into an AA-safe light and dark palette for build and runtime (completed 2026-12-12)
- [x] **Phase 218: Static Banner and Settings-Driven Top Bar** - A static banner with per-app top-bar actions and a static header in one chosen base colour, with no header image
- [x] **Phase 219: Runtime Per-Project Branding** - A project's colours, uploaded fonts, logos, favicon and posters reach the first server-rendered paint, with safe fallback and a branded E2E dataset
- [x] **Phase 220: Admin Branding Editor and Branded Account Mail** - An administrator edits the project's branding in the Admin App, and account-access mails carry it
- [x] **Phase 221: Video Audit and Player Rework** - The player is audited, split, sized from the video or its container, and can show a waiting loop with a usable play control
- [x] **Phase 222: App-Rendered Captions** - Captions from VTT or SRT per locale, drawn by the app with a remembered user style, walked with keyboard, VoiceOver and touch
- [x] **Phase 223: Front Pages and Sharing** - The Voter, Contestant and Admin front pages are rebuilt on the branding store, and a voter can share the app with per-project Open Graph
- [x] **Phase 224: Content Pages** - After a model spike, a project sets the About, Info, Privacy and results-page content per locale, including video blocks
- [x] **Phase 225: Question Weights** - Voters weight opinion questions 0.5/1/2, and the weights move overall and category match scores
- [x] **Phase 226: Live Top Results** - The question flow can show the voter's live top matches, without breaking the results-navigation invariants
- [x] **Phase 227: Small Ports and Settings** - Euclidean metric, few-candidates warning, single-election auto-select, n/N question number, pros/cons in basic info, and range labels on ranking questions
- [x] **Phase 228: Analytics and Research Hooks** - Privacy-reviewed weight and live-results events, test conditions, and tracking-id survey placeholders
- [x] **Phase 229: Milestone Close** - One full green E2E run, the accessibility sign-off of the changed voter flows, and docs and skills

## Phase Details

### Phase 217: Theme Derivation Foundation
**Goal**: The theme every deployment sees is derived, from brand colour inputs, by one pure function that guarantees WCAG 2.1 AA contrast in both colour schemes, and the build-time theme already uses it
**Depends on**: Nothing (first phase)
**Requirements**: THEME-01, THEME-02, THEME-03, THEME-04
**Success Criteria** (what must be TRUE):
  1. A deployment changes only the brand colour inputs in `staticSettings`, and the built app shows a complete light and dark palette (base shades and every `*-content` colour) derived from them by `deriveTheme` in `@openvaa/app-shared`; any change to the default deployment's look is recorded in a reviewed before/after palette table, and the screenshot baselines are regenerated in the visual container within the phase (amended at discuss, D-01/D-02)
  2. A unit-test table of colour pairs proves every derived palette meets 4.5:1 for text pairs and 3:1 for non-text pairs in both schemes, and that an unfixable input is rejected with a message naming the failing pair
  3. Every daisyUI colour variable is set exactly once, from one shared brand-key-to-variable map used by both the Vite plugin and the runtime path; no site keeps its own mapping
  4. The font-weight scale is one deliberate set, and no `font-*` class under `apps/frontend/src` emits nothing (todo 146)
**Plans**: 6 plans

Plans:

**Wave 1**
- [x] 217-01-PLAN.md — WCAG contrast maths moved into app-shared and an OKLCH module with a gamut clamp (no served change)
- [x] 217-02-PLAN.md — Font weights collapsed to 400/700, dead `font-mono` removed, source guard; `--project admin-access`

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 217-03-PLAN.md — `deriveTheme`, the contrast pair table and `checkThemeContrast`, the one variable map, the input schema (no served change)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 217-04-PLAN.md — `staticSettings.colors` as brand inputs; Vite plugin on `deriveTheme` through the map; derived `app.css` literals and the dark custom-variable block; theme-color and `ensureColors` on the derived theme; four colour-measuring targeted runs

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 217-05-PLAN.md — Frontend and E2E helpers switched to app-shared's contrast maths, frontend copies deleted; two targeted runs

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 217-06-PLAN.md — Before/after palette table, docs, container re-baseline, the phase's full E2E run

**UI hint**: yes

### Phase 218: Static Banner and Settings-Driven Top Bar
**Goal**: The top bar is one static banner whose actions each app supplies through its layout, in a static header whose background is one named base colour of the theme, with no header image
**Depends on**: Phase 217. Starts only once the v2.19 review base (`ship/preference-order-8-planning`) is stable enough: the header and banner files are the ones a restack is most likely to conflict on, so the base tip at the phase's start is recorded in STATE.md
**Requirements**: BAR-01, BAR-02 (BAR-03 and BAR-04 deferred at discuss, 2026-12-12)
**Success Criteria** (what must be TRUE):
  1. The Voter, Contestant and Admin Apps each show their own top-bar actions through their layout, on one static `Banner` component, and the existing header `data-testid` contract still holds in the E2E suite (todo `banner-static-component-arbitrary-header-content`, #765)
  2. The header background is one base shade of the theme (base-100, base-200 or base-300, default base-300) chosen by setting, the same in both colour schemes through the theme's CSS variables, so it renders correctly on the first server-rendered paint with no dark-mode flash; the over-image colour setting and the `darkMode` branch are gone (todo `header-style-settings-refactor`)
  3. The header never carries an image: the pages that set one (the voter front page and the Admin App login) show their image in their own content, and the header-image settings are removed
**Plans**: 3 plans
- [x] 218-01-PLAN.md — `header.background` replaces `headerStyle`; static header with no image; posters moved into the three pages; targeted runs
- [x] 218-02-PLAN.md — Static `Banner` rendering each app's actions snippet; shared action components; targeted runs
- [x] 218-03-PLAN.md — Generated docs, visual check, folded todos, the phase's full E2E run
**UI hint**: yes

### Phase 219: Runtime Per-Project Branding
**Goal**: Each project's own colours, fonts, logos, favicon and poster images, stored in its customization, reach the voter on the first server-rendered paint, and invalid branding never breaks the app
**Depends on**: Phase 217, Phase 218. Opens with a spike that settles the SSR stylesheet layering (unlayered `:root` versus `:root:root`), CSS order in Vite dev and production, Supabase CORS for fonts, and the `culori` fallback decision
**Requirements**: BRAND-01, BRAND-02, BRAND-03, BRAND-04, BRAND-07
**Success Criteria** (what must be TRUE):
  1. With JavaScript disabled, a project's colours appear on the first paint in both colour schemes, the header and the `theme-color` meta follow them, and an E2E proves the default theme never flashes
  2. A project's uploaded woff2 fonts are served with `@font-face`, a preload and a size-matched fallback, and with uploaded fonts the browser makes no request to any third-party font host; a project may instead give an https stylesheet URL, an explicit opt-in documented as loading from that host (amended at discuss, 2026-12-12)
  3. A project's light and dark logos, favicon and poster images appear in the matching colour scheme, chosen in CSS or `<picture>` rather than from JavaScript dark-mode state
  4. Branding that is invalid or missing is refused on write and ignored on read, and the app then renders in the static theme, never broken or unstyled
  5. On a branded E2E dataset with a non-default brand, axe finds no violation on the voter pages in light or dark scheme, and the default-brand screenshot baselines are unchanged
**Plans**: 10 plans

Plans:

**Wave 1**
- [x] 219-01-PLAN.md — Spike: SSR layering and CSS order (dev/prod, JS off/on), Storage CORS for fonts, `culori` decision, woff2 metrics and fallback constants; verdicts in 219-SPIKE.md

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 219-02-PLAN.md — app-shared: `theme`/`font`/`favicon` members, `StoredFontSchema`, `validateStoredCustomization`, fallback-font maths (no served change)
- [x] 219-03-PLAN.md — Migration 00027: `get_public_app_settings` returns the branding subset for pre-launch entry screens; pgTAP 38 pinned [db]

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 219-04-PLAN.md — Provider: derive theme, resolve font and favicon, drop-and-log, closed-project branding ladder; `perm-closed-project` targeted run
- [x] 219-05-PLAN.md — dev-seed: woff2 metrics reader, branding assets (Inter bytes under a brand name), admin-client storage methods (no served change)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 219-06-PLAN.md — SSR emission: `projectThemeCss`, `ProjectTheme`, root head (theme-color from `header.background`, favicon, font links); targeted runs
- [x] 219-07-PLAN.md — `AppLogo` on `<picture>`, `ensureColors` against the project's base-300; targeted runs
- [x] 219-08-PLAN.md — dev-seed writer customization passes, `perm-branding` template, `e2e/base` empty customization; targeted runs

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 219-09-PLAN.md — `perm-branding` triad (JS-off first paint, font network, assets, axe light/dark) and branded closed-project entry screens; red then green

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 219-10-PLAN.md — Docs, todo #844, visual check (no baseline change), the phase's full E2E run
**UI hint**: yes

### Phase 220: Admin Branding Editor and Branded Account Mail
**Goal**: An administrator can brand their project without bulk import or a developer, and the project's account-access mail looks like the project
**Depends on**: Phase 219. The branded mail touches the `account-access` Edge Function and may need a migration (`account_access_mail_settings`); the `contestant-production` workstream's instance-branded account mails cover adjacent ground, so the phase checks that workstream's state first and builds on, rather than beside, whatever it has landed
**Requirements**: BRAND-05, BRAND-06
**Success Criteria** (what must be TRUE):
  1. An administrator edits the project's colours in the Admin App and sees a live contrast check in both schemes before saving; a palette that fails is not saved
  2. The same editor uploads and replaces fonts, light and dark logos, favicon and images, and the Voter App shows the change on its next load
  3. A user without the project's admin grant cannot save branding, through the editor or by calling the write path directly
  4. Sign-in and recovery mails sent by `account-access` carry the project's logo and brand colours in every supported locale, as the local Mailpit inbox shows
**Plans**: 13 plans (executed strictly one at a time on one stack; each wave waits on the previous)

**Wave 1**
- [x] 220-01-PLAN.md — app-shared: `measureThemeContrast`/`evaluateTheme` (deriveTheme built on it); woff2 reader moved to `@openvaa/app-shared/fonts`; `perm-closed-project` (whole-suite) run

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 220-02-PLAN.md — Migration 00028: `account_access_mail_settings` returns the mail branding subset (theme, logo); pgTAP 78 holder/non-holder save refusals, pgTAP 63 key set [db]

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 220-03-PLAN.md — Localized poster alt text (D-12), schema and read side: `StoredPosterSchema`, `TemplatePosterRef`, `parseStoredPoster`, `PosterImage` alt (E2E in 220-04)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 220-04-PLAN.md — Poster alt seeded in `perm-branding`, `expectPoster` alt, docs; red then `perm-closed-project` run for 03 and 04

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 220-05-PLAN.md — `_shared/mailBranding.ts` (+ `_shared/escapeHtml.ts`) and the `render()` hook for sign-in and recovery; `PUBLIC_ASSETS_URL` in env example, E2E wrapper and Terraform; `candidate-mail` red/green, then `perm-closed-project`

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 220-06-PLAN.md — Form parsing, SVG sanitiser, upload limits, `BODY_SIZE_LIMIT` in the Dockerfile (no served change)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 220-07-PLAN.md — Admin writer: `getBranding`, conditional `saveBranding`, branding storage upload/remove (no served change)

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 220-08-PLAN.md — `/admin/branding` server: `requireBrandingEditor`, load and the five actions

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 220-09-PLAN.md — `adminApp.branding` catalogues in 7 locales, `ContrastCheck`, `ColourForm`

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 220-10-PLAN.md — `FontForm`, `ImageSlot`, the page, Admin navigation entry; `perm-closed-project` run

**Wave 11** *(blocked on Wave 10 completion)*
- [x] 220-11-PLAN.md — `perm-branding-editor` triad: editor E2E incl. refused non-holder writes (403); red then green

**Wave 12** *(blocked on Wave 11 completion)*
- [x] 220-12-PLAN.md — `perm-branding-mail` triad: branded sign-in and recovery mail in Mailpit, en/fi/sv; red then green

**Wave 13** *(blocked on Wave 12 completion)*
- [x] 220-13-PLAN.md — Docs, UI and mail human check, the phase's full E2E run
**UI hint**: yes

### Phase 221: Video Audit and Player Rework
**Goal**: The video player is audited and rebuilt as small tested components that size themselves from the video, can play a waiting loop before the voter presses play, and never leave the voter without a working play control
**Depends on**: Phase 218. Can run in parallel with Phases 219 and 220. The audit itself is research (iOS Low Power Mode and fullscreen, SRT handling, captions per locale)
**Requirements**: VIDEO-01, VIDEO-02, VIDEO-03, VIDEO-04, VIDEO-05
**Success Criteria** (what must be TRUE):
  1. An audit of `Video.svelte` is recorded, covering accessibility, mobile and iOS, autoplay policy, performance and the library-versus-native decision, and every finding is fixed or dispositioned
  2. The player is split into smaller components with unit tests, and every existing consumer either keeps the public API or is migrated in this phase
  3. A video with a configured ratio keeps that ratio (the video is letterboxed inside if its own ratio differs), and a video without one fills its container, covered at its alignment; the page does not shift on load in either mode
  4. Before the voter presses play, a muted, looping, inline waiting video can play; under reduced motion, data saving or blocked autoplay the poster shows instead, and the voter can always pause it
  5. When the browser rejects `play()`, the voter sees a usable play control and the error is reported, not swallowed
**Plans**: 15 plans
Plans:

**Wave 1**
- [x] 221-01-PLAN.md — Reword VIDEO-03 / SC 3; write 221-AUDIT.md (findings A1–A35, decisions)
- [x] 221-02-PLAN.md — `VideoContent` waitingSources/alignment/optional aspectRatio; `video.waitingLoop`/`video.startMode` settings, schema, docs
- [x] 221-03-PLAN.md — `reportClientError` + `toReportableMediaError` on the client error relay; shared jsdom media stub

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 221-04-PLAN.md — E2E media fixtures, `serveVideoMedia`, locators/testids, seed carriers (loop, fitted)
- [x] 221-05-PLAN.md — Video.js 10 spike (throwaway worktree, human-verified install), library decision

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 221-06-PLAN.md — TDD: pure playback state machine (`videoPlayback.ts`)
- [x] 221-07-PLAN.md — Pure sizing (`videoSizing.ts`) and cue (`videoCues.ts`) helpers

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 221-08-PLAN.md — Split: tracking and error-watchdog classes; shell delegates

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 221-09-PLAN.md — Split: `VideoControls`, a11y fixes, the player mount test

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 221-10-PLAN.md — Play button, filtered rejection reporting, `startMode` prop, waiting loop element, mute rules, load token

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 221-11-PLAN.md — Settings from Layout (`startMode`, `waitingLoop`) with click-mode E2E; error panel a11y (A10, A18)

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 221-12-PLAN.md — Loop pause toggle with session persistence; loop gate E2E (reduced motion, saveData, kill switch, phone)

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 221-13-PLAN.md — Container-query sizing: configured ratio kept and letterboxed, fitted cover with alignment, no-shift E2E

**Wave 10** *(blocked on Wave 9 completion)*
- [x] 221-14-PLAN.md — CI-only WebKit video project + wiring guard; component docs; UI review checkpoint

**Wave 11** *(blocked on Wave 10 completion)*
- [x] 221-15-PLAN.md — Audit closure, visual baselines, phase full-suite run, CI WebKit result
**UI hint**: yes

### Phase 222: App-Rendered Captions
**Goal**: Voters read captions the app draws itself, in their locale and their chosen style, and the whole video experience works by keyboard, screen reader and touch
**Depends on**: Phase 221
**Requirements**: VIDEO-06, VIDEO-07, VIDEO-08
**Success Criteria** (what must be TRUE):
  1. A video with VTT or SRT caption files per locale shows the app-drawn captions of the current locale, in the file's own language, and cue HTML is never injected into the page
  2. A viewer sets caption size, colour and background, and the choice is still applied after a reload; in iOS native fullscreen the native caption track shows instead
  3. A recorded walk of the video and captions by keyboard, with VoiceOver on iOS and macOS, and on touch lists its findings, and every finding is fixed
**Plans**: 16 plans

Plans:

**Wave 1**
- [x] 222-01-PLAN.md — app-shared `StoredVideoContentSchema` (D-03 `noSpeech` rule, strict, safe URLs) and `resolveVideoContent` (locale map, default-locale fallback, file language)
- [x] 222-02-PLAN.md — lenient VTT/SRT parser, HTML-free cue-text tokenizer, byte decoder, malformed-file corpus
- [x] 222-03-PLAN.md — viewer preference model with sanitiser and the contrast-pinned caption style lookup

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 222-04-PLAN.md — VTT serializer, active cues, transcript blocks, guarded caption fetch, picture rectangle

**Wave 3**
- [x] 222-05-PLAN.md — `CueText` and the `aria-hidden` `VideoCaptions` overlay (no served change)

**Wave 4**
- [x] 222-06-PLAN.md — data seam: stored type on `custom_data`, resolution in `VideoController.load`, `translateVideoContent` deleted, `srclang` from the file; `--project perm-question-video`

**Wave 5**
- [x] 222-07-PLAN.md — dev-seed Pass 0d refusal and `noSpeech` playback (description, D-18 transcript); q5 carrier; +2 E2E

**Wave 6**
- [x] 222-08-PLAN.md — app-rendered captions in the player (fetch, overlay, blob track, cue transcript and jump); fi SRT / sv fallback / hostile cue; +4 E2E

**Wave 7**
- [x] 222-09-PLAN.md — persisted `video-viewerPreferences` with its privacy allowlist entry, `VideoSettings` dialog, 7 catalogues; `voter-prefs-tracking` + `perm-question-video`

**Wave 8**
- [x] 222-10-PLAN.md — settings button, stored style and speed in the player, `prefers-contrast`, sync at 2×; +5 E2E

**Wave 9**
- [x] 222-11-PLAN.md — fullscreen button and the iOS native fullscreen track handover; +2 E2E; early CI `webkit-video` evidence (`ci-evidence/222-webkit-video-early`)

**Wave 10**
- [x] 222-12-PLAN.md — seekable slider, keyboard/touch/320 px walk specs, `222-WALK.md`; +4 E2E

**Wave 11**
- [x] 222-13-PLAN.md — Guidepup VoiceOver harness port (operator-approved installs) and the video VoiceOver spec, opt-in

**Wave 12**
- [x] 222-14-PLAN.md — video content docs (formats, `noSpeech`, WCAG 1.2.5), component docs, iPhone checklist, audit closure, bundle weight

**Wave 13**
- [x] 222-15-PLAN.md — operator's macOS VoiceOver walk and real-iPhone pass; every finding fixed

**Wave 14**
- [x] 222-16-PLAN.md — re-check of fixed device findings, the phase's full E2E run against `220-full-3`, CI `webkit-video` evidence

**UI hint**: yes

### Phase 223: Front Pages and Sharing
**Goal**: The Voter, Contestant and Admin Apps open on front pages built from the project's branding, and a voter can share the app with links that preview as the project
**Depends on**: Phase 219 (and Phase 218 for the top bar the share action lives in)
**Requirements**: FRONT-01, FRONT-02, FRONT-03, FRONT-04, BAR-05
**Success Criteria** (what must be TRUE):
  1. The Voter App front page shows the project's hero, poster pair, title and intro text, and the existing front-page `data-testid` contract still holds
  2. A project can show a list of steps on the front page, and with the skip setting on, Start goes straight past `/intro` (L10)
  3. A project can show a strip of partner logos on the front page, per locale, each with its alt text (F9)
  4. The Contestant App and Admin App front and login pages show the project's logo and poster pair, and the Admin App its own admin poster
  5. A voter shares the app from the top bar through the Web Share API, or copies the link where it is unavailable, and the shared link previews with the project's Open Graph title, description and image
**Plans**: 15 plans

Plans:

**Wave 1**
- [x] 223-01-PLAN.md — app-shared: `partnerLogos` (≤ 12, ids, per-locale replacement, http(s) link), `adminPoster`/`shareImage` poster members, `header.showShare` (on) and `frontPage.showSteps`/`skipIntro` (off)
- [x] 223-02-PLAN.md — [db] migration 00035: `get_public_app_settings` returns the four poster images (D-07), pgTAP, manifest

**Wave 2**
- [x] 223-03-PLAN.md — frontend seam: `AppCustomization` admin poster, share image and parsed partner logos; public keys for closed projects
- [x] 223-04-PLAN.md — dev-seed: new branding assets, posters in `perm-branding`, the `perm-front-page` template
- [x] 223-08-PLAN.md — editor server: admin poster and share image slots (PNG/JPEG 2 MiB), partner-logo actions (save/move/remove), storage cleanup

**Wave 3**
- [x] 223-05-PLAN.md — shared `IntroSteps`, steps on the front page, Start skips `/intro` by setting
- [x] 223-07-PLAN.md — Admin App login uses the admin poster pair; login mount tests

**Wave 4**
- [x] 223-06-PLAN.md — `PartnerLogoStrip` on the front page (locale replacement, alt, safe links)

**Wave 5**
- [x] 223-09-PLAN.md — server-rendered Open Graph and Twitter tags on every voter page; share image fallback chain

**Wave 6**
- [x] 223-10-PLAN.md — top-bar share action (`navigator.share`, copy-link fallback with live status)

**Wave 7**
- [x] 223-11-PLAN.md — editor UI: Partner logos group (list, form, reorder, remove), 7 catalogues
- [x] 223-12-PLAN.md — E2E `perm-front-page` triad (12 tests); +14 E2E

**Wave 8**
- [x] 223-13-PLAN.md — E2E editor (admin poster, share image, partner logos) and closed-project login posters; +2 E2E
- [x] 223-14-PLAN.md — docs: customization members, link previews, settings, component pages

**Wave 9**
- [x] 223-15-PLAN.md — quality passes, local gates, full E2E run against `222-full-6` (expected 1127), CI evidence (operator go-ahead)
**UI hint**: yes

### Phase 224: Content Pages
**Goal**: A project tells its own story on the About, Info, Privacy and results pages in every locale, through a content model chosen by a spike, without arbitrary HTML reaching the page
**Depends on**: Phase 219, Phase 222 (the video block needs the reworked player and captions). Opens with the content-model spike (PAGES-01); no content-page code is written before its decision is recorded
**Requirements**: PAGES-01, PAGES-02, PAGES-03, PAGES-04, PAGES-05
**Success Criteria** (what must be TRUE):
  1. A spike comparing (a) translation overrides plus typed blocks with (b) a structured block model is recorded with its chosen model before any content-page code lands
  2. A project sets the text and hero image of the About, Info and Privacy pages in every locale through the chosen model, and HTML in the content is sanitised before it reaches the page
  3. A project can trim the About page and hide the election date on the Info page by setting (L11, F8)
  4. A project can set a hero image and intro text for the results page (D8)
  5. A content or intro page can carry a per-locale video block with its captions and transcript, played by the reworked player (D7)
**Plans**: 10 plans

Plans:

**Wave 1**
- [x] 224-01-PLAN.md — content-model spike (PAGES-01): measurements, comparison, scratchpad prototype of the safe Markdown path; one operator checkpoint for the model, `marked@18.4.1`, raw-HTML policy, hero storage and intro steps

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 224-02-PLAN.md — app-shared: `StoredLocalizedImageSchema`, `StoredLocalizedPosterSchema`, `pickLocaleImage`, strict `customization.pages` (one hero union for all five pages), `about.*`/`info.*`/`intro.showSteps` settings (no served change)
- [x] 224-03-PLAN.md — `marked` install (exact pin), `renderMarkdown`, `sanitizeContentHtml` on its own DOMPurify instance, `Markdown` component (no served change)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 224-04-PLAN.md — provider resolves `pages` per locale, partner logos on `pickLocaleImage`, `PageHero` and `loadPageHeroVideo`, the layout player kept across in-scope navigations (`retainWithin`)
- [x] 224-07-PLAN.md — editor server: page hero slots, `pages` group, `savePageHero`/`removePageHero`, poster rule, cleanup paths

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 224-05-PLAN.md — About, Info, Privacy on hero + Markdown; About/Info trim settings; About texts as Markdown in 7 catalogues
- [x] 224-06-PLAN.md — intro hero with video, `intro.showSteps` gate and Markdown ingress; results hero (video kept across in-results navigation) and Markdown ingress (no `(located)` load change)
- [x] 224-08-PLAN.md — editor UI: `ImageSlot` for page hero slots, Content pages group, 7 catalogues

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 224-09-PLAN.md — docs: `pages`, per-locale images, Markdown texts, settings; regenerated component pages

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 224-10-PLAN.md — quality passes, local gates, seven targeted existing projects, one parked throwaway spec on `perm-front-page`, push, notice to Kalle (no full suite, no CI evidence)
**UI hint**: yes

### Phase 225: Question Weights
**Goal**: When a project enables weights, a voter can say which questions matter more to them, and their overall and category match scores reflect it, without touching answers saved before
**Depends on**: Phase 218 (for a stable shell). Research flags: what #827 requires, and how weights count toward `minimumAnswers`
**Requirements**: WEIGHT-01, WEIGHT-02, WEIGHT-03, WEIGHT-04, WEIGHT-05, WEIGHT-06, WEIGHT-07
**Success Criteria** (what must be TRUE):
  1. With weights enabled, a voter sets each opinion question's weight to one of the options the project configures (preset 0.5, 1 or 2) with translated labels, changes it later, and sees the weight they gave each question on the entity page
  2. Weights are stored apart from answers, and answers saved before this release load unchanged after an upgrade
  3. Changing a weight changes the voter's match scores and category scores consistently (#827); a golden test proves all-default weights give exactly the unweighted result, and unit tests in `@openvaa/matching` cover the category change
  4. Auto-advance after answering is its own setting, off by default when weights are on
  5. With weights on, arrow keys move between answer choices without submitting them, and the choices are a radiogroup, as an E2E proves (L23)
**Plans**: 10 plans

Plans:

**Wave 1**
- [x] 225-01-PLAN.md — `@openvaa/matching`: category submatches weighted unconditionally (#827), golden all-default test, category tests, README and skill reference (`[package]`)
- [x] 225-02-PLAN.md — app-shared: `matching.questionWeights` (`'none'` / `'half-normal-double'` / `'normal-double'` / custom list), presets, `getQuestionWeightOptions`, `resolveAutoAdvance`, `questions.autoAdvance`, strict stored schema (caught member) with rejection tests (no served change)
- [x] 225-03-PLAN.md — analytics: `answer_setWeight` / `answer_resetWeight` in `events.schema.ts` (the relay's vocabulary), sensitive set, fixtures, tests, docs table rows
- [x] 225-04-PLAN.md — `QuestionChoices` radiogroup and select/confirm split (arrows save, Enter/Space and pointer confirm), `OpinionQuestionInput.onConfirm`, voter layout advances on confirm only (L23)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 225-05-PLAN.md — `questionWeightState` (own localStorage key, validated on read), `matchState` passes weights, voter context `questionWeights` / `autoAdvance`, start over clears weights
- [x] 225-06-PLAN.md — `QuestionWeightInput` (answer radiogroup + display line, label `{w}×` via `Intl.NumberFormat`, tooltip = description), label helpers, all messages in 7 catalogues

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 225-07-PLAN.md — question page: weight control above the input, auto-advance gate, delete clears the weight; weights intro step
- [x] 225-08-PLAN.md — entity page shows the voter's non-default weight

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 225-09-PLAN.md — docs: settings for publishers and developers, feature pages corrected, regenerated component pages

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 225-10-PLAN.md — quality passes, local gates, one parked throwaway spec on `perm-branding` (incl. the L23 keyboard E2E), five targeted existing projects, push (no full suite, no CI evidence)

Cross-cutting constraints:
- No `(located)` load change and no new `view-transition-name`; `voterCtx.questionWeights` / `voterCtx.autoAdvance` never destructured
- Answers' stored shape unchanged; weights in their own store, validated on read
- No migration (settings are JSONB); no new canonical E2E (standing rule 2026-12-18)
**UI hint**: yes

### Phase 226: Live Top Results
**Goal**: When a project enables it, a voter sees their top matches update as they answer and weight questions, without slowing the flow or breaking results navigation
**Depends on**: Phase 225. Research flag: measure matching cost on the largest E2E dataset before designing
**Requirements**: LIVE-01, LIVE-02, LIVE-03, LIVE-04
**Success Criteria** (what must be TRUE):
  1. With the setting on (it is off by default), the question flow shows the voter's top N matches with ranks and percentages once they reach the minimum number of answers
  2. Each new answer and weight change updates the live results without delaying the move to the next question, as a measurement on the largest E2E dataset shows
  3. Each chip has an accessible name and opens the entity drawer; re-ranking is not announced on every answer and does not animate under reduced motion
  4. Using the live results neither reruns the `(located)` load nor runs a named view transition while a modal is open, as the existing invariant guards prove
**Plans**: 8 plans
**UI hint**: yes

Plans:

**Wave 1**
- [x] 226-01-PLAN.md — `questions.resultsPreview` setting: vocabulary, `resolveResultsPreview`, shipped default (off), strict stored member with rejection tests
- [x] 226-02-PLAN.md — `matchState` split into lazy per-cell deriveds with cached imputation (equality, spy and tracking tests); voter context `getMatches`, `getMatchAnswerCount`, keys-only `currentResultsEntityType`
- [x] 226-03-PLAN.md — `openEntityDrawer` options (`testId`, `excludeTabs`); the preview copy in seven catalogues

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 226-04-PLAN.md — voter context `resultsPreview` / `resultsPreviewOpen` (start over clears it); `ResultsPreview` component with mount and axe tests

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 226-05-PLAN.md — the strip in the question layout's `note` snippet, unrouted preview drawer closed in `beforeNavigate`
- [x] 226-06-PLAN.md — publishers' (neutrality note) and developers' docs, feature pages corrected, component pages regenerated, context-reactivity reference

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 226-07-PLAN.md — hygiene, checklist and local gates; the LIVE-02 measurement after the split

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 226-08-PLAN.md — throwaway on `perm-org-matching` (red, green, parked); targeted `voter-results-redraw`, `cold-entry-dataroot`, `a11y-smoke`, `voter-journey-mobile`, `voter-alliance`, `performance`, `voter-nominations`, `analytics-default-standalone`; verification inputs, commit, push

### Phase 227: Small Ports and Settings
**Goal**: The remaining field-proven DUF and Luxembourg behaviours are per-project settings any deployment can turn on
**Depends on**: Phase 217. Independent of the other feature phases and can run in parallel with them
**Requirements**: PORT-01, PORT-02, PORT-03, PORT-04, PORT-05, PORT-06
**Success Criteria** (what must be TRUE):
  1. A project that chooses the Euclidean distance metric by setting gets Euclidean match scores instead of Manhattan (L12)
  2. A voter who picks an election with fewer candidates than the project's threshold sees a warning (D9)
  3. When only one election has nominations, it is selected for the voter automatically (D10)
  4. A project can always show the overall question number n/N, and can show the pros and cons in the basic question info as well (D11, F4)
  5. A preference-order question with range labels shows them, in the voter's locale and the small-label text style, at the top and bottom of the ranked list; a question without them looks as before (PORT-06)
**Plans**: 11 plans
**UI hint**: yes

Plans:

**Wave 1**
- [x] 227-01-PLAN.md — app-shared settings: `matching.distanceMetric`, `elections.fewNominationsWarning` (thresholds per entity type, `showIn`), `questions.showQuestionNumber`, `questions.showArgumentsInBasicInfo`, strict stored members with rejection tests, few-candidates helpers, `customData.rangeLabels` type
- [x] 227-02-PLAN.md — `getNominationCounts` provider read for the pickers (no migration), `localizeRangeLabels`, the eight new strings in seven catalogues

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 227-03-PLAN.md — metric through a derived algorithm getter in `matchState`; voter context `nominationCounts` / `electionsWithNominations`; current-election rule
- [x] 227-04-PLAN.md — "Question n/N" beside the category tag; pros and cons inside the basic question info (voter page)
- [x] 227-05-PLAN.md — range labels on RankingInput/Display/Compare, threaded from the question; `default` seed example
- [x] 227-06-PLAN.md — elections on offer by nominations; picker skipped when one election has nominations; empty elections disabled with a note; election-picker few-candidates note

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 227-07-PLAN.md — constituency-picker few-candidates status region; results tabs without empty elections; results few-candidates warning

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 227-08-PLAN.md — canonical `perm-missing-nominations` rewrite (red against the old picker, then green) and the auto-skip throwaway, parked

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 227-09-PLAN.md — publishers' and developers' settings docs, matching and feature pages, regenerated component pages, skills

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 227-10-PLAN.md — comment hygiene, invariants, review checklist and all local gates

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 227-11-PLAN.md — base-dataset throwaway (red, green, parked); targeted runs of nine projects, including the `perm-contestant-nominations` chain and `analytics-consent-free`, checked against their baselines; verification inputs; push

### Phase 228: Analytics and Research Hooks
**Goal**: Research deployments can measure how voters use weights and live results, run test conditions and link surveys to sessions, with every new event privacy-reviewed
**Depends on**: Phase 225, Phase 226 (the events describe their features). Opens with a privacy review of every new event and parameter
**Requirements**: ANLT-01, ANLT-02, ANLT-03
**Success Criteria** (what must be TRUE):
  1. Weight changes and live-results views and opens are recorded as events listed in `events.schema.ts` and the relay allowlist, carry no entity names or ids (the entity-open event carries the match score, as `results_ranked_entity` does), and a recorded privacy review approves them (L5)
  2. A research deployment defines test conditions, a `?testCondition=` parameter selects one as a settings variant, and the condition is recorded in analytics (L3)
  3. A `trackingId` URL parameter is kept for the session, and the survey link has its `{sessionId}` and `{trackingId}` placeholders filled in (L4)
**Plans**: 13 plans

Plans:

**Wave 1**
- [x] 228-01-PLAN.md — the privacy review Kalle approved inline, written down as `228-PRIVACY-REVIEW.md`; the approved trackingId exception named in the analytics review lens
- [x] 228-03-PLAN.md — app-shared `testConditions` setting: name rule, own-key lookups, strict stored member whose variants the base schema validates

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 228-02-PLAN.md — `resultsPreview_open` / `_close` / `_shown` / `_entity` in the event vocabulary (only `_entity` sensitive), catalogue rows, PostHog read script
- [x] 228-04-PLAN.md — `testCondition` and `trackingId` batch-envelope fields; the relay stamps them on every kept non-pageview event; log and PostHog keys `openvaa.testCondition` / `openvaa.trackingId`
- [x] 228-06-PLAN.md — write-on-demand session storage, the research session, condition-aware settings merge, per-variant notification localisation

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 228-05-PLAN.md — the browser batch builder and tracking service send the research fields under the event send policy, within the byte cap
- [x] 228-08-PLAN.md — `ResultsPreview` sends the four preview events, with page-life latches for `shown` and the auto-open

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 228-07-PLAN.md — the app context applies `?testCondition=` / `?trackingId=` (SSR from the URL, kept for the tab after hydration), feeds tracking and the survey's `{trackingId}`; root layout `afterNavigate`

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 228-09-PLAN.md — privacy page lines for an active test condition and a held trackingId, in seven catalogues

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 228-10-PLAN.md — developers' research-hooks section, `testConditions` and `{trackingId}` in the settings docs, regenerated `ResultsPreview` page, reactivity skill

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 228-11-PLAN.md — comment hygiene, invariants, review checklist, analytics lens and all local gates

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 228-12-PLAN.md — two research-hooks throwaways (gated and consent-free) red, green and parked

**Wave 9** *(blocked on Wave 8 completion)*
- [x] 228-13-PLAN.md — targeted runs of eight projects, including the `perm-show-feedback-survey` chain, at their 227-close baselines; verification inputs; push

### Phase 229: Milestone Close
**Goal**: The milestone is proven green end to end, accessible in the changed voter flows, and documented
**Depends on**: Phases 217-228
**Requirements**: CLOSE-01, CLOSE-02, CLOSE-03
**Success Criteria** (what must be TRUE):
  1. One complete full E2E run is green and judged against the last full run with the summed per-phase deltas, and screenshot baselines are regenerated only in the visual container
  2. The front page, top bar, content pages, video, weights and live results pass an accessibility sign-off in both colour schemes and at 320 px
  3. The docs site and the project skills describe branding, the video player, weights, live results and the new settings
**Plans**: 11 plans

- [x] 229-01: merge the review base, renumber our migrations to 00038-00040
- [x] 229-02: election name and info as text, share event, condition map test
- [x] 229-03: the slow contestant page load (host load, not the app; the waits stay)
- [x] 229-04: adopt the content-page and weight tests
- [x] 229-05: adopt the live-result tests
- [x] 229-06: adopt the small-port and research-hook tests
- [x] 229-07: accessibility tests and fixes, large branding upload
- [x] 229-08: docs, skills, CI limit, early evidence push
- [x] 229-09: device-walk checklist for Kalle
- [x] 229-10: complete gates, visual baselines, projects not run since the merge
- [x] 229-11: final evidence, full run, records
**UI hint**: yes

## Progress

**Execution order:** 217 → 218 → 219 → 220 → 223 → 224 → 225 → 226 → 228 → 229. Phases 221 and 222 run in parallel with 219-220 after 218 and must finish before 224. Phase 227 can run at any point after 217.

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 217. Theme Derivation Foundation | v2.20 | 6/6 | Complete    | 2026-12-12 |
| 218. Static Banner and Settings-Driven Top Bar | v2.20 | 3/3 | Complete | 2026-12-13 |
| 219. Runtime Per-Project Branding | v2.20 | 10/10 | Complete | 2026-12-14 |
| 220. Admin Branding Editor and Branded Account Mail | v2.20 | 13/13 | Complete | 2026-12-16 |
| 221. Video Audit and Player Rework | v2.20 | 15/15 | Complete | 2026-12-14 |
| 222. App-Rendered Captions | v2.20 | 16/16 | Complete | 2026-12-18 |
| 223. Front Pages and Sharing | v2.20 | 15/15 | Complete | 2026-12-18 |
| 224. Content Pages | v2.20 | 10/10 | Complete | 2026-12-19 |
| 225. Question Weights | v2.20 | 10/10 | Complete | 2026-12-20 |
| 226. Live Top Results | v2.20 | 8/8 | Complete | 2026-12-20 |
| 227. Small Ports and Settings | v2.20 | 11/11 | Complete | 2026-12-21 |
| 228. Analytics and Research Hooks | v2.20 | 13/13 | Complete | 2026-12-21 |
| 229. Milestone Close | v2.20 | 11/11 | Complete | 2026-12-23 |
