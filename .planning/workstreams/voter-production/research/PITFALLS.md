# Pitfalls Research

**Domain:** Voter App production readiness for a VAA framework: per-project runtime branding, front page and top bar refactor, video player, live results while answering, voter-set question weights, porting from diverged v0.1 deployment forks
**Milestone:** v2.20 (workstream `voter-production`, phases from 217)
**Researched:** 2026-12-12
**Confidence:** HIGH for codebase-specific pitfalls (each read from the files cited). MEDIUM for browser and media behaviour (WebKit bug threads and vendor forums, consistent with each other). MEDIUM for the EN 301 549 caption clause (the standard's text, but interpretation varies). LOW for claims about how VAA design biases voters: the literature exists, but no study isolates live previews or weighting UX.

Phase names below are topic labels the roadmapper should map onto its numbering:
**P-Inventory** (deploy-branch inventory and classification), **P-Brand** (branding schema and runtime theme), **P-Front** (front pages and top bar), **P-Video** (video audit and player), **P-Live** (live top results), **P-Weights** (question weights), **P-Port** (other ported features), **P-Close** (milestone close: full E2E, a11y sign-off).

---

## Critical Pitfalls

### Pitfall 1: Moving branding from build time to the database without replacing the build-time guarantees

**What goes wrong:**
Today colours and the font reach the page at build time. `apps/frontend/vite.instanceTheme.ts` (`applyThemeToAppCss`) splices `StaticSettings.colors` into both DaisyUI theme blocks of `apps/frontend/src/app.css`. It relies on `StaticSettingsSchema` having validated every colour as six-digit hex, and the build fails on a missing or duplicated declaration. Images and logos come from the `instance/static/` overlay built by `apps/frontend/instanceAssets.js`. Moving these values into a per-project database row at runtime drops every one of those guarantees at once: the validation, the fail-the-build check and the content-hashed static assets. A project admin can then store `#fff` on `#ffff00`, a malformed value, or a CSS payload. Nothing stops it until a voter sees an illegible page.

**Why it happens:**
The new path is written as "read JSON, write CSS variables" and the old path's invariants are implicit. `THEME_DECLARATIONS` maps one key to two DaisyUI variables (`primary` → `--color-primary` and `--color-success`, `warning` → `--color-warning` and `--color-error`). A runtime writer that does not reuse that table drifts from it.

**How to avoid:**
- Make one shared module, in `@openvaa/app-shared`, the single source for the colour-key → CSS-variable map. Both the Vite transform (the fallback and default theme) and the runtime writer consume it. Add a unit test asserting that both emit the same variable set.
- Validate on write, in the database or the RPC that saves branding, and again on read: hex only, with contrast checked (Pitfall 2). Reject the save; never clamp silently.
- Never interpolate a stored string into a `style` attribute or `<style>` block unparsed. `appSettings.headerStyle.{light,dark}.bgColor` already takes a free CSS string (`packages/app-shared/src/settings/dynamicSettings.ts`, read in `apps/frontend/src/lib/layouts/main/Header.svelte`). Branding should accept only typed tokens (hex, or a reference to a theme key) and must not inherit that looseness.
- Keep the static theme as the fallback when the row is missing or invalid, so an empty project renders exactly as today, and the E2E and visual baselines don't move.

**Warning signs:** a second hand-written list of `--color-*` names; a `style={...}` built from a DB string; branding JSON typed as `Record<string, string>`.

**Phase to address:** P-Brand (schema, validation and shared map, before any UI consumes them).

---

### Pitfall 2: Brand colours that pass in light mode and fail in dark mode, or fail as derived shades

**What goes wrong:**
A deployment supplies one brand primary. The app derives shades (`base-200`, `base-300`, hover, `*-content`) and a dark variant. The checks then cover the primary on white but not:
- `primary-content` on `primary` (button text, 4.5:1 for body-size text under WCAG 1.4.3);
- `primary` as text or link colour on `base-100`, `base-200` and `base-300`. The header sits on `base-300` by default (`headerStyle.*.bgColor: 'var(--color-base-300)'`);
- non-text contrast (WCAG 1.4.11, 3:1): focus rings, slider and Likert control edges (`--control-edge-color: var(--color-secondary)` in `app.css`), the match-score gauge and the weight control;
- the dark theme. The shipped dark palette is hand-tuned (`primary` `#6887e3` with black content), not a mechanical inversion. An automatic "darken/lighten" for dark mode almost always yields a mid-tone that fails both ways.
- the `theme-color` meta tags in `apps/frontend/src/routes/+layout.svelte`, which still read `staticSettings.colors.*['base-300']` and will be wrong per project.

The front-page hero, which puts text over a brand image or video, adds a contrast surface that cannot be computed at all.

**Why it happens:**
Contrast is checked on the one pair the designer looked at. Derived shades come from a colour library with no accessibility constraint. axe in the a11y projects (`a11y-smoke`, `contestant-a11y-scan`) checks the *seeded* theme only, so a project's real palette is never scanned.

**How to avoid:**
- Derive shades in a perceptual space (OKLCH) and then **solve for contrast**. For each foreground/background pair the UI uses, pick the content colour (black, white or a shade) that meets the target, and refuse a palette for which none exists. Encode the pairs as a table in code. That table is the contract.
- Require an explicit dark palette, or derive it with the same solver run against the dark bases. Never invert.
- Run the contrast table in the admin save path (blocking), and as a unit test over the default palette and two adversarial seeded palettes (very light yellow, very dark navy).
- Add an E2E/axe pass on a seeded project with a non-default palette in both colour schemes. Playwright's `colorScheme: 'dark'` exists for this.
- Text over a hero image needs a guaranteed scrim/overlay token, not a hope.

**Warning signs:** a branding admin form with no contrast feedback; a dark palette computed in one line; axe passes only on default colours.

**Phase to address:** P-Brand (solver and table). P-Front (hero scrim, header-on-brand pairs). P-Close (axe with a branded fixture in both schemes).

---

### Pitfall 3: FOUC and hydration flashes from runtime theming and SSR-blind dark mode

**What goes wrong:**
1. **Brand flash.** If the branding row is fetched client-side, or applied in an `$effect`/`onMount`, SSR HTML paints in the default OpenVAA blue and then switches. This is visible on every cold load and makes a View Transition snapshot of the wrong colours.
2. **Dark-mode flash.** `apps/frontend/src/lib/contexts/component/darkMode.svelte.ts` initialises `#dark = false` on the server and reads `matchMedia` only in the browser. Anything that *chooses content* by `darkMode.current` therefore renders the light variant in SSR and swaps after hydration. Examples: `AppLogo.svelte` choosing `inverseSrc`, `Image.svelte` choosing the `dark` image URL, and `Header.svelte` choosing `headerStyle.dark`. Brand logos per mode make this flash more visible. CSS colours don't flash, because DaisyUI's `prefersdark` handles them in CSS, but `<img src>` does.
3. **Order-of-arrival flash.** Theme CSS that arrives after first paint, such as a separately fetched stylesheet, gives the same symptom as 1.

**Why it happens:**
The app already solved the same class of problem for `appSettings`/`appCustomization` ("SSR-correct, no flash", `apps/frontend/src/lib/contexts/app/appContext.svelte.ts` lines ~43–82). A new branding source that isn't folded into that synchronous-init path reintroduces it. Developers reach for `$effect` to write CSS variables because it "works" in dev.

**How to avoid:**
- Load branding in the root server `load` (it is already project-scoped via `PUBLIC_PROJECT_ID`). Emit it as an inline `<style>` of CSS custom properties for both `[data-theme='light']` and `[data-theme='dark']`/`prefers-color-scheme` in `<svelte:head>`, so the first byte of HTML is already branded. Do no JS work for colours.
- Do mode-dependent images in markup, not in JS: `<picture><source media="(prefers-color-scheme: dark)" srcset=…><img …></picture>`. Alternatively render both and toggle with CSS. Never choose `src` from `darkMode.current` for above-the-fold assets.
- If CSP is introduced later, an inline `<style>` needs a nonce/hash. SvelteKit's `kit.csp` can hash it. Decide this now rather than discovering it at deploy.
- Cache branding per project on the server (short TTL plus revalidation on admin save). Otherwise every SSR request becomes an extra DB round-trip. The v2.18 workstream already found per-request round-trips costly at scale.

**Warning signs:** `$effect(() => document.documentElement.style.setProperty(...))`; screenshots in the `visual-regression` project that differ between first and second navigation; a logo flicker on reload in dark OS mode.

**Phase to address:** P-Brand (the SSR delivery mechanism is the phase's core deliverable). P-Front (logo/hero `<picture>` usage).

---

### Pitfall 4: Per-project fonts reintroduce third-party requests, layout shift and glyph gaps

**What goes wrong:**
- The font is self-hosted for privacy: `apps/frontend/static/fonts/README.md`, "VGATE-05: no page load discloses the visitor's IP … to a third-party font host". `+layout.svelte` still falls back to `fonts.googleapis.com` when `staticSettings.font.url` is unset. A DB-stored font URL lets any project point at Google Fonts or a CDN, silently reversing that decision. For an EU election tool under GDPR that is a real compliance issue (German case law on Google Fonts, LG München 2022).
- **CLS.** A swapped-in web font with different metrics shifts the question text, the Likert scale and the "Next" button. In the question flow that can move a target under the voter's finger. `font-display: swap` without metric overrides (`size-adjust`, `ascent-override`) produces measurable CLS.
- **Glyph coverage.** The vendored Inter subsets are `latin` and `latin-ext`. Luxembourg (fr, lb, de) and DUF (et; commit `062312a4e` "use standard `et` code for Estonian") are covered, but a brand font chosen by a project may lack `ő`, `ž` or Cyrillic. Those strings then render in the fallback mid-word.
- The `<link rel="stylesheet">` for the font is render-blocking, and a per-project URL also means no preload of the actual `.woff2`.

**How to avoid:**
- Store fonts as **uploaded files in project storage** (same-origin, or the project's Supabase storage behind the app origin), never as arbitrary URLs. Alternatively choose from a vendored allow-list.
- Generate the `@font-face` with `font-display: swap` **and** a metric-matched fallback face (`size-adjust` etc., computed at upload or taken from a table for allow-listed fonts). `<link rel="preload" as="font" crossorigin>` the 400 weight.
- Validate glyph coverage against the project's `supportedLocales` at upload, or at least warn.
- Keep 400/700 only. The type scale in `app.css` clears all font weights (`--font-weight-*: initial`), so extra weights are dead bytes.

**Warning signs:** a `fontUrl` text field in the branding form; Lighthouse CLS above 0.1 on `/questions/*`; a third-party host in the network panel.

**Phase to address:** P-Brand.

---

### Pitfall 5: The "waiting" video and autoplay: policy failures, motion and data cost

**What goes wrong:**
- Browsers allow autoplay only when muted (and `playsinline` on iOS). The existing `Video.svelte` already starts `muted = $state(true)` with `playsinline` and `autoplay`. However:
  - **iOS Low Power Mode blocks autoplay even for muted, inline video.** `play()` rejects with `NotAllowedError`, and Safari may still fire the normal events, so the code thinks it is playing (WebKit bug 216887). `Video.svelte` line ~518 does `video.play().catch()`, which **swallows the rejection**. The UI then shows neither the waiting loop nor a usable play affordance.
  - Chrome's Media Engagement Index means autoplay-with-sound behaviour differs between a developer's browser and a fresh profile, so "it autoplays for me" is meaningless.
- **Reduced motion.** A looping video is motion that starts automatically and lasts more than 5 seconds. WCAG 2.2.2 (Pause, Stop, Hide, level A) requires a mechanism to pause it, and users with `prefers-reduced-motion: reduce` should get the poster instead. The project already treats reduced motion as a gate for View Transitions (spike references, `viewTransition.ts`).
- **Data saving.** `preload="auto"` (Video.svelte line ~716) plus a looping waiting clip downloads video on every question page for every voter, many of them on mobile data. `navigator.connection.saveData` exists only in Chromium. `prefers-reduced-data` is not shipped anywhere. Don't build on either as the only control.
- **Two videos, two tracks.** A waiting loop followed by the main video in one `<video>` element means swapping sources. The existing `load()` already needs a Chrome workaround ("Hide text track before reloading to prevent duplicate rendering"). Using two elements doubles decode and memory on low-end phones.

**How to avoid:**
- Treat a `play()` rejection as a state: catch `NotAllowedError` explicitly, show the poster plus a real, labelled play button, and add a test that stubs `HTMLMediaElement.prototype.play` to reject.
- `prefers-reduced-motion: reduce` → no waiting loop; static poster. Provide a visible pause control for the loop regardless (2.2.2).
- The waiting clip must be short, small, silent and captionless (decorative, `aria-hidden`), with `preload="metadata"` for the main video until the user presses play. Use `preload="none"` when `saveData` is true. Add a project setting to disable the waiting loop.
- Use one element with an explicit state machine (`waiting` → `loading-main` → `playing`) over separate source sets, and cover each transition in a unit test. The current component already holds a `status` string. Extend it rather than adding booleans.

**Warning signs:** `.catch()` with no handler; `preload="auto"` kept for the main video; E2E only in desktop Chrome (the `perm-question-video` project) and never in WebKit or with reduced motion emulated.

**Phase to address:** P-Video (the audit phase should record each of these as a finding, and the implementation phase closes them).

---

### Pitfall 6: App-rendered captions that are less accessible than the native ones they replace

**What goes wrong:**
Replacing browser-rendered captions with app-rendered ones (setting the track to `mode = 'hidden'`, listening to `cuechange` and drawing a `<div>`) loses things the platform gave for free:
- **User caption styling.** OS caption preferences (iOS/macOS "Subtitles & Captioning", Android caption style, Windows) apply only to native rendering. EN 301 549 clause 7.1.4 (Captions characteristics; in the A1 table since v3.2.1, so it applies to web content in EU public-sector and EAA contexts) requires that "where ICT displays captions, it shall provide a way for the user to adapt the displayed characteristics". **Once the app renders captions itself, it becomes responsible** for size, colour, background and opacity options. Luxembourg and Finland both sit under the Web Accessibility Directive.
- **iOS fullscreen.** iPhone Safari fullscreens the `<video>` natively (`webkitEnterFullscreen`), so app-drawn overlays are not shown. Without the native track in `showing` mode at that point, fullscreen viewers lose captions entirely.
- **Screen readers.** An `aria-live` caption div makes the screen reader read every cue over the audio. Without it, nothing changes for screen-reader users, which is fine because they hear the audio, but the caption div must not be live. The *transcript*, which `Video.svelte` already offers as a toggle, is the screen-reader and deaf-blind path (WCAG 1.2.1/1.2.8 support, and the 1.2.5 fallback).
- **WCAG 1.2.2 Captions (Prerecorded), A:** captions must exist for every video with speech. Today `hasContent` requires `captions`, but nothing requires a caption file *per locale*. `<track srclang={locale}>` is bound to the UI locale even when the VTT is another language's.
- **WCAG 1.2.5 Audio Description (Prerecorded), AA:** it is required whenever the video carries visual-only information (on-screen text, a candidate's name lower-third). Captions don't satisfy it. A text transcript satisfies it only at level A (1.2.3), **not** at AA. Projects must either produce videos with no visual-only information, or supply described versions. This is a content obligation that the framework should make visible in the admin path and the docs, not a code feature.
- Reflow/zoom: caption text sized in `px` inside a fixed-aspect box overflows at 200% zoom (1.4.4) and at 320 px (1.4.10).
- VTT cue settings (`line`, `position`, `align`) and inline tags (`<i>`, `<c.speaker>`) are ignored by naive renderers, and multi-line cues collapse.

**How to avoid:**
- Keep the native `<track>` loaded. Render app captions in normal mode, and switch the track to `showing` on `webkitbeginfullscreen` (and back on end).
- Ship a caption-style setting: size (at least 3 steps, in `em`), colour presets with a guaranteed contrast background, background opacity. Persist it like the existing `videoPreferences` (which today are in-memory only, per the component doc). Respect `prefers-contrast`.
- Render cue text with `getCueAsHTML()` sanitised, or a tiny VTT-tag mapper, never `{@html cue.text}`. Honour `line`/`align`.
- The caption container is `aria-hidden="true"`, not live. The transcript stays reachable by keyboard and is announced as a region.
- Require captions per content locale in the data model (`translateVideoContent.ts` is the place), and set `srclang` from the VTT's locale, not the UI's.
- Write the 1.2.5 obligation into the video audit and into the admin/docs copy.

**Warning signs:** `track.mode = 'disabled'`; an `aria-live` on the caption overlay; no caption settings UI; captions missing in a fullscreen test on an iPhone.

**Phase to address:** P-Video. Manual VoiceOver/TalkBack plus iOS fullscreen checks belong in its verification, not deferred to P-Close. v2.19's INPUT-05 VoiceOver walk was deferred, so don't repeat that.

---

### Pitfall 7: Live top results anchoring voters, plus re-matching cost on every answer

**What goes wrong (influence):**
Showing the current top matches after each answer turns the questionnaire into feedback. Voters can see which answers move their favourite up and steer toward it ("gaming"), or anchor on early leaders after 2–3 answers, when scores are noise. The VAA literature shows that design choices (statement selection, polarity, weighting, matching method) measurably shift recommendations (Lefevere & Walgrave 2014; Berdoz et al. 2025, which reports parameter changes moving a party's recommendation frequency substantially). No study isolates live previews. The Luxembourg deployment shipped them alongside a `testConditions` setting (commits `0fa6b49df`, `472be6eff`, `bb6694917` "add control testCondition"). That suggests the deployment treated it as something to measure, not as a settled feature. **Confidence: LOW on magnitude, HIGH that it is a neutrality risk a VAA operator must consciously opt into.**

**What goes wrong (performance):**
`apps/frontend/src/lib/contexts/voter/matchState.svelte.ts` recomputes **the entire match tree** in one `$derived.by`, for every election and every entity type, including `imputeParentAnswers` for organizations and alliances and the submatches per category, whenever `answers` changes. Today it is read on the results route. If a live-preview widget on `/questions/[questionId]` reads `voterCtx.matches`, every answer triggers a full synchronous recompute on the main thread. That happens in the same tick as the auto-advance navigation and its View Transition, so the transition snapshot stalls and the next question's tap target is late. With thousands of candidates (the v2.18 scale target) this becomes INP-visible jank on low-end phones.

**What goes wrong (a11y):**
Each answer already triggers the route announcer (`#route-announcer`, `aria-live="polite"` in `+layout.svelte`) for the next question. A second live region announcing "Top match: X 73%" after every answer either talks over the question title or is queued after it, doubling the verbosity. The Luxembourg `EntityChip` exposed names only through a DaisyUI `tooltip` `data-tip` (commit `fe896a6f7`), which is not available to screen readers or keyboard users. The `MatchScore` inside used `showLabel={false}`.

**How to avoid:**
- Keep it a project setting, **off by default** (as in Luxembourg: `questions.resultsPreview.enabled: false`). Show nothing until `matching.minimumAnswers` is met, or a higher dedicated threshold. Document the neutrality trade-off in the admin UI and the docs. Consider showing ranks or parties only, without percentages.
- Give the preview its own lightweight derived value: top-N of one entity type for the current election only, no submatches, no alliance pass. Compute it off the answer-change tick (`requestIdleCallback`, or after the navigation settles via `afterNavigate`). Keep `matchState` untouched for the results page. Measure with the existing `performance` project before and after.
- Never give a preview element a `view-transition-name` that could be live while the help/info modal is open. This is the CLAUDE.md invariant: no named document View Transition with a modal open.
- Make the preview **not** a live region by default. Expose it as a labelled, collapsible region ("Current top matches") that the user can reach. At most, give it one polite announcement when the leader changes, and an opt-out. Names must be real text, not tooltips. Each chip needs an accessible name that includes the score.
- Track an analytics event only if the analytics-sensitivity review allows it. Luxembourg's `resultsPreview_updated` event (commit `8c8dba9b6`) fired per answer.

**Warning signs:** a component on the question route importing `voterCtx.matches`; the INP or long-task count in the `performance` project rising; a new `aria-live` in the question flow; a preview visible after one answer.

**Phase to address:** P-Live. Put the neutrality default and setting copy to the operator in the phase's discuss step.

---

### Pitfall 8: Question weights that break persisted answers, neutrality or explainability

**What goes wrong:**
- **Storage-shape break.** The Luxembourg implementation (commit `c03ac5320`) changed the stored answer from `Answer` to `VoterAnswer = { value?, weight? }` and threaded a `parseVoterAnswers` through `countAnswers` and the match store. In this codebase the answers persist in `localStorage` under `VoterContext-answerStore` (`apps/frontend/src/lib/contexts/voter/answerState.svelte.ts`) with the `{ version, data }` envelope and `staticSettings.appVersion.requireUserDataVersion` expiry (`persistedState.svelte.ts`). Changing the shape in place either crashes on old payloads or silently treats `{value}` objects as answers. Every consumer of `answers` (`countAnswers`, results, entity-detail comparisons, the ranking question's answer type from v2.19, the tracking events) breaks in a different way.
- **Weights that don't apply where the voter looks.** `MatchingAlgorithm` documents that `questionWeights` "are not applied to the subgroups matches" (`packages/matching/src/algorithms/matchingAlgorithm.type.ts` line ~26–33). Category submatches on the results page and the entity page will therefore disagree with the overall score in ways a voter cannot explain. Parent imputation in `imputeParentAnswers` must use the same weights, or party and candidate scores diverge.
- **Neutrality.** Weights change which entities win (the Berdoz et al. vulnerability table lists weight selection as a manipulation lever). A weight of `0`, letting a voter "ignore" a question, interacts with `minimumAnswers` (does a zero-weight answer count?) and with the Euclidean `subdimWeight` path in `packages/matching/src/distance/metric.ts`. A categorical or preference-order question with subdimensions must carry its weight across all its subdimensions. The metric code does this, but a frontend that "normalises" weights itself would double-apply it.
- **UX.** A weight control on every question doubles the decisions per question, adds a target next to the Likert scale (mis-taps), and needs its own accessible name per question ("Importance of: <question>"). The Luxembourg `QuestionWeightInput` was a toggle group with `half-normal-double` presets (`ddea94aa3`). Presets are the right choice, but "double" must be explained, and the intro page explained it (`8c1039ab5`).

**How to avoid:**
- Store weights **in a separate persisted state** (`VoterContext-weights`), not inside the answer objects. Answers keep their type, `countAnswers` stays unchanged, and a reset clears both. If the shape must change, bump `requireUserDataVersion` deliberately and write a migration test with a v-old payload.
- Pass weights to every `algorithm.match` call in `matchState` and to imputation. Decide explicitly whether submatches are weighted. If not, say so in the UI. If yes, extend the matching package with a test, as a `[package]` commit.
- Keep the domain fixed: a small preset enum in settings (as in Luxembourg), with `1` as the default and no free numbers. Decide whether `0` exists. If it does, a 0-weight answer does not count toward `minimumAnswers`.
- Unit-test neutrality: the default weights produce byte-identical match results to today across the `e2e/base` dataset (a golden test). The weighting feature is off by default.
- Show the weight on the entity-detail comparison, so the explanation matches the score.

**Warning signs:** `VoterAnswer` appearing in `answerState`; a weighted overall score next to unweighted category bars; no golden test; the voter-journey E2E failing on rehydrated old storage.

**Phase to address:** P-Weights. Matching-package changes need their own plan with unit tests before the UI.

---

### Pitfall 9: "Porting" by cherry-pick from v0.1 forks

**What goes wrong:**
The deploy branches (`origin/deploy-luxemburg-vaa-2025` at 2026-03-04, `origin/deploy-duf-vaa-2026`, `origin/feat-improvements-from-duf-vaa-2026` at 2026-03-03) are on the v0.1 base. They use a Strapi backend (`backend/vaa-strapi/...`, `strapiDataProvider.ts`), Svelte 4 stores (`parsimoniusDerived`, `$$Props`, `export let`, `<slot>`), `$lib/` imports (the current code uses the `#lib/…` subpath imports) and the `frontend/` path (now `apps/frontend/`). Cherry-picks fail, or worse, "succeed" after hand-resolution and import Svelte-4 patterns that violate the context-destructuring rule. A lot of what the branches contain is not a feature at all:
- **`custom:` commits** (e.g. `d01a0134a` "add EU logo to front page", `62a65913c` "use Euclidean distance metric", `a08b6b8b4` "hide text search", `825c417b0` "force submitting of feedback") are deployment configuration. In v2.20 they should become **branding/settings/content data**, not code.
- Some `fix:` commits are already on the current stack under other names (`Expander` on Firefox appears in both forks as `344613647` and `6dddc6330`; the Estonian `et` code; "don't show translation options with one locale"). Porting them again duplicates logic.
- The shallow clone here (`git rev-parse --is-shallow-repository` → `true`) means `git merge-base` with those branches returns nonsense. Diff-based inventories are then misleading unless the history is unshallowed.

**How to avoid:**
- P-Inventory produces a table per commit or feature: *port* (reimplement on Svelte 5/Supabase), *config* (becomes a setting, branding or seeded content), *already-present* (cite the current file), *skip*. The operator scopes from the table, not from diffs.
- Reimplement from the **behaviour** (read the old component, write a spec), with a new E2E test written red first. Never paste Svelte 4 markup.
- `git fetch --unshallow` (or `--deepen`) before inventorying.
- Ported features enter `dynamicSettings` with a default equal to today's behaviour, so the existing E2E suite does not move.

**Warning signs:** `git cherry-pick` in a plan; `$$Props` or `export let` in a new file; a `custom:` commit listed as a feature to port.

**Phase to address:** P-Inventory (first phase, or in parallel with P-Brand), then P-Port.

---

### Pitfall 10: Visual refactors (front page, top bar, branding) churning the E2E suite

**What goes wrong:**
The front-page and top-bar refactor touches the elements most specs enter through: `testIds.voter.home.startButton` (15 uses), `testIds.voter.home.page` (7), `testIds.shared.header.*`, and `contestant.home.*` (about 27 spec files mention header/home/front page). The opt-in `visual-regression` project's baselines (`tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/*.png`) cover the results and the contestant preview. Every header-height, colour or font change re-baselines them. Baselines must be produced in the container (`tests/scripts/visual-container.sh`), not on the host, or CI's `main.yaml` visual job fails on rendering differences. A full run takes ~42 min on this box (`E2E_SLOW_HOST`), so a careless refactor costs hours of reruns. Under the cardinal rule, it blocks the phase.

Specific traps:
- Renaming or moving a `data-testid` while restructuring markup. Keep IDs stable, and move them with the role they mark.
- The header's `transition-[min-height]` plus a font swap make headers resize after load. Specs that click immediately hit a moving target, which gives intermittent failures, and the project allows no flaky exemptions.
- The `perm-hide-hero`, `perm-header-show-help` and `perm-question-video` projects pin today's header/hero settings. Renaming settings breaks their seeds silently: they still pass setup, then fail on assertions.
- Branding seeded into the shared `e2e/base` dataset changes every screenshot and every axe result at once.

**How to avoid:**
- Before the refactor, a plan inventories every spec and fixture touching home, header and banner (grep the `testIds` keys above), and lists the expected project deltas. This is the CLAUDE.md "targeted runs within a phase" rule.
- Keep `data-testid`s as a compatibility contract. A rename is its own commit with the spec change.
- Run branding E2E on a **dedicated perm dataset** (`perm-branding`, following the `PERM_*` chain pattern in `tests/playwright.config.ts`). Don't put it on `base`, so the default palette stays the baseline.
- Re-baseline visuals once, at the end of P-Front, in the container. Record the diff images in the run dir.
- Wait for `document.fonts.ready` in visual specs if a custom font is in play.

**Warning signs:** a plan that says "update selectors as needed"; screenshot baselines regenerated on the host; more than one re-baseline per phase.

**Phase to address:** P-Front (inventory and stable IDs), P-Brand (perm dataset), P-Close (one full run judged against the last full run with summed deltas).

---

### Pitfall 11: Rebasing on a moving review stack

**What goes wrong:**
`feat/voter-production-readiness` is cut from `ship/preference-order-8-planning` (`46183e4b2`), which "is still in review and may be restacked". Every restack rewrites the base's SHAs. Then:
- `git rebase <new-base>` replays the whole v2.19 stack onto itself, producing conflicts in files this milestone never touched.
- Review fixes in the base (`Skill("openvaa-review")` fix rounds) change files that v2.20 also edits heavily: `Header.svelte`, `Layout.svelte`, `+layout.svelte` and the voter contexts. That gives semantic conflicts with no textual conflict, such as a renamed setting or a moved context accessor.
- Migrations: a new appended migration in `apps/supabase/supabase/migrations/` for branding gets a timestamp. If the base later appends one with a later timestamp, the order changes and `db:reset` may apply them in a different order than production.
- `packages/supabase-types` is generated (`yarn db:types`). Two branches regenerating it always conflict.
- Last full-run comparisons ("judged against the last full run") become invalid after a rebase, because the base changed the test count.

**How to avoid:**
- Always `git rebase --onto <new-base-tip> <old-base-tip>`. Record the old base tip in STATE.md at every rebase.
- Keep v2.20's schema changes in **one** migration per phase, created late in the phase. After a rebase, regenerate types rather than merging them.
- After each rebase: build, unit tests, and targeted E2E of the touched projects. Record the new base's full-run count as the comparison point.
- Do the shared-file restructuring (header, layout) early, in one phase, so later phases rebase small diffs.
- Do not start P-Front's header changes until the base's Header/Banner review follow-ups (folded into this milestone) are settled. Otherwise both sides edit the same component.

**Warning signs:** rebase conflicts in v2.19 ranking files; generated-type conflicts; a test count that doesn't add up after a rebase.

**Phase to address:** cross-cutting. Encode the procedure in the first phase's plan and in STATE.md.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keep `headerStyle` free CSS strings and add brand colours the same way | No schema work | CSS injection surface; contrast unverifiable | Never for new branding keys |
| Read branding client-side in `$effect` | Trivial to write | FOUC on every load; View Transition snapshots wrong | Never |
| Font by URL field | Any font instantly | Third-party IP leak (reverses VGATE-05), CLS, glyph gaps | Never; use uploads or an allow-list |
| Reuse `voterCtx.matches` for the live preview | Zero new code | Full-tree recompute per answer on the main thread | Only with a measured budget on the `performance` project at max dataset size |
| Weights inside the answer objects | Mirrors Luxembourg | Persisted-data break, touches every answer consumer | Never; separate state |
| Native captions plus CSS `::cue` instead of app-rendered | Keeps OS prefs and iOS fullscreen | Limited styling, inconsistent across browsers | Acceptable fallback if the custom renderer slips: still WCAG 1.2.2 compliant |
| Branding in the `e2e/base` seed | One dataset | Every screenshot and axe baseline moves | Never; use a perm dataset |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Supabase Storage (logo, images, fonts, waiting video) | Public URLs from another origin, with no cache headers or `crossorigin` | Serve through the app origin or with correct CORS. `crossorigin="anonymous"` is already on `<video>`, so the VTT and the video must send CORS headers, or captions silently fail to load |
| `app_settings.customization` jsonb (`apps/supabase/supabase/schema/106-app-settings.sql`) | Adding branding as untyped keys in the existing jsonb | Typed schema (Zod in `app-shared`) validated at write and read, with a DB check or RPC |
| DaisyUI 5 theme vars | Writing only `--color-primary` | Write every mapped variable (`--color-success`, `--color-info`, `--color-error` alias the brand keys) |
| View Transitions (`apps/frontend/src/lib/utils/viewTransition.ts`) | New named elements in the header, hero or preview | Follow the name-strip rule. Overlay navigations get no transition |
| `(located)` load | Reading `url` tracked to decide the preview or branding | Read inside `untrack`. See `layout.tracking.test.ts` |
| Paraglide / localisation | Content pages, alt text, caption labels and weight labels only in English | Every string, including branding alt text and content pages, is localised per `supportedLocales` |
| Tracking / analytics | Per-answer `resultsPreview_updated` events | Pass the analytics-sensitivity review. Aggregate, or drop them |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Full `matchState` recompute per answer | Long tasks after each answer, laggy auto-advance | Separate top-N derived value, deferred off the answer tick | Hundreds of candidates times several elections on mid-range Android |
| Branding fetched per SSR request | TTFB rises under load | Server cache per project, invalidated on save | Election-night traffic |
| `preload="auto"` plus a looping waiting video | High mobile data use, slow question pages | `metadata`/`none` until play; respect `saveData` | Every mobile voter |
| Font CSS render-blocking from storage | Blank text, CLS | Preload the woff2, metric-matched fallback | First visit on 3G |
| Large unoptimised brand hero images from the DB | LCP over 4 s | Image transform or size limits at upload; `srcset` | Any project uploading camera originals |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Interpolating stored CSS or colour strings into `style` | CSS injection, UI spoofing, data exfiltration via `url()` | Typed hex tokens only; reject anything else |
| Content pages stored as HTML | Stored XSS | Keep `sanitizeHtml` (as Video's transcript does). Better: store Markdown or structured blocks |
| SVG logo uploads rendered inline | Script in SVG | Serve as `<img src>` only, or sanitise SVG on upload |
| Branding writes not scoped by project RLS | One project's admin rebrands another | RLS on the branding table by project grant, with a pgTAP test per `Skill("database")` |
| Inline `<style>` blocked under a future CSP | Unstyled app in production | Plan `kit.csp` hashing with the SSR style injection |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Live results after 1–2 answers | Anchoring on noise; voters steer answers | Threshold, off by default, ranks without percentages |
| A weight control on every question with no explanation | Decision fatigue, mis-taps | Presets, explained on the intro page; optional per question |
| Waiting video that looks like content | Voters wait for it to "say something" | Clearly decorative, visible play button, poster under reduced motion |
| Brand colour used for both links and buttons on a brand-coloured header | Links invisible on the header | Header content colour solved from the contrast table |
| Captions that cannot be resized | Low-vision users can't read them | Caption settings menu |

## "Looks Done But Isn't" Checklist

- [ ] **Branding:** dark mode checked with a *project* palette, not the default. `theme-color` meta follows the project.
- [ ] **Branding:** a cold load with JS disabled shows brand colours (proves SSR delivery).
- [ ] **Fonts:** no third-party host in the network panel; CLS under 0.1 on a question page; glyphs present for every supported locale.
- [ ] **Front page:** every `data-testid` from `tests/tests/utils/testIds.ts` `voter.home.*` / `shared.header.*` still present or migrated in the same commit.
- [ ] **Video:** works in iOS Low Power Mode (play button appears), under `prefers-reduced-motion`, and in iOS fullscreen with captions.
- [ ] **Captions:** per-locale VTT; `srclang` correct; user styling persists; the overlay is not `aria-live`; 1.2.5 obligation documented.
- [ ] **Live results:** off by default; not announced on every answer; names readable without tooltips; `performance` project numbers recorded before and after.
- [ ] **Weights:** default weights produce identical results (golden test); old `localStorage` payloads load; submatch behaviour stated.
- [ ] **Ported features:** each traces to an inventory row; no Svelte 4 syntax; defaults keep current behaviour.
- [ ] **Rebase:** old and new base tips recorded; generated types regenerated, not merged.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| FOUC shipped | MEDIUM | Move branding into the root server load plus inline style; add a visual spec on the first navigation |
| Weights stored in the answer shape | HIGH | Version bump, migration of the persisted payload, refactor consumers |
| Captions inaccessible in iOS fullscreen | LOW | Switch the native track to `showing` on fullscreen events |
| Live preview jank | MEDIUM | Split the derived value; defer computation |
| Visual baselines regenerated on the host | LOW | Regenerate in `visual-container.sh`; recommit |
| Botched rebase replaying the base | MEDIUM | `git reflog`, then redo with `--onto old-base` |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Build-time guarantees lost | P-Brand | Unit test: shared map used by both writers; invalid save rejected (pgTAP/RPC test) |
| 2 Contrast and dark mode | P-Brand, P-Front, P-Close | Contrast-table unit test over adversarial palettes; axe in dark and light on `perm-branding` |
| 3 FOUC / SSR | P-Brand | Visual or E2E assertion of computed `--color-primary` before hydration; no flash in a reduced-JS check |
| 4 Fonts / CLS / privacy | P-Brand | Network assertion: no third-party host; CLS in `performance` |
| 5 Autoplay, motion, data | P-Video | Unit test with `play()` rejecting; E2E with `reducedMotion: 'reduce'` |
| 6 Captions | P-Video | Manual VoiceOver/iOS fullscreen walk inside the phase; unit tests for the cue renderer |
| 7 Live results | P-Live | `performance` deltas; a11y scan of the question route with the preview on; setting off by default |
| 8 Weights | P-Weights | Golden neutrality test; persisted-payload migration test; matching package tests |
| 9 Fork porting | P-Inventory, P-Port | Inventory table reviewed by the operator; no cherry-picks |
| 10 E2E churn | P-Front, P-Close | Test-count deltas recorded per plan; one container re-baseline |
| 11 Moving base | Cross-cutting | STATE.md records base tips; post-rebase targeted runs |

## Sources

- Codebase (HIGH): `apps/frontend/vite.instanceTheme.ts`, `apps/frontend/src/app.css`, `apps/frontend/instanceAssets.js`, `packages/app-shared/src/settings/staticSettings.ts`, `packages/app-shared/src/settings/dynamicSettings.ts`, `apps/frontend/src/routes/+layout.svelte`, `apps/frontend/src/lib/contexts/component/darkMode.svelte.ts`, `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte`, `apps/frontend/src/lib/layouts/main/Header.svelte`, `apps/frontend/src/lib/components/video/Video.svelte`, `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts`, `apps/frontend/src/lib/contexts/voter/answerState.svelte.ts`, `apps/frontend/src/lib/contexts/utils/persistedState.svelte.ts`, `packages/matching/src/algorithms/matchingAlgorithm.type.ts`, `packages/matching/src/distance/metric.ts`, `apps/frontend/static/fonts/README.md`, `tests/playwright.config.ts`, `tests/tests/specs/visual/visual-regression.spec.ts`, `tests/tests/utils/testIds.ts`
- Fork history (HIGH): `origin/deploy-luxemburg-vaa-2025` commits `c03ac5320`, `ddea94aa3`, `fe896a6f7`, `6d943ca6b`, `402b149a8`, `8c8dba9b6`, `0fa6b49df`, `bb6694917`; `origin/deploy-duf-vaa-2026` and `origin/feat-improvements-from-duf-vaa-2026` logs
- [WebKit Bug 216887 — Low Power mode is disabling video autoplay](https://bugs.webkit.org/show_bug.cgi?id=216887) (MEDIUM)
- [Apple Developer Forums — Muted video play NotAllowedError](https://developer.apple.com/forums/thread/727855) (MEDIUM)
- [EN 301 549 clause 7 — ICT with video capabilities (7.1.4 Captions characteristics)](https://accessible.canada.ca/node/382) (MEDIUM; interpretation varies)
- [Digital Accessibility Centre — Customisation of caption characteristics](https://digitalaccessibilitycentre.org/blogs/Caption-Characteristics.html) (MEDIUM)
- [WebAIM list — 7.1.4 applicability in EN 301 549 v3.2.1](https://webaim.org/discussion/mail_message?id=46613) (LOW to MEDIUM)
- [Lefevere & Walgrave, statement selection effects (LSE blog summary)](https://blogs.lse.ac.uk/polis/2014/09/17/designing-a-vaa-selecting-questions-as-a-crucial-part-of-the-process) (MEDIUM)
- [Berdoz et al. 2025, Recommender Systems for Democracy: Adversarial Robustness in VAAs](https://arxiv.org/html/2505.13329v1) (MEDIUM; figures not re-verified)
- WCAG 2.1 success criteria 1.2.2, 1.2.3, 1.2.5, 1.4.3, 1.4.4, 1.4.10, 1.4.11, 2.2.2 (HIGH; standard text from training knowledge)
