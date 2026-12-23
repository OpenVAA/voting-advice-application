# Requirements: v2.20 Voter App — Readiness for Production Release

**Workstream:** `voter-production` · **Branch:** `feat/voter-production-readiness` · **Defined:** 2026-12-12 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** any OpenVAA deployment can brand itself per project and ship a production-quality Voter App. That includes the field-proven voter features of the Luxembourg and DUF deployments, reimplemented on the current stack.

**Settled inputs:**
- Research: `research/SUMMARY.md` (with `STACK.md`, `FEATURES.md`, `ARCHITECTURE.md`, `PITFALLS.md`). The Luxembourg/DUF inventory IDs (L*, D*, F*) are those of `FEATURES.md`'s table.
- Operator scoping (2026-12-12):
  - **Branding:** all four branding items are in, including the Admin branding editor and branded account mail.
  - **Front pages and top bar:** the header/banner, front pages of all three apps, content pages, and share/Open Graph are in.
  - **Video:** all four items are in.
  - **Matching:** weights (including category scores), live results and the Euclidean setting are in.
  - **Small ports:** D9, D10, D11, F4, and L23 (only with weights on) are in.
  - **Analytics:** L3, L4 and L5 are in.
  - **Out:** L7a.
- Operator design decisions (2026-12-12):
  - **Weights:** presets 0.5 / 1 / 2 only. Auto-advance is its own setting.
  - **Live results:** ranks plus percentages. A chip opens the entity. Off by default.
  - **Fonts:** uploads only, never font URLs.
  - **Content pages:** a spike compares (a) translation overrides plus typed blocks with (b) a structured block model, before either is built.
- **Base:** the v2.19 review stack (`ship/preference-order-8-planning`, `46183e4b2`) is still being worked on. Expect rebases with `--onto`, and record base tips in STATE.md.

## v1 Requirements

### Theme foundation (THEME)

- [x] **THEME-01**: A deployment gives brand colours as inputs. One pure function in `@openvaa/app-shared` derives the full light and dark palette from them: base shades and each `*-content` colour. The build-time theme and the runtime theme both use it.
- [x] **THEME-02**: Every derived palette meets WCAG 2.1 AA in both colour schemes: 4.5:1 for text pairs and 3:1 for non-text pairs. Any input the function cannot fix is rejected with a message naming the colour pair. Unit tests prove both outcomes over a table of pairs.
- [x] **THEME-03**: The font-weight scale is one deliberate set. No `font-*` class in `apps/frontend/src` emits nothing (todo 146).
- [x] **THEME-04**: One shared map from brand keys to CSS variables replaces the per-site mappings. No daisyUI variable is left unset or set twice by accident.

### Per-project branding (BRAND)

- [x] **BRAND-01**: An administrator's per-project colours appear on the first server-rendered paint in both colour schemes. Header colours and the `theme-color` meta follow them. An E2E with JavaScript disabled proves there is no flash of the default theme.
- [x] **BRAND-02**: A project can upload woff2 font files. The app serves them with `@font-face`, a preload and a size-matched fallback, and makes no request to a third-party font host. Alternatively a project may opt in to an https font stylesheet URL (amended 2026-12-12).
- [x] **BRAND-03**: A project can set its logo (light and dark), favicon and poster images. The light/dark choice is made in CSS or `<picture>`, never from JavaScript dark-mode state.
- [x] **BRAND-04**: Invalid or missing branding is refused on write and ignored on read. The app then falls back to the static theme and never renders broken or unstyled.
- [x] **BRAND-05**: An administrator edits the project's branding in the Admin App: colours with a live contrast check in both schemes, fonts, logos, favicon and images. Only a user with the project's admin grant can save.
- [x] **BRAND-06**: Account-access mails carry the project's logo and brand colours, in every supported locale.
- [x] **BRAND-07**: A branded E2E dataset exercises a non-default brand. axe finds no violation on its voter pages in light or dark scheme, and the default-brand screenshots do not change because of it.

### Top bar (BAR)

- [x] **BAR-01**: The banner is a static component. Each app (Voter, Contestant, Admin) supplies its own top-bar actions through the layout (todo `banner-static-component-arbitrary-header-content`, #765).
- [x] **BAR-02**: Header style settings come from one derivation, rendered on the server through CSS variables with no flash in dark mode (todo `header-style-settings-refactor`).
- [x] **BAR-05**: A voter can share the app from the top bar, using the Web Share API with a copy-link fallback. Shared links show a per-project Open Graph title, description and image.

### Front pages (FRONT)

- [x] **FRONT-01**: The Voter App front page is rebuilt on the branding store: hero, poster pair, title and intro text per project. It keeps the existing `data-testid` contract.
- [x] **FRONT-02**: The front page can show a list of steps, and Start can skip `/intro` by setting (L10).
- [x] **FRONT-03**: A project can show a strip of partner logos on the front page, per locale, with alt texts (F9).
- [x] **FRONT-04**: The Contestant App and Admin App front and login pages use the same branding: logo, poster pair and an admin poster of the Admin App's own.

### Content pages (PAGES)

- [x] **PAGES-01**: A spike compares two content-page models, (a) translation overrides plus typed blocks and (b) a structured block model, and records the chosen one before any content-page code.
- [x] **PAGES-02**: A project sets the text and hero image of the About, Info and Privacy pages in every locale, through the chosen model. No arbitrary HTML reaches the page unsanitised.
- [x] **PAGES-03**: A project can trim the About page and hide the election date on the Info page by setting (L11, F8).
- [x] **PAGES-04**: A project can set a hero image and intro text for the results page (D8).
- [x] **PAGES-05**: A content or intro page can carry a per-locale video block with its captions and transcript (D7).

### Video (VIDEO)

- [x] **VIDEO-01**: An audit of `Video.svelte` is recorded. It covers accessibility, mobile and iOS behaviour, autoplay policy, performance, and the library-versus-native decision. Every finding is fixed or dispositioned.
- [x] **VIDEO-02**: The player is split into smaller components with unit tests. Its public API is kept, or its consumers are migrated in the same phase.
- [x] **VIDEO-03**: The player sizes itself in one of two modes, and in neither does the page shift on load. With a configured aspect ratio, the box keeps that ratio before and after load, and the video is drawn inside it (object-fit contain, letterboxed when its own ratio differs); its measured ratio never resizes the box. Without a configured ratio, the box fills its container and the video covers it (object-fit cover) at the configured nine-point alignment, so the box never depends on the video.
- [x] **VIDEO-04**: Before the voter presses play, a muted, looping, inline "waiting" video can play. Under reduced motion, data saving or a blocked autoplay it shows the poster instead, and the voter can always pause it (WCAG 2.2.2).
- [x] **VIDEO-05**: When `play()` is rejected, the voter sees a usable play control. The error is never swallowed.
- [x] **VIDEO-06**: Captions are drawn by the app from VTT or SRT files, per locale. They use the file's own language and never inject cue HTML.
- [x] **VIDEO-07**: A viewer can set caption size, colour and background, and the choice is remembered. In iOS native fullscreen, the native caption track is shown instead.
- [x] **VIDEO-08**: The video and caption behaviour is walked by keyboard, with VoiceOver on iOS and macOS, and on touch. Every finding is fixed.

### Question weights (WEIGHT)

- [x] **WEIGHT-01**: When a project enables weights, a voter can set each opinion question's weight to one of the options the project configures (preset 0.5, 1 or 2; labels default to the localised `{w}×`, with a tooltip naming the weight) and change it later.
- [x] **WEIGHT-02**: Weights are stored apart from answers. Answers saved before this release still load unchanged.
- [x] **WEIGHT-03**: The voter's weights change their match scores. A golden test proves that all-default weights give exactly the unweighted result.
- [x] **WEIGHT-04**: Weights also apply to category submatches, so category scores agree with the overall score (#827). Unit tests cover the change in `@openvaa/matching`.
- [x] **WEIGHT-05**: Auto-advance after answering is its own setting. Its default is off when weights are on.
- [x] **WEIGHT-06**: The entity page shows the weight the voter gave each question.
- [x] **WEIGHT-07**: With weights on, arrow keys move between answer choices without submitting, and the choices have radiogroup semantics, proven by an E2E (L23).

### Live results (LIVE)

- [x] **LIVE-01**: When a project enables it, the question flow shows the voter's top N matches with ranks and percentages. It appears once the voter meets the minimum number of answers, and is off by default.
- [x] **LIVE-02**: The live results reflect each new answer and weight change, without delaying the move to the next question. A measurement on the largest E2E dataset shows this.
- [x] **LIVE-03**: Each chip has an accessible name and opens the entity drawer. Re-ranking is not announced on every answer, and it does not animate under reduced motion.
- [x] **LIVE-04**: The live results do not break the results-navigation invariants. The `(located)` load is not rerun, and no named view transition runs with a modal open.

### Small ports and settings (PORT)

- [x] **PORT-01**: A project can choose the Euclidean distance metric instead of Manhattan by setting (L12).
- [x] **PORT-02**: The voter sees a warning when the chosen election has fewer candidates than a set threshold (D9).
- [x] **PORT-03**: When only one election has nominations, it is selected automatically (D10).
- [x] **PORT-04**: A project can always show the overall question number n/N by setting (D11).
- [x] **PORT-05**: A project can show the pros and cons in the basic question info as well, by setting (F4).
- [x] **PORT-06**: A preference-order (ranking) question can carry optional, translatable range labels, shown at the top and bottom of the ranked list in the small-label text style when present (user request, 2026-12-14).

### Analytics and research (ANLT)

- [x] **ANLT-01**: Weight changes and live-results views and opens are analytics events. They are in `events.schema.ts` and the relay allowlist, carry no entity names or ids (the entity-open event carries the match score, as `results_ranked_entity` does), and pass a privacy review (L5).
- [x] **ANLT-02**: A research deployment can define test conditions that a `?testCondition=` parameter selects as setting variants. The condition is recorded in analytics (L3).
- [x] **ANLT-03**: A `trackingId` URL parameter is kept for the session. `{sessionId}` and `{trackingId}` placeholders are filled in the survey link (L4).

### Milestone close (CLOSE)

- [x] **CLOSE-01**: One full E2E run is green and judged against the last full run with the summed per-phase deltas. Screenshot baselines are regenerated only in the visual container.
- [x] **CLOSE-02**: The Voter App's changed flows pass an accessibility sign-off in both colour schemes and at 320 px: front page, top bar, content pages, video, weights and live results.
- [x] **CLOSE-03**: The docs site and the project skills describe branding, the video player, weights, live results and the new settings.

## Future Requirements

- Kisam's RTL support and Arabic/Somali locales (`deploy-kisam-vaa-2026`).
- Inventory of the other `deploy-*` branches (jyy, vyy, tampere-nuva, nuortenvaalikone and others).
- D12: a Contestant App note when the questions' election changes. Routed to the `contestant-production` workstream.
- F7: Admin App candidate tools of the DUF kind. Admin App backlog.
- BAR-03 / L8: hide navigation-menu items and front-page links by setting. Deferred at the Phase 218 discussion (2026-12-12).
- BAR-04 / L9: hide the results text search by setting. Deferred at the Phase 218 discussion (2026-12-12).

## Out of Scope

| Item | Reason |
|---|---|
| L7a feedback as a modal | Not selected by the operator for v2.20 |
| L7b non-dismissible feedback | Fails WCAG 2.1.2 |
| L6 post-results research questionnaire with lottery | Deployment-specific |
| Font loading by URL | Sends visitor IPs to a third party (VGATE-05) |
| A weight of 0 | Operator decision: presets 0.5/1/2 only |
| Cherry-picking deploy-branch commits | v0.1 base (Strapi, Svelte 4); features are reimplemented |
| D5, D6, D13, F6, F10, L12b, L25, L26 | Deployment-specific, superseded or forbidden by invariants (FEATURES.md) |

## Traceability

| Requirement | Phase | Status |
|---|---|---|
| THEME-01 | Phase 217 | Complete |
| THEME-02 | Phase 217 | Complete |
| THEME-03 | Phase 217 | Complete |
| THEME-04 | Phase 217 | Complete |
| BRAND-01 | Phase 219 | Complete |
| BRAND-02 | Phase 219 | Complete |
| BRAND-03 | Phase 219 | Complete |
| BRAND-04 | Phase 219 | Complete |
| BRAND-05 | Phase 220 | Complete |
| BRAND-06 | Phase 220 | Complete |
| BRAND-07 | Phase 219 | Complete |
| BAR-01 | Phase 218 | Complete |
| BAR-02 | Phase 218 | Complete |
| BAR-05 | Phase 223 | Complete |
| FRONT-01 | Phase 223 | Complete |
| FRONT-02 | Phase 223 | Complete |
| FRONT-03 | Phase 223 | Complete |
| FRONT-04 | Phase 223 | Complete |
| PAGES-01 | Phase 224 | Complete |
| PAGES-02 | Phase 224 | Complete |
| PAGES-03 | Phase 224 | Complete |
| PAGES-04 | Phase 224 | Complete |
| PAGES-05 | Phase 224 | Complete |
| VIDEO-01 | Phase 221 | Complete |
| VIDEO-02 | Phase 221 | Complete |
| VIDEO-03 | Phase 221 | Complete |
| VIDEO-04 | Phase 221 | Complete |
| VIDEO-05 | Phase 221 | Complete |
| VIDEO-06 | Phase 222 | Complete |
| VIDEO-07 | Phase 222 | Complete |
| VIDEO-08 | Phase 222 | Complete |
| WEIGHT-01 | Phase 225 | Complete |
| WEIGHT-02 | Phase 225 | Complete |
| WEIGHT-03 | Phase 225 | Complete |
| WEIGHT-04 | Phase 225 | Complete |
| WEIGHT-05 | Phase 225 | Complete |
| WEIGHT-06 | Phase 225 | Complete |
| WEIGHT-07 | Phase 225 | Complete |
| LIVE-01 | Phase 226 | Complete |
| LIVE-02 | Phase 226 | Complete |
| LIVE-03 | Phase 226 | Complete |
| LIVE-04 | Phase 226 | Complete |
| PORT-01 | Phase 227 | Complete |
| PORT-02 | Phase 227 | Complete |
| PORT-03 | Phase 227 | Complete |
| PORT-04 | Phase 227 | Complete |
| PORT-05 | Phase 227 | Complete |
| PORT-06 | Phase 227 | Complete |
| ANLT-01 | Phase 228 | Complete |
| ANLT-02 | Phase 228 | Complete |
| ANLT-03 | Phase 228 | Complete |
| CLOSE-01 | Phase 229 | Complete |
| CLOSE-02 | Phase 229 | Complete |
| CLOSE-03 | Phase 229 | Complete |

**Coverage:** 54 v1 requirements, 54 mapped to a phase, 0 unmapped.
