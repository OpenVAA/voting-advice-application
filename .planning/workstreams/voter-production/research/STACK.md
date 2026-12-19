# Stack Research

**Domain:** OpenVAA v2.20, Voter App production readiness (per-project branding, video player, live results, question weights)
**Researched:** 2026-12-12
**Confidence:** HIGH for the repo-internal findings (read from code). MEDIUM for browser support (web search only; MDN could not be reached from this session).

## Bottom Line

**No new runtime dependency is needed for v2.20.** Every new capability is covered by one of three things: the platform (CSS custom properties, `color-mix()`, `oklch()`, the `TextTrack` API, `HTMLVideoElement.videoWidth/videoHeight`, `@font-face`), the existing in-house colour toolkit (`apps/frontend/src/lib/utils/color/`), or `@openvaa/matching`, which already supports question weights. The one dependency worth discussing is `culori@4.0.2`. It is a fallback only, for the case where in-house OKLCH gamut mapping proves harder than expected (see Alternatives).

The four deployment branches add no voter-feature library. Their `frontend/package.json` dependencies are the same old-base set (Capacitor, sveltekit-i18n, flat-cache, plus `ai` on DUF 2026), and none of it is needed here.

## Recommended Stack

### Core Technologies (already installed; versions verified in `node_modules` / npm)

| Technology | Installed | Latest | Purpose in v2.20 | Why |
|---|---|---|---|---|
| daisyUI | 5.8.2 (catalog `^5.8.2`) | 5.8.3 | Theme variables (`--color-primary`, …) overridden at runtime per project | daisyUI 5 components read every colour through `var(--color-*)`, and they already derive hover and active shades with `color-mix(in oklab, …)` (verified in `node_modules/daisyui/components/button.css`). Overriding the base variables is therefore enough: no shade has to be precomputed for daisyUI's own states. |
| Tailwind CSS | 4.3.3 | 4.3.5 | Utilities (`bg-primary`, `text-primary`) resolve to `var(--color-primary)` | `app.css` uses `@theme` (not `@theme inline`), so utilities keep the `var()` reference and pick up runtime overrides. **Do not switch anything to `@theme inline`**, which bakes the literal value in. |
| Svelte / SvelteKit | 5.57.1 / 3.4.0 | 5.60.2 / 3.5.2 | SSR of a per-project `<style>` block in `<svelte:head>`; `animate:flip` for the live-results list | Built-in. The root universal load already fetches `appCustomization` (`apps/frontend/src/routes/+layout.ts:30`), so the branding values are present at SSR and there is no flash of unbranded content. |
| `@openvaa/matching` | workspace | n/a | Question weights | Already supported end to end; see the section on question weights below. |

### Supporting Code (in-house; extend, do not replace)

| Module | Location | Use in v2.20 |
|---|---|---|
| `adjustContrast`, `luminance`, `setLuminance` | `apps/frontend/src/lib/utils/color/adjustContrast.ts`, `luminance.ts` | WCAG 2.x contrast enforcement for derived `*-content` colours and for brand colours on `base-100/200/300`. It already targets 4.55:1 by default. |
| `ensureColors` | `apps/frontend/src/lib/utils/color/ensureColors.ts:6-7` | **Must change.** It reads the background from `staticSettings.colors` as a module-level constant, so with per-project branding it has to take the project's resolved `base-300` as an argument. |
| `PreviewColorContrast.svelte` | `apps/frontend/src/lib/utils/color/` | Reuse in the Admin App branding editor. |
| `HexColorSchema`, `FontNameSchema`, `ThemeColorsSchema` | `packages/app-shared/src/settings/staticSettings.schema.ts:27-45, 106-114` | Reuse them for the stored branding shape. `FontNameSchema` (`/^[A-Za-z0-9 _-]+$/`) is also what makes a font name safe to splice into a `<style>` block. |
| `StoredCustomizationSchema` | `packages/app-shared/src/data/schemas/storedCustomization.schema.ts:29-49` | Branding belongs here: it is `app_settings.customization` jsonb (`apps/supabase/supabase/schema/106-app-settings.sql:13`), already per project, already strict, already carrying `publisherLogo` and `poster`. |
| `instanceTheme` Vite plugin | `apps/frontend/vite.instanceTheme.ts:17-32`, wired at `apps/frontend/vite.config.ts:26` | **Keep it** as the build-time default layer. Database branding overrides it at runtime, so a project with no branding still gets the instance's colours and font. Its `THEME_DECLARATIONS` map (key to daisyUI variables, e.g. `primary` to `--color-primary` and `--color-success`) is the mapping the runtime writer must reproduce. Extract it to a shared module rather than duplicating it. |
| New: `oklch.ts` (about 60 lines) | `apps/frontend/src/lib/utils/color/` (or `@openvaa/app-shared` if the Admin App previews server-side) | sRGB to OKLab/OKLCH and back (Björn Ottosson's published matrices), plus a chroma-reduction gamut clamp. Used to derive `base-200` and `base-300` from `base-100`, dark-theme variants from light, and tints for the top bar. Unit-test it against known CSS reference values. |

## Feature-by-feature Stack Decisions

### 1. Runtime theming from database values

**Mechanism: one SSR `<style>` element in the root layout's `<svelte:head>`, unlayered, carrying concrete colour values.**

- The themes are defined at `apps/frontend/src/app.css:10-67` via `@plugin 'daisyui/theme'`. daisyUI emits them into `@layer base` (`node_modules/daisyui/theme/index.js`, which uses `addBase`). The light theme gets `:where(:root)` (specificity 0) and the dark theme gets `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }` (specificity 0,2,0). The app sets no `data-theme` anywhere (`app.html` has none), so dark mode is driven purely by the media query.
- An **unlayered** rule beats any layered rule whatever its specificity. So emit:
  ```css
  :root { --color-primary: …; --line-color: …; }
  @media (prefers-color-scheme: dark) { :root { --color-primary: …; } }
  ```
  Both blocks must be emitted, and the dark one must come last. A light-only override would also win in dark mode, because the unlayered `:root` beats the layered dark rule.
- Values are **computed in TypeScript on the server (SSR) and written as literals** (hex or `oklch(L C H)`). Do not have CSS derive them with relative colour syntax. There are two reasons:
  1. Contrast has to be *guaranteed* (WCAG 2.1 AA is a milestone constraint), and only TS can check it with `adjustContrast`. CSS `contrast-color()` picks only black or white, and its Chrome and Firefox support is contested between sources (LOW confidence).
  2. Relative colour syntax `oklch(from var(--x) l c h)` is only Baseline "newly available" (2024-09: Firefox 128, Safari 18), and sources disagree on Safari 16.4 to 17. `oklch()` and `color-mix()` themselves are safe (Baseline 2023), so `color-mix()` may still be used for decorative, non-text tints, as daisyUI already does.
- Also update the `<meta name="theme-color">` tags (`apps/frontend/src/routes/+layout.svelte:244-245`), which read `staticSettings.colors` today.
- **Escaping:** the style text is built from schema-validated values only (hex regex, the `FontNameSchema` charset, storage URLs). Still strip `<` from the assembled string before `{@html}` in `<svelte:head>`, so a `</style>` can never close the element.
- No CSP exists today (`kit.config.js` and `hooks.server.ts` have none), so an inline `<style>` needs no nonce. If a CSP is added later, `style-src` must allow it.

### 2. Fonts loaded from per-project settings

**Mechanism: upload `woff2` files to the existing `public-assets` storage bucket and emit `@font-face` rules in the same SSR `<style>`, plus `<link rel="preload" as="font" type="font/woff2" crossorigin>` for the regular weight.**

- Today the font is a single stylesheet URL from static settings (`+layout.svelte:238-249`; `staticSettings.font = { name, url: '/fonts/inter.css', style }`), and Inter is self-hosted under `apps/frontend/static/fonts/`. v2.15 self-hosted Inter precisely to remove `fonts.googleapis.com` egress, which also carries the GDPR issue with third-party font hosts. Per-project fonts should keep that property.
- Stored shape suggestion: `font: { family: FontName, style: 'sans' | 'serif', faces: [{ weight: 400 | 700, style: 'normal' | 'italic', path: StoragePath }] }`, plus an optional `stylesheetUrl` escape hatch for operators who accept third-party hosting. The two weights match `--font-weight-normal` and `--font-weight-bold` in `app.css`.
- Override `--font-base` at runtime with the family plus the existing fallback list. The sans and serif fallback strings are already in `vite.instanceTheme.ts` (`SERIF_FALLBACK`); reuse them.
- Fonts fetched cross-origin require CORS. Supabase Storage public objects are served with permissive CORS (MEDIUM confidence; verify with the local stack in the phase). The `crossorigin` attribute on the preload is mandatory, or the font is downloaded twice.
- Use `font-display: swap`, as the existing `inter.css` does.
- The `FontFace` JS API is not needed, because SSR-emitted `@font-face` is simpler and works before hydration. **Do not add `@fontsource/*`**: those are build-time packages and cannot serve per-project fonts.

### 3. Captions: parsing and rendering

**Recommendation: build, using the browser's own WebVTT parser. Add no library.**

- `Video.svelte` already loads the captions through a `<track kind="captions">` (`apps/frontend/src/lib/components/video/Video.svelte:132-137`), already reads `video.textTracks[0].cues` for cue-skipping and transcript building (`:585-590`, `:595-625`, `:486-492`), and sets `crossorigin="anonymous"` (`:119`). The parsed cues are already in hand.
- For app-rendered captions:
  1. Keep the track at `mode = 'hidden'`. Cues still load and `activeCues` still updates, but nothing is painted.
  2. Listen for `cuechange` on the track and copy `activeCues` into `$state`.
  3. Render an overlay `<div>` positioned above the control bar with the brand font and a high-contrast background (it can then match the WCAG text-contrast rules that `::cue` styling cannot reliably reach).
  4. Render the text through `VTTCue.getCueAsHTML()` (a `DocumentFragment`), or via `textContent` with line breaks. **Never `{@html cue.text}`**: VTT text is author content and may contain markup.
- This **deletes** the WebKit pseudo-element hacks (`::cue`, `::-webkit-media-text-track-display`, `::-webkit-media-text-track-container` at `Video.svelte:288-300`) and the Chrome duplicate-render workaround (`:533-536`, `:572`). `toggleCaptions` (`:451-457`) becomes a plain `$state` toggle and stops flipping `track.mode`.
- **Caveat:** in iOS native fullscreen only native caption rendering shows. The player has no fullscreen control and uses `playsinline`, so this does not bite today. Keep it that way, or fall back to `mode = 'showing'` on `webkitbeginfullscreen`.

### 4. Video aspect ratio, and the looping "waiting" video

- **Aspect ratio:** keep `aspectRatio` (`packages/app-shared/src/data/customData.type.ts:235`) as a *pre-load hint* to avoid layout shift. On `loadedmetadata`, set the ratio from `video.videoWidth / video.videoHeight` (guarding against 0). The container already sizes from a CSS variable (`Video.svelte:76-81`, `aspect-[var(--video-aspectRatio)]` plus max-height and min-width clamps), so only the variable's source changes. Make the stored `aspectRatio` optional. The prop default is `1` (`:121`).
- **Waiting video:** add a second `<video muted loop playsinline autoplay preload="auto" aria-hidden="true">` layered under the controls until the user presses play. Muted inline autoplay is allowed by every browser's autoplay policy. Add a reduced-motion guard (`prefers-reduced-motion: reduce`), which shows the poster instead; that serves WCAG 2.2.2, Pause, Stop, Hide. Add the waiting video's URL(s) to `VideoContent` as an optional field.
- **Do not adopt a player library** (Vidstack `1.15.7`, Video.js, Plyr). The component's custom controls, transcript mode, cue-skipping and tracking events (`onTrack`) would all have to be re-expressed, and Vidstack's Svelte story runs through web components. The audit should confirm this, but the audit's scope is a 916-line component, not a library choice.

### 5. Question weights and live top results

- **`@openvaa/matching` already supports question weights. No package change is needed.**
  - `MatchingOptions.questionWeights?: Record<Id, number>` (`packages/matching/src/algorithms/matchingAlgorithm.type.ts:29-33`) feeds `projectToNormalizedSpace` (`matchingAlgorithm.ts:71, 131-140`). That calls `MatchingSpace.fromQuestions` (`space/matchingSpace.ts:50-63`; a missing weight defaults to 1), and the weights apply per dimension, split across subdimensions, in `distance/metric.ts:223-242`.
  - The Luxembourg branch's `packages/matching` weight code is identical to the current one (`origin/deploy-luxemburg-vaa-2025:packages/matching/src/algorithms/matchingAlgorithm.ts:73,133-142`). Its port is frontend-only: `QuestionWeightInput.svelte`, `utils/matching/weights.ts` (presets `none` and `half-normal-double` = `{half: 0.5, normal: 1, double: 2}`), the weight stored on the voter answer, `parseVoterAnswers` splitting answers from weights, and an `appSettings.matching.questionWeights` setting.
  - **Integration point:** `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts:129-134` passes `options: { questionGroups }` only. Add `questionWeights` there.
  - **Semantics to carry into requirements:** weights are *not* applied to category submatches (documented at `matchingAlgorithm.type.ts:26, 31`). If every answered question has weight 0, `measure` returns `COORDINATE.Extent / 2`, so every match is 50% (`metric.ts:246`). The UI must therefore not offer 0, or must guard against "all zero".
- **Live top results** need no stack addition. They reuse `matchState` and its `algorithm.match`. Note that `match()` throws when the voter has no matchable answer yet (`matchingAlgorithm.ts:67`), so the live panel must gate on at least one answer. Use Svelte's built-in `animate:flip` for reordering. **Do not** reuse the document View Transition here, because a live panel inside the question flow is exactly where the CLAUDE.md "no named transitions while a modal is open" invariant is easy to break.

## Installation

```bash
# Nothing to install for v2.20.
# Optional, only if in-house OKLCH gamut mapping proves insufficient (decide in the branding phase):
# yarn workspace @openvaa/frontend add culori@^4.0.2 && yarn workspace @openvaa/frontend add -D @types/culori
```

Routine catalog bumps that are available but not required: daisyUI 5.8.3, tailwindcss and `@tailwindcss/vite` 4.3.5, svelte 5.60.2, `@sveltejs/kit` 3.5.2. Bump them separately from feature work, if at all.

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|---|---|---|
| In-house `oklch.ts` plus the existing `adjustContrast` | `culori@4.0.2` (tree-shakable `culori/fn`, about 10 kB for oklch, conversion and gamut mapping) | Only if shade derivation needs CSS Color 4 gamut mapping (`toGamut`) and the simple chroma-clamp produces visibly wrong shades for saturated brand colours. |
| In-house | `colorjs.io@0.7.1` | Never here: still 0.x and much heavier. |
| WCAG 2.x contrast (the in-house `luminance`) | `apca-w3@0.1.9` | Not for AA compliance, which is defined by the WCAG 2.x ratio. APCA is not normative. |
| Native `TextTrack` parser | `media-captions@0.0.18` (Vidstack's parser; last published 2024-07) | If captions must be fetched and parsed *without* a `<video>` element, e.g. an Admin App caption validator. Even then, try `new VTTCue`/`<track>` in a detached video first. |
| Native `TextTrack` parser | `webvtt-parser@2.2.0`, `vtt.js@0.13.0` | Never: both are unmaintained since 2022. |
| SSR `@font-face` from storage | `FontFace` JS API | Only for an Admin App live font preview before saving. |
| Second muted `<video loop>` | GIF or animated WebP "waiting" loop | If operators cannot produce video. That costs more bytes, so prefer video. |

## What NOT to Use

| Avoid | Why | Use Instead |
|---|---|---|
| CSS relative colour syntax (`oklch(from …)`) for anything contrast-relevant | Baseline only since late 2024, with contested Safari 16.4-17 support, and it cannot verify contrast | Shades computed in TypeScript and emitted as literals |
| `contrast-color()` | Picks only black or white, and support is contested between sources | `adjustContrast` in TypeScript |
| `@theme inline` for brand colours | Inlines the literal, so runtime overrides stop reaching utilities | Plain `@theme` and daisyUI theme variables (current setup) |
| Setting `data-theme` on `<html>` to switch branding | The app's dark mode is media-query driven and keyed on `:root:not([data-theme])`, so any `data-theme` attribute disables the automatic dark theme | Unlayered `:root` plus a `@media (prefers-color-scheme: dark)` override |
| Inline `style=` on `<html>` for colours | Cannot express the dark-mode media query | An SSR `<style>` element |
| Google Fonts or other third-party font URLs as the default path | Reintroduces the egress v2.15 removed, plus a GDPR exposure | `woff2` in `public-assets` with `@font-face` |
| `@fontsource/*` for per-project fonts | Build-time only | Storage-hosted `woff2` |
| Vidstack, Video.js or Plyr | A rewrite of a working, tracked, accessible custom player | Extend `Video.svelte` |
| `{@html cue.text}` | Author-supplied VTT markup reaches the DOM | `getCueAsHTML()` or `textContent` |
| Any change to `@openvaa/matching` for weights | Already supported | Pass `questionWeights` from `matchState` |

## Stack Patterns by Variant

**If a project has no branding row or field:** the build-time `instanceTheme` values in `app.css` apply, and no runtime `<style>` is emitted (or an empty one is).

**If a project sets only a light palette:** derive the dark palette in TypeScript (OKLCH lightness inversion, then `adjustContrast` against the dark `base-300`), mirroring what `ensureColors` already does for entity colours.

**If the Admin App needs a live preview:** apply the same generated CSS string to a scoped wrapper (`[data-brand-preview] { … }`) instead of `:root`, so the admin chrome keeps its own theme.

## Version Compatibility

| Package | Compatible With | Notes |
|---|---|---|
| daisyui 5.8.x | tailwindcss 4.3.x | Theme selectors verified in `node_modules/daisyui/theme/index.js` (installed 5.8.2). Re-check the selector shape when bumping daisyUI, because the runtime override relies on it being layered. |
| culori 4.0.2 (optional) | ESM, Node 24 | Ships ESM; types come from `@types/culori`. |

## Sources

- Repo, read directly (HIGH): `apps/frontend/src/app.css`, `apps/frontend/vite.instanceTheme.ts`, `apps/frontend/vite.config.ts`, `apps/frontend/src/routes/+layout.svelte`, `apps/frontend/src/routes/+layout.ts`, `apps/frontend/src/app.html`, `apps/frontend/src/lib/utils/color/*`, `apps/frontend/src/lib/components/video/Video.svelte`, `packages/app-shared/src/settings/staticSettings.ts`, `staticSettings.schema.ts`, `packages/app-shared/src/data/schemas/storedCustomization.schema.ts`, `packages/app-shared/src/data/customData.type.ts`, `packages/matching/src/**`, `apps/frontend/src/lib/contexts/voter/matchState.svelte.ts`, `node_modules/daisyui/theme/index.js`, `node_modules/daisyui/components/button.css`; the deployment branches via `git show` / `git grep` on `origin/deploy-luxemburg-vaa-2025`, `origin/deploy-duf-vaa-2025`, `origin/deploy-duf-vaa-2026`, `origin/feat-improvements-from-duf-vaa-2026`.
- npm registry, `npm view` on 2026-12-12 (HIGH): culori 4.0.2, colorjs.io 0.7.1, media-captions 0.0.18, webvtt-parser 2.2.0, vtt.js 0.13.0, vidstack 1.15.7, @fontsource/inter 5.3.2, apca-w3 0.1.9, daisyui 5.8.3, tailwindcss 4.3.5, svelte 5.60.2, @sveltejs/kit 3.5.2.
- Web search only, MEDIUM or LOW (MDN was unreachable from this session):
  - Relative colour support: [web-features explorer, relative-color](https://web-platform-dx.github.io/web-features-explorer/features/relative-color), [caniuse css-relative-colors](https://caniuse.com/css-relative-colors), [web.dev colour spaces](https://web.dev/blog/color-spaces-and-functions).
  - `contrast-color()`: [WebKit blog](https://webkit.org/blog/16929/contrast-color/), [caniuse](https://caniuse.com/mdn-css_types_color_contrast-color), [web-features](https://web-platform-dx.github.io/web-features-explorer/features/contrast-color/).
  - `TextTrack` hidden mode, `cuechange` and `activeCues`: [MDN TextTrack.mode](https://developer.mozilla.org/docs/Web/API/TextTrack/mode), [MDN cuechange](https://developer.mozilla.org/docs/Web/API/TextTrack/cuechange_event), [THEOplayer active cues guide](https://optiview.dolby.com/docs/theoplayer/how-to-guides/web/text-tracks/detect-active-text-track-cues/).
- Unverified (LOW): Supabase Storage CORS headers on public objects for cross-origin font loading. Verify against the local stack in the branding phase.

---
*Stack research for: OpenVAA v2.20 Voter App production readiness*
*Researched: 2026-12-12*
