# Project Research Summary — v2.20 Voter App — Readiness for Production Release

**Workstream:** `voter-production` · **Branch:** `feat/voter-production-readiness` · **Researched:** 2026-12-12 · **Confidence:** MEDIUM-HIGH
**Sources:** `STACK.md`, `FEATURES.md`, `ARCHITECTURE.md`, `PITFALLS.md` in this directory.

## Executive Summary

v2.20 extends pipelines that already work. Branding already flows from `app_settings.customization` through `routes/+layout.ts:30` into `AppContext`, correct during SSR (ARCHITECTURE.md:11). Only colours and fonts are still baked in at build time, by `vite.instanceTheme.ts`. `@openvaa/matching` already accepts `questionWeights` (STACK.md:88-93). **No new runtime dependency is needed** (STACK.md:7-11); `culori@4.0.2` is a fallback only.

Recommended approach:
1. Store only the brand **inputs**, in the existing `customization` JSONB. No DDL migration (ARCHITECTURE.md:12,159).
2. Compute every shade and every `*-content` colour in one pure `deriveTheme` in app-shared, called by both the Vite plugin and the data provider.
3. Emit the result as one SSR `<style>` in the root `<svelte:head>`, with concrete values and both colour schemes (STACK.md:44-48, ARCHITECTURE.md:174).
4. Refactor the shell (header, banner, then front pages) before adding the DB branding layer, so `Header.svelte` is not rewritten twice (ARCHITECTURE.md:336).
5. Keep weights and live results client-only and off by default, with weights persisted separately from answers (ARCHITECTURE.md:248, PITFALLS.md:165).

Main risks:
- Losing the build-time guarantees (PITFALLS.md:15-31).
- Contrast and dark-mode failures (PITFALLS.md:35-59).
- Flashes caused by `darkMode.current`, which is `false` during SSR (PITFALLS.md:63-81).
- Storing weights inside answers (PITFALLS.md:177-194).
- App-rendered captions regressing accessibility (PITFALLS.md:127-149).
- E2E and visual-baseline churn, and a moving review base (PITFALLS.md:218-261).

Luxembourg and DUF contribute only two real features: weights (L1) and live results (L2). Everything else is already upstream, deployment-specific, or becomes per-project config (FEATURES.md:134,142-192).

## Key Findings

### Stack (nothing to install, STACK.md:95-103)

- daisyUI 5.8.2 and Tailwind 4.3.3: override `--color-*` at runtime. Never use `@theme inline` (STACK.md:20).
- Reuse the in-house `adjustContrast`, `luminance` and `ensureColors`. `ensureColors` reads a module constant at `ensureColors.ts:6-7` and must instead take the project's resolved base-300.
- Add a new ~60-line `oklch.ts` for shade and dark-variant derivation.
- App-rendered captions use the native `TextTrack` (`mode='hidden'`, `cuechange`, `getCueAsHTML()`) (STACK.md:69-78).
- The matching integration point is `matchState.svelte.ts:129-134` (STACK.md:88-91).
- Do not use:
  - CSS relative colour syntax or `contrast-color()`
  - `data-theme` on `<html>`
  - Google Fonts or `@fontsource`
  - Vidstack, Video.js or Plyr
  - `{@html cue.text}`

  (STACK.md:119-130)

### Features (FEATURES.md:13-23,76-83)

**Must have:**
- Branding store: derived shades, contrast check, font, logos and images.
- Settings-driven top bar and front pages (absorbs L8, L10, F9).
- Content pages (absorbs L11, F8, D8).
- Video: an audit, then aspect ratio from metadata, the waiting loop, and app-rendered captions that accept SRT.
- Weights (L1, including #827).
- Live results (L2), off by default.

**P2:** D9, D10, L23, L12.

**Defer:**
- `testConditions` (L3) and `trackingId` (L4), pending an analytics review.
- Share button and Open Graph.
- RTL.
- F7 admin tools.

**Anti-features:**
- L7b (non-dismissible feedback).
- Arbitrary HTML in content.
- Live results from the first answer.
- Weight 0 used as "skip".
- L6 (post-results questionnaire).

### Architecture (ARCHITECTURE.md:21-59)

- `deriveTheme()` and the colour utilities move to `packages/app-shared/src/settings/theme/`.
- New strict `StoredCustomizationSchema` members: `theme`, `adminPoster`, `favicon`, `pages`.
- New `ProjectTheme.svelte` emits:
  - a light `:root` block and a dark `@media` block
  - the header variables
  - `--font-base`
  - the `theme-color` meta tag
- The Banner becomes static, with a per-app `XTopBarActions` (ARCHITECTURE.md:117-121). Header colours become CSS variables, and posters become a light/dark pair.
- `Video.svelte` (916 lines) splits into a shell, tracking, an error watchdog, `VideoCaptions` and `VideoControls`. Exported function names stay stable (ARCHITECTURE.md:223).
- Weights get a separate `weightState`, plus `QuestionWeightInput` and `ResultsPreview` in `questions/+layout.svelte`.

### Top pitfalls

1. **Build-time guarantees lost.** Keep one shared colour-to-variable map, validate on both write and read, and fall back to the static theme (PITFALLS.md:15).
2. **Contrast and dark mode.** Solve against a table of colour pairs, including 3:1 for non-text. Never invert a palette. Run axe on a branded fixture in both schemes (PITFALLS.md:35).
3. **Flashes.** Make every choice in CSS or SSR, never in `$effect` and never from `darkMode.current` (PITFALLS.md:63).
4. **Weights inside answers.** Store weights in a separate state, and add a golden neutrality test (PITFALLS.md:177).
5. **Captions.** Offer a user caption style (EN 301 549 7.1.4), restore the native track in iOS fullscreen, and keep the overlay out of `aria-live` (PITFALLS.md:127).

Also material:
- Fonts must be uploaded files, never URLs (PITFALLS.md:85-101).
- The live preview needs its own top-N derived value (PITFALLS.md:153-173).
- Never cherry-pick from the Svelte 4 / Strapi forks (PITFALLS.md:198-214).

## Luxembourg / DUF Inventory Scoping Table

Source: FEATURES.md:140-192, where the full table has descriptions and commits.

- **Cat (category):** PORT; CFG (becomes a setting or per-project content); SKIP; UP (already upstream).
- **Cx (complexity):** S, M or L.
- **Rec.:** the researcher's lean, one of IN, LATER, OUT or ASK.

| ID | Item | Cat | Cx | Rec. |
|---|---|---|---|---|
| **L1** | Voter question weights (0.5/1/2 toggle; auto-advance off when on); #827 submatch gap | PORT+CFG | M-L | **IN** |
| **L2** | Live top results (`ResultsPreview`, `EntityChip`) | PORT | M | **IN**, default off |
| L3 | A/B `testConditions` (the deep merge is already upstream at `lib/utils/settings.ts:5`) | PORT | M | LATER |
| L4 | `trackingId` param and survey placeholders | CFG/PORT | S-M | LATER |
| L5 | Extra analytics events | PORT sel. | S each | ASK (weight events and a bounded preview event only) |
| L6 | Post-results research questionnaire | SKIP | - | OUT |
| L7a | Feedback as a modal | CFG | S | ASK |
| L7b | Non-dismissible feedback (fails WCAG 2.1.2) | SKIP | - | OUT |
| L8 | Hide nav items and front-page links | CFG | S-M | IN (top-bar) |
| L9 | Hide results text search | CFG | S | IN |
| L10 | Front-page steps; Start skips `/intro` | CFG | M | IN |
| L11 | Trimmed About page | CFG | S | IN (content pages) |
| L12 | Euclidean metric setting (`voterContext.svelte.ts:77`) | CFG | S | ASK (P2) |
| L12b | `differenceKernel` change | SKIP | - | OUT |
| L13-L22 | lb/fr locales; Image/Hero; alliances; duplicate index; tag wrap; contestant entity-type filter (L18, MEDIUM, verify); registration login prompt; link pill `shortName`; reload on language change; childless parents | UP | - | - |
| L23 | `QuestionChoices` keyboard radiogroup | PORT (verify) | S | IN if an E2E reproduces it |
| L24 | Expander Firefox `tick()` | UP | - | - |
| L25 | Strapi/v0.1 plumbing | SKIP | - | OUT |
| L26 | Luxembourg settings and branding values | SKIP | - | OUT (config evidence) |
| D1-D4 | `/nominations`; Danish; type guards; localized types | UP | - | - |
| D5 | Strapi emails and tooling | SKIP | - | OUT |
| D6 | Nominations recheck timer in `(located)` | SKIP | - | OUT (the invariant forbids it) |
| **D7** | Intro-page video (0.8 ratio, `.srt`, transcript) | CFG | M | **IN** as a video block; needs the video phase |
| D8 | Results hero image and HTML ingress | CFG | S-M | IN |
| D9 | Few-candidates warning | PORT | S | IN (P2) |
| D10 | Auto-select the only election with nominations (`results/[[electionTab]]/+layout.svelte:70`) | PORT | S | IN (P2) |
| D11 | Overall question number n/N | CFG | S | ASK |
| D12 | Contestant election note | SKIP here | S-M | Route to the contestant workstream |
| D13 | DUF settings and branding values | SKIP | - | OUT (evidence) |
| F1-F3, F5 | `vertical`; hide translation options with one locale; `QuestionArguments`; contestant registration link | UP | - | - |
| F4 | Pros/cons in basic info | CFG | S | ASK |
| F6 | Locale hook redirect | SKIP | - | OUT |
| F7 | Strapi admin tools | SKIP | L | OUT (Admin App backlog) |
| F8 | Info page hides the election date | CFG | S | IN |
| **F9** | Partner logo strip (in 3 deployments) | CFG | S-M | **IN** |
| F10 | Umami | SKIP | - | OUT |

Outside the four branches (FEATURES.md:249-260), `deploy-kisam-vaa-2026` has a share button, Open Graph tags and RTL support (Arabic, Somali). These stay out of scope unless the operator adds them.

The D numbering in FEATURES.md's prose (lines 20, 34, 52) disagrees with its table. The table at lines 176-179 is authoritative.

## Recommended Phase Order (from 217)

**How the four sources' build orders were reconciled:**
- **Inventory:** already done (FEATURES Part B). What remains is the operator's scoping, which is a gate, not a phase.
- **Weights before live results:** PITFALLS lists live results first, but only as a listing order. ARCHITECTURE:336 and FEATURES:62-65 put weights first, and that order is used.
- **Video:** runs in parallel with branding, after the shell. It must come before the front/content pages phase, because D7 needs it.
- **Header work:** waits for the review base to settle (PITFALLS.md:257).

**Gate before the roadmap:**
- The operator scopes the table and answers the open questions.
- `git fetch --unshallow` (PITFALLS.md:209).
- Record the base tips in STATE.md (PITFALLS.md:253).

| Phase | Name | Delivers | Avoids pitfalls |
|---|---|---|---|
| 217 | Theme derivation foundation | `deriveTheme`; colour utils in app-shared; shared colour-to-variable map; `staticSettings.colors` as inputs; `vite.instanceTheme.ts` on `deriveTheme`; `ensureColors` takes base-300; font-weight scale (todo 146) | 1, 2 |
| 218 | Header and Banner refactor | Static Banner; per-app `XTopBarActions`; header CSS variables; poster pair; L8, L9; `data-testid` stability inventory (header-style and banner todos, #765) | 3, 10, 11 |
| 219 | Runtime per-project branding | Schema additions; provider derive step; `ProjectTheme`; uploaded woff2 `@font-face`; favicon; `theme-color`; `perm-branding` dataset; SSR no-flash E2E; axe in both schemes. Opens with a spike | 1-4 |
| 220 | Video audit, then rework | Audit; aspect ratio from metadata; waiting loop with a reduced-motion poster; app-rendered captions (VTT and SRT); `play()`-rejection state; manual VoiceOver and iOS walk. Can run in parallel with 219 | 5, 6 |
| 221 | Front and content pages | Voter, Contestant and Admin front pages; `adminPoster`; L10; F9; hero images; content via `translationOverrides`; D7, D8, F8, L11; one container re-baseline | 2, 10 |
| 222 | Question weights | Settings and schema; separate `weightState`; `matchState` wiring; optional subgroup-weight flag (#827); `QuestionWeightInput`; auto-advance rule; L23; golden neutrality test | 8 |
| 223 | Live top results | `ResultsPreview` in `questions/+layout.svelte`; dedicated top-N derived value; one view-transition name on the container; reduced motion; accessible chip names; performance measurement; bounded analytics | 7 |
| 224 | Small ports and settings | D9, D10, D11, F4, L12, L7a and other items the operator scopes IN | 9 |
| 225 | Milestone close | Full E2E judged against the last full run with summed deltas; axe on the branded fixture; accessibility sign-off | 10 |

**Research flags by phase:**
- **219:** stylesheet layering, CSS order in Vite dev versus production, Supabase CORS for fonts, the `culori` decision.
- **220:** the audit is itself research (SRT, captions per locale, iOS Low Power Mode and fullscreen).
- **222:** what #827 means, and the rules for a weight of 0.
- **223:** measure performance before designing.
- **No flags:** 217, 218, 221, 224 and 225 follow standard patterns.

## Open Questions for the Operator

1. Scope the inventory table item by item:
   - ASK rows: L5, L7a, L12, D11, F4.
   - LATER rows: L3, L4.
   - Do kisam's share button, Open Graph tags or RTL join?
   - Confirm D12 and F7 go elsewhere.
2. Admin App branding editor: in scope, or deferred with only bulk import and dev-seed for now (ARCHITECTURE.md:164)?
3. Write-side validation: PITFALLS wants DB/RPC validation plus pgTAP (PITFALLS.md:24,306); ARCHITECTURE says no DB validator (ARCHITECTURE.md:12). Recommended: Zod in the app plus the existing RLS, with an RPC only if the Admin editor ships.
4. Font by URL: STACK suggests an optional `stylesheetUrl` (STACK.md:61); PITFALLS says never, for GDPR reasons (PITFALLS.md:94,271). Recommended: uploads only.
5. Collapse the font-weight scale to 400/700 before brand fonts ship (todo 146, ARCHITECTURE.md:150)?
6. Dark palette: explicit or derived (STACK.md:136)? Recommended: derived, with explicit overrides.
7. Move `settings.headerStyle` to `customization.theme.header`, with a one-release fallback (ARCHITECTURE.md:155)?
8. Content pages: structured blocks (FEATURES.md:20), or `translationOverrides` plus hero images (ARCHITECTURE.md:154)? Recommended: the lighter option, plus logo and video blocks where D7 and F9 need them.
9. Should category submatches honour weights (#827)? ARCHITECTURE proposes an `applyWeightsToSubgroups` flag (ARCHITECTURE.md:242). If they don't, the UI must say so (PITFALLS.md:187).
10. Weight 0:
    - Is it offered at all? Recommended: presets 0.5, 1 and 2 only.
    - Does it count toward `minimumAnswers` (PITFALLS.md:188)? If every weight is 0, every match comes out at 50% (STACK.md:92).
11. Auto-advance: tied to weights being on, or its own setting (FEATURES.md:220)?
12. Live results:
    - Confirm off by default.
    - At what answer count does the row appear?
    - Percentages, or ranks only?
    - Do the chips link to the results?
    - Which entity type is shown?
    - Is any analytics event allowed?
13. Waiting video:
    - Should it be a setting, given it changes the `autoPlay = true` default (ARCHITECTURE.md:220)?
    - Is a GIF or WebP fallback wanted?
14. Captions:
    - App-rendered with a user style menu, or native with `::cue` styling as the accepted fallback (PITFALLS.md:274)?
    - How is `.srt` handled?
    - Are captions required per locale?
    - Who owns the audio-description (WCAG 1.2.5) docs?
15. Which analytics events (L5) may enter `events.schema.ts` and the relay allowlist?
16. When is the restackable base `ship/preference-order-8-planning` stable enough to start Phase 218 (PITFALLS.md:245)?
17. Branded account mail through `account_access_mail_settings` needs a migration (ARCHITECTURE.md:163). Does it belong to the contestant workstream?

## Confidence and Gaps

| Area | Confidence | Notes |
|---|---|---|
| Stack | HIGH (repo), MEDIUM (browser) | MDN unreachable (STACK.md:5). Font CORS unverified (STACK.md:155). |
| Features | HIGH (inventory), MEDIUM (domain) | The negative claim about other VAAs showing live results is LOW (FEATURES.md:29). |
| Architecture | HIGH (integration), MEDIUM (SSR CSS order) | The phase 219 spike settles the CSS order (ARCHITECTURE.md:363). |
| Pitfalls | HIGH (code), MEDIUM (media/standards), LOW (VAA bias) | How EN 301 549 7.1.4 is interpreted varies (PITFALLS.md:6). |

**Gaps:**
- **Layering conflict:** STACK says an unlayered `:root` is enough (STACK.md:44-48); ARCHITECTURE says to raise specificity with `:root:root` (ARCHITECTURE.md:174). The phase 219 spike decides.
- **SRT:** the native `<track>` accepts only VTT. The phase 220 audit decides on conversion.
- **L18:** upstream status confirmed from tests only.
- **Matching cost:** must be measured (ARCHITECTURE.md:255).
- **Restacks:** each one invalidates the comparison with the last full run (PITFALLS.md:250).
- **Shallow clone:** merge-bases with the deploy branches are unreliable until `git fetch --unshallow` runs (PITFALLS.md:204).
