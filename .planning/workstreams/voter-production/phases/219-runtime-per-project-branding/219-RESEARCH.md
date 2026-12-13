# Phase 219: Runtime Per-Project Branding - Research

**Researched:** 2026-12-13
**Domain:** SSR theming (SvelteKit 3 + Svelte 5 + Tailwind 4 / daisyUI 5), Supabase Storage assets, app-side validation, dev-seed and Playwright perm datasets
**Confidence:** HIGH for the stylesheet order, the cascade layers, the local CORS and the woff2 metrics (each was measured or read from the source in this session). MEDIUM for hosted CORS and the `ensureColors` threading. LOW for nothing that blocks planning.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Validation (BRAND-04)
- **D-01:** Validation lives in the app. The strict `StoredCustomizationSchema` gains a `theme` member (the 217 input shape: per-scheme inputs, optional `tint`, `overrides`) plus a `font` member and the image members. Every app write path (bulk import, dev-seed, and the Phase 220 editor) runs Zod plus the `deriveTheme` contrast check and refuses on failure, naming the pair. The existing RLS stays. **No DB-side validator and no migration.**
- **D-02:** On read, a theme that fails the schema or the contrast check is ignored: the provider drops `theme`, logs it, and the build-time static theme applies. The rest of the customization still loads.

#### Fonts (BRAND-02)
- **D-03:** Two ways in:
  - (a) **woff2 uploads** to the `public-assets` bucket under the project prefix. The app generates the `@font-face` rules, a preload of the regular weight and a size-matched fallback (`size-adjust` and related metrics).
  - (b) **an https stylesheet URL**, which the project opts into explicitly. It is linked from `<svelte:head>`, and the docs say that it loads from a third-party host (GDPR) and that uploads are the privacy-preserving default.
  - A customization gives one or the other, never both, and the schema enforces it.
  - **Roadmap SC2 and BRAND-02 were amended:** "no third-party request" holds for uploads, and a URL is a documented opt-in.
- **D-04:** An upload needs weights 400 and 700; italics are optional. A single variable woff2 covering 400-700 is also accepted. The schema rejects an upload set without both weights (unless it is variable). This matches the 400/700 scale settled in Phase 217.

#### Logos, favicon, posters (BRAND-03)
- **D-05:** Dark variants are optional. Without one, the light asset is used in both schemes. Where a pair exists, the choice is made in CSS or `<picture media="(prefers-color-scheme: dark)">`, never from `darkMode.current`.
- **D-06:** The header carries no image or per-scheme colour (Phase 218 D-04/D-06). Its background follows the palette through its named base shade, so this phase adds no header branding beyond the palette. ARCHITECTURE's `customization.theme.header` is superseded.

#### Carried in
- `theme-color` meta from the resolved base-300 per scheme. `ensureColors` takes the project's resolved base-300 (deferred from 217).
- `ResolvedTheme` stays plain serialisable data. The theme is emitted from the root layout `<svelte:head>` (ARCHITECTURE's choice); the spike confirms the selector specificity.
- The branded E2E dataset (BRAND-07) uses a non-default brand with both logo variants, an uploaded font and a dark scheme. axe is run in light and dark, and the default-brand baselines are unchanged.

### Claude's Discretion
- The spike design, the `culori` decision (default: none), the fallback-metric computation, and the exact schema member names.

### Folded Todos
- `.planning/todos/pending/2026-11-28-runtime-theme-colors-and-font.md` (#844): resolved by this phase.

### Deferred Ideas (OUT OF SCOPE)
None new.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BRAND-01 | Per-project colours on the first SSR paint in both schemes; header and `theme-color` follow; a JS-disabled E2E proves no flash | §Pattern 1 (ProjectTheme, `:root:root` selectors, `{@html}` style), §Pattern 3 (provider derive step), §Code Examples 1-2, the spike's Q1/Q2, the JS-disabled probe (measured: `page.evaluate` works with JS off) |
| BRAND-02 | woff2 uploads with `@font-face`, preload and a size-matched fallback, no third-party request; https stylesheet URL as an opt-in | §Pattern 4 (font schema and emission), §Pattern 5 (in-house woff2 metrics reader, prototype verified on Inter), the local CORS measurement, the spike's Q3/Q5 |
| BRAND-03 | Light/dark logo, favicon and posters, chosen by CSS or `<picture>` | §Pattern 6 (`AppLogo` to `<picture>`, favicon moved out of `app.html`, `contestantPoster` dark variant), existing `PosterImage` from 218 |
| BRAND-04 | Refused on write, ignored on read, static theme fallback | §Pattern 2 (`validateStoredCustomization` shared validator), §Pattern 3 (read-side drop and log), `parseWithPartialPreserve` already drops failing top-level members |
| BRAND-07 | Branded E2E dataset; axe clean light and dark; default baselines unchanged | §Pattern 7 (`perm-branding` triad, dev-seed customization pass, isolation by `afterAll` restore and the `e2e/base` empty customization), Validation Architecture |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E Hard Rule:** a failing or "did not run" E2E test blocks the plan. No flaky exemptions. Within the phase, use targeted `--project` runs: each new or rewritten test red first, then green, plus one targeted green run per affected project after the plan's last code commit. Record project test-count deltas and title pins against the last full run on the base branch when execution starts (`221-full`, expected 1041, if Phase 221 has closed; otherwise `218-full`, 1027/1027, 138 projects). The phase's final plan makes one full-suite run.
- **E2E wrapper:** `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch [--project <p>]`. Run `openvaa-stack-up` first in a cloud session. Exit 8 plus `VOID-host-suspend.txt` means a void run: rerun it under a new run dir.
- **Visual baselines** are produced and checked only in the container: `tests/scripts/visual-container.sh --run-dir ...`.
- **WCAG 2.1 AA** is a hard constraint. Every user-facing string, alt text included, must be localised.
- **TypeScript strictly**, no `any`. TSDoc on exported symbols.
- **Comment hygiene:** no historical narrative, no `.planning/` paths, plan numbers or `D-NN` ids in code comments. The only allowed form is `see phase N`.
- **Context Destructuring Rule:** never destructure a reactive accessor. Read `appCtx.appCustomization.current.theme` inside the tracking scope.
- **Svelte warning acceptance:** use the format `// svelte-warning: accepted — <reason>`, and only as a fallback.
- **New package workspaces** follow the `@openvaa/core` shape. None is needed here.
- **Schema change:** one appended migration (00027), superseding D-01's "no migration" for this change only: it extends `get_public_app_settings` to return the branding subset (theme, font, favicon, publisherLogo, publisherName) for the pre-launch entry screens, per 219-CONTEXT.md "Decisions after research". It needs a pgTAP test, `yarn db:types` and `yarn db:lint:sql` (plan 03).
- **Code review checklist:** `.agents/code-review-checklist.md`.
- **Never commit** `.env` or keys.
- `app-shared` is **ESM-only**, and anything that runs in the browser must not import `node:*`. The woff2 reader is Node-only (see Pattern 5).

## Summary

The pipeline already exists: `routes/+layout.ts` awaits `getAppCustomization` before everything else, and `appContext` folds the result into its `$state` synchronously, so anything derived inside `SupabaseDataProvider._getAppCustomization` is present on the SSR paint. Phase 217 shipped `deriveTheme` (0.34 ms per call, measured, so no cache is needed), `THEME_VARIABLES`, `ThemeInputSchema`, `checkThemeContrast` and an in-house OKLCH module. The runtime work is therefore: (1) extend `StoredCustomizationSchema` with `theme`, `font` and `favicon`; (2) derive and resolve in the provider, dropping and logging a failing theme; (3) add one `ProjectTheme` component in the root `<svelte:head>`; (4) move the logo, favicon and `theme-color` choices to CSS or `<picture>`; (5) add a dev-seed customization pass and a `perm-branding` E2E triad.

**The cascade question is settled by reading the source.** In SvelteKit 3.4.0, `Head.build()` (`node_modules/@sveltejs/kit/src/runtime/server/page/render.js:672-680`) emits the component `<svelte:head>` output **before** the inlined `<style>` tags and the `<link rel=stylesheet>` of `app.css`. So the runtime `<style>` always precedes `app.css` in document order, in production SSR and in dev SSR alike. The built CSS (`build/client/_app/immutable/assets/0.*.css`) puts the daisyUI `--color-*` blocks in `@layer base`, `--font-base` in `@layer theme`, and the custom `--line-color`, `--progress-color` and `--progress-label-color` **unlayered**, at the end of the file, under `:root,[data-theme=light]` (0,1,0) and `@media dark { :root:not([data-theme]) }` (0,2,0). Any unlayered runtime rule beats the layered `--color-*` and `--font-base`. Only the three custom variables need specificity: the runtime light rule must be `:root:root` (0,2,0) and the dark rule `:root:root:not([data-theme])` (0,3,0). A plain `:root` would lose to `app.css` for those three variables, because `app.css` comes later. A Playwright probe confirmed that `:root:root` beats a layered rule and that the born-dark media rule applies with JS disabled.

**Two traps were found by measurement.** First, Svelte 5.57 compiles `<svelte:head><style>{css}</style></svelte:head>` to the literal text `{css}`, with no warning: the expression is not interpolated. The style must be emitted with `{@html}`. Second, a font's OS/2 `xAvgCharWidth` (Inter: 1250/2048) is far from the frequency-weighted average width that size-adjust needs (capsize's `xWidthAvg` for Inter is 978). Using `xAvgCharWidth` would compute `size-adjust` about 28% too large. Local Supabase Storage serves public objects with `Access-Control-Allow-Origin: *`, measured on a font probe, so `@font-face` from storage works cross-origin with `crossorigin` on the preload. Hosted CORS is unverified and belongs in the spike. `culori` is not needed: `deriveTheme` handled fully saturated inputs, deriving the dark scheme or rejecting the input with the failing pair named.

**Primary recommendation:** Emit one SSR `<style>` from the root layout's `<svelte:head>` via `{@html}`, with `:root:root` for the light scheme and `@media (prefers-color-scheme: dark) { :root:root:not([data-theme]) }` for the dark scheme. Feed it from a provider-side `deriveTheme` whose failure drops only `theme`. Validate on write through one shared `validateStoredCustomization` in app-shared, and compute the fallback-font metrics at write time with an in-house Node-only woff2 reader that uses `node:zlib`. Add no new dependency.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Stored branding shape and validation | Shared (`@openvaa/app-shared` schema + validator) | — | One validator for dev-seed (Node), the provider (SSR and browser) and the Phase 220 editor (server action) |
| Theme derivation | Shared (`deriveTheme`, pure) | Frontend Server (SSR, runs in the provider) | Plain-data output, runs in universal load on both sides |
| Reading and resolving customization | Frontend universal load (`+layout.ts` → `SupabaseDataProvider`) | Database (RLS `anon_select_app_settings`) | Already awaited first; folded synchronously into AppContext |
| Theme, font and `theme-color` emission | Frontend Server (SSR `<svelte:head>` in root `+layout.svelte`) | Browser (hydration only, no JS colour work) | First paint must be correct with JS off |
| Light/dark asset choice | Browser CSS / `<picture>` media | — | Never `darkMode.current` (SSR has it `false`) |
| Asset storage (fonts, logos, favicon) | Storage (`public-assets`, `<project>/project/branding/<uuid>.<ext>`) | Database (`storage_path_can` project arm: `project.edit_app_settings`) | Existing bucket and policies; public download bypasses RLS |
| Font metric extraction | Node tooling (dev-seed writer now, Phase 220 server action later) | — | Needs brotli (`node:zlib`); stored with the customization, so the browser never parses fonts |
| Entity colour contrast (`ensureColors`) | Frontend universal loads | Shared (`adjustContrast`) | Needs the project's base-300; see Pitfall 6 |
| Branded E2E dataset | dev-seed template + Playwright perm triad | Storage (seed uploads) | Isolated from `e2e/base` so the default baselines stay put |

## Standard Stack

### Core (all already installed, no new dependency)
| Library | Version (installed, verified) | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@sveltejs/kit` | 3.4.0 | SSR, `<svelte:head>`, universal load | Head order verified in `render.js` [VERIFIED: node_modules source] |
| `svelte` | 5.57.1 | `{@html}` in `<svelte:head>` | Compile output checked: `{@html}` emits, while a nested `<style>{x}</style>` emits literal text [VERIFIED: svelte/compiler run] |
| `daisyui` | 5.8.2 | Theme variables in `@layer base` | Selector shapes read from the built CSS [VERIFIED: build output] |
| `tailwindcss` | 4.3.3 | `@theme` (not `inline`), so utilities read `var(--color-*)` | STACK.md; `--font-base` sits in `@layer theme` [VERIFIED: build output] |
| `zod` | 4.3.6 | `StoredCustomizationSchema` additions | Existing strict-schema convention |
| `@openvaa/app-shared` theme module | workspace | `deriveTheme`, `ThemeInputSchema`, `HexColorSchema`, `THEME_VARIABLES`, `themeDeclarations`, `checkThemeContrast`, `ThemeContrastError` | Shipped in 217 [VERIFIED: codebase] |
| `node:zlib` `brotliDecompressSync` | Node 24 | woff2 table extraction for metrics | Prototype read Inter's head/hhea/OS/2 correctly (UPM 2048, asc 1984, desc -494) [VERIFIED: run in session] |
| `@playwright/test` + `@axe-core/playwright` | repo versions | JS-off SSR assertions, axe light/dark | Existing `assertAxeScan` and `assertDarkThemeApplied` in `tests/tests/utils/axeScan.ts` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| In-house woff2 metrics reader | `@capsizecss/unpack` 4.0.1 (dep `fontkitten` 1.0.3) | Its only dependency is `tiny-inflate` (zlib, WOFF1), and its README says nothing about WOFF2, so it probably cannot read woff2 [ASSUMED]. It would also add a dependency to dev-seed and later the frontend server. Rejected. |
| In-house reader | `fontkit` 3.0.0 | Reads woff2 (deps `brotli`, `fflate`, …), but it is heavy and has six transitive dependencies. Only worth it if the spike finds the in-house reader wrong. |
| In-house OKLCH (217) | `culori` 4.0.2 | Not needed: saturated inputs either derive or are rejected with the pair named (measured). **Decision: none.** |
| `{@html '<style>…'}` in `<svelte:head>` | `transformPageChunk` injection in `hooks.server.ts` | Needs a second DB read path and a cache. Rejected (ARCHITECTURE). |
| `:root:root` specificity | Wrapping `app.css`'s custom variables in `@layer base` | Would also work, but it changes 217's byte-identity test and the instance-theme plugin. Specificity is local to the new code. |

**Installation:** none.

## Package Legitimacy Audit

This phase installs **no** external package. The rejected alternatives were looked up with `npm view` only: `@capsizecss/unpack` 4.0.1 (created 2021, seek-oss/capsize), `fontkitten` 1.0.3 (created 2025-10-28, delucis/fontkitten), `fontkit` 3.0.0 (foliojs), `culori` 4.0.2. slopcheck was not available in this environment (its install was not permitted), so had any of them been adopted it would have been `[ASSUMED]` and gated behind `checkpoint:human-verify`. `@capsizecss/metrics` 4.5.0 was downloaded with `npm pack` into the scratchpad to read reference metric values only. It must not be added as a dependency.

| Package | Registry | Age | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-------------|-----------|-------------|
| (none installed) | — | — | — | n/a | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
WRITE SIDE (Phase 219: dev-seed only; Phase 220 editor reuses the same validator)
 template.customization (asset refs: local files)
        │
        ▼
 dev-seed Writer "customization pass"
   ├─ upload each asset → public-assets/<project>/project/branding/<uuid>.<ext>
   │     (contentType set, cacheControl '31536000, immutable')
   ├─ fonts: readWoff2Metrics(bytes) → {unitsPerEm, ascent, descent, lineGap, xWidthAvg, weight|wghtRange}
   ├─ validateStoredCustomization(stored) ── Zod strict + deriveTheme contrast + font rules
   │        └─ fail → throw naming scheme/pair/ratio; NOTHING written
   └─ UPDATE app_settings SET customization = <whole object> (replace, not merge)

READ SIDE (every SSR request; again in browser on hydration)
 hooks.server.ts (unchanged) → root +layout.server.ts (cookies) → root +layout.ts
        │  await dataProvider.getAppCustomization()   ← FIRST, before Promise.all
        ▼
 SupabaseDataProvider._getAppCustomization
   ├─ scopedFrom('app_settings').select('customization')   (anon: only if project open for voters)
   ├─ parseStoredCustomization → parseWithPartialPreserve (bad top-level member dropped + logged)
   ├─ theme: try deriveTheme(stored.theme) catch ThemeContrastError → drop + log (D-02)
   ├─ font: build ResolvedFont {family, style, faces[{url, weight, italic}], fallback overrides} | {stylesheetUrl}
   └─ images: parseStoredImage(publisherLogo|poster|contestantPoster|favicon)
        │  AppCustomization (plain data)
        ▼
 appContext.svelte.ts  (synchronous $state init, SSR-correct)
        │
        ▼
 root +layout.svelte <svelte:head>
   ├─ <ProjectTheme theme font />  ── {@html '<style id="project-theme">…</style>'}
   │     :root:root{--color-*…;--line-color…;--font-base…}
   │     @media (prefers-color-scheme:dark){:root:root:not([data-theme]){…}}
   │     [data-theme=dark]:root{…}   @font-face{…}  @font-face{fallback size-adjust…}
   ├─ <link rel=preload as=font type=font/woff2 crossorigin> (400 normal)  | <link rel=stylesheet href=https…> (opt-in)
   ├─ <meta name=theme-color media=light|dark content=resolved base-300 | STATIC_THEME>
   └─ <link rel=icon …> (project favicon, optional dark media variant | static favicon.png)
        │  (then SvelteKit appends app.css <style>/<link> AFTER the head content)
        ▼
 Browser first paint: layered daisyUI vars lose to the unlayered runtime rule; the custom vars lose on specificity
 Header (bg-base-*), AppLogo <picture>, PosterImage <picture>: CSS/media only
```

### Recommended file layout
```
packages/app-shared/src/
├── data/schemas/storedCustomization.schema.ts   # + theme, font, favicon members (strict at every level)
├── data/schemas/storedFont.schema.ts            # NEW: upload | stylesheet discriminated union, path regex, metrics
├── settings/theme/validateCustomization.ts      # NEW: Zod + deriveTheme + font rules; returns result or throws naming the failure
└── settings/theme/fontFallback.ts               # NEW: pure override math + fallback constants (Arial-/Times-class)
packages/dev-seed/src/
├── fonts/readWoff2Metrics.ts                    # NEW, Node-only (node:zlib); NOT exported to app-shared
├── assets/branding/                             # NEW: logo.svg, logo-dark.svg, favicon.png, poster(s), font woff2 + licence
├── writer.ts                                    # + customization pass (upload → metrics → validate → replace)
└── templates/e2e/perm/perm-branding.ts          # NEW
apps/frontend/src/
├── lib/dynamic-components/projectTheme/ProjectTheme.svelte   # NEW (or lib/layouts/main/)
├── lib/utils/color/projectThemeCss.ts           # NEW: pure CSS-string builder (unit-testable, no Svelte)
├── lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts  # derive + resolve
├── lib/contexts/app/appCustomization.type.ts    # + theme?: ResolvedTheme, font?: ResolvedFont, favicon?: Image
├── lib/dynamic-components/appLogo/AppLogo.svelte # → <picture>, no darkMode
├── routes/+layout.svelte                        # mount ProjectTheme; theme-color; favicon; font link logic
└── app.html, error.html                         # favicon link moves out of app.html (error.html keeps static)
tests/tests/
├── setup/perm/perm-branding.{setup,teardown}.ts
└── specs/perm/perm-branding.spec.ts             # JS-off SSR, network, logo/favicon/poster, axe light+dark
```

### Pattern 1: ProjectTheme emits one SSR `<style>` via `{@html}`
**What:** A pure function `projectThemeCss(theme, font)` returns the CSS text. The component renders it in `<svelte:head>` with `{@html}` and renders nothing when there is neither a theme nor a font.
**Selectors (settled by source reading, confirmed by the spike):**
- Light: `:root:root { …all 23 THEME_VARIABLES…; --font-base: … }` (0,2,0). It beats layered daisyUI `:where(:root),[data-theme=light]` and the Tailwind `@layer theme :root,:host`, and ties with and then wins against nothing problematic. It beats `app.css`'s unlayered `:root,[data-theme='light']` (0,1,0) even though it comes earlier in document order.
- Dark: `@media (prefers-color-scheme: dark) { :root:root:not([data-theme]) { … } }` (0,3,0). It beats `app.css`'s `:root:not([data-theme])` (0,2,0) and the runtime light rule.
- Parity with `[data-theme='dark']` (nothing sets it today): `[data-theme='dark']:root { … }` (0,2,0), placed after the light rule.
- Emit **both** schemes whenever a theme exists (a `ResolvedTheme` always has both). A light-only override would also win in dark mode.
**Escaping:** every value comes from `HexColorSchema` (`^#[0-9a-fA-F]{6}$`), from `FontNameSchema` (`^[A-Za-z0-9 _-]+$`), or from storage URLs built from a strict path regex. As a guard, the builder throws if the assembled string contains `<` (so `</style>` can never close the element). Build `url("…")` only from validated paths.

### Pattern 2: One shared write-side validator (BRAND-04 refuse on write)
`validateStoredCustomization(value: unknown): StoredCustomization` in app-shared:
1. `StoredCustomizationSchema.parse` (strict; reports paths).
2. If `theme` is present: `deriveTheme(theme)`. A `ThemeContrastError` is rethrown with its message, which already names the scheme, the pair and the ratio (e.g. `the light scheme fails 'primary' on 'base-100': 4.00:1, below 4.5:1`).
3. Font rules that Zod alone cannot express cleanly. (a) Upload: weights {400, 700} both present in `normal` style, or exactly one variable face whose `wght` range covers 400-700. Italic faces are optional. No duplicate (weight, style). (b) Stylesheet: an `https:` URL only.

It is used by the dev-seed writer (before any write, like the existing settings Pass 0b) and in Phase 220. The `bulk_import` RPC and direct PostgREST updates bypass it. That residual is accepted under D-01, and the read side covers it.

### Pattern 3: Read side drops only what fails (D-02)
`parseStoredCustomization` already uses `parseWithPartialPreserve`, which drops failing **top-level** members and logs one record. Keep `theme`, `font` and `favicon` as **separate top-level members** so a bad font never costs the theme. In the provider:
```ts
if (stored.theme) {
  try { result.theme = deriveTheme(stored.theme); }
  catch (e) { if (!(e instanceof ThemeContrastError)) throw e;
    log.error(THEME_CONTRAST_FAILURE_MESSAGE, { column: 'app_settings.customization', pairs: e.failures.map(f => `${f.scheme}:${f.foreground}/${f.background}`) }); }
}
```
Use a constant message, as `parseOutcome.ts` does, and log pair names but never colour values. Add `theme?: ResolvedTheme`, `font?: ResolvedFont` and `favicon?: Image` to `AppCustomization`.

### Pattern 4: Font schema and emission
Stored shape (exact names are at your discretion):
```ts
font: z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('upload'), family: FontNameSchema, style: z.enum(['sans','serif']),
    faces: z.array(z.strictObject({ path: BrandingAssetPath('woff2'), weight: z.union([z.literal(400), z.literal(700), z.strictObject({ min: z.number(), max: z.number() })]), italic: z.boolean().optional() })).min(1),
    metrics: z.strictObject({ unitsPerEm: z.number().int().positive(), ascent: z.number(), descent: z.number(), lineGap: z.number(), xWidthAvg: z.number().positive() }) }),
  z.strictObject({ source: z.literal('stylesheet'), family: FontNameSchema, style: z.enum(['sans','serif']), stylesheetUrl: z.url({ protocol: /^https$/ }) })
])
```
`BrandingAssetPath` is a regex such as `^[0-9a-f-]{36}/project/branding/[0-9a-f-]{36}\.(woff2|png|svg|webp|ico|jpg)$`. Never accept a free `z.string()` path for anything spliced into CSS. The existing `StoredImageSchema.path` is a free string, but it only reaches `src=` attributes, which Svelte escapes.

Emission for uploads: one `@font-face` per face (`font-display: swap`, `src: url("…") format("woff2")`, `font-weight: 400|700|<min> <max>`, `font-style`), plus a fallback face:
```css
@font-face { font-family: '<Family> Fallback'; src: local('Arial'), local('Liberation Sans'), local('Helvetica');
  size-adjust: X%; ascent-override: A%; descent-override: D%; line-gap-override: L%; }
:root:root { --font-base: '<Family>', '<Family> Fallback', <existing sans|serif fallback list>, <emoji families>; }
```
Override formula (Next.js / fontaine convention [CITED: capsize metrics data; formula ASSUMED from training, verify in spike]): `sizeAdjust = (xWidthAvg/UPM) / (fbXWidthAvg/fbUPM)`, `ascent-override = ascent/(UPM·sizeAdjust)`, `descent-override = |descent|/(UPM·sizeAdjust)`, `line-gap-override = lineGap/(UPM·sizeAdjust)`.

Preload only the 400 normal face: `<link rel="preload" as="font" type="font/woff2" href crossorigin="anonymous">`. **`crossorigin` is mandatory**, or the font is fetched twice. When a project font is set, do not link `staticSettings.font.url` (Inter's CSS), which saves a request. Drop the dead `fonts.googleapis.com` fallback in `+layout.svelte`: `StaticSettingsSchema` makes `font.url` required.

Stylesheet opt-in: render `<link rel="stylesheet" href={stylesheetUrl}>` plus `--font-base`, with no preload and no fallback face. The docs must state that this is a third-party request (GDPR) and that uploads are the default.

### Pattern 5: In-house woff2 metrics reader (Node-only, write-time)
This was prototyped in the session (`/tmp/claude-0/s/440556014373/scratchpad/w2/read.mjs`, about 40 lines). It reads the WOFF2 header, then the table directory (a known-tag index or an explicit tag, UIntBase128 lengths, and transformLength for transformed tables), then decompresses the one Brotli stream with `brotliDecompressSync`. Tables follow each other with no padding (the decompressed size equalled the summed lengths exactly on both Inter files). It then slices `head` (unitsPerEm @18), `hhea` (ascender @4, descender @6, lineGap @8) and `OS/2` (usWeightClass @4, which checks the declared 400/700). Per the WOFF2 spec, `head`, `hhea`, `OS/2`, `cmap` and `fvar` are never transformed; only `glyf`, `loca` and `hmtx` can be [CITED: w3.org/TR/WOFF2 §5.1].

**Still to build:** `xWidthAvg` as a frequency-weighted average advance width over lowercase a-z and space (capsize's approach). That needs `cmap` (format 4 and 12) and `hmtx`. For a transformed `hmtx` (version 1), the `advanceWidth[numberOfHMetrics]` array still comes first, after one flags byte [CITED: WOFF2 §5.4]. A variable font is detected by `fvar` and its `wght` axis min and max. **Fallback constants must use the same weighting:** compute them once by running the reader's width routine on Liberation Sans and Serif (metric-compatible with Arial and Times New Roman; present on this box at `/usr/share/fonts/truetype/liberation/`). Commit the numbers, and add a unit test that recomputes them when the file exists. capsize's values (Arial `xWidthAvg` 913, Times 832, both UPM 2048) are a sanity range only, because capsize weights over a longer sample.

### Pattern 6: Assets chosen by media, never `darkMode`
- `AppLogo.svelte` today picks `src` from `darkMode.current` (line 60), which flashes. Rewrite it as `<picture><source media={inverse ? '(prefers-color-scheme: light)' : '(prefers-color-scheme: dark)'} srcset={urlDark}/><img src={url}/></picture>`, emitted only when `urlDark` exists. Otherwise render a plain `<img>` (D-05: light in both). The existing `invert`/`dark:invert` branch is dead code, because `inverseSrc` falls back to `url` and so is always set when `logoSrc` is. Remove it.
- Favicon: move `<link rel="icon">` from `app.html` into the root layout's `<svelte:head>`. Render the project favicon when set (plus `<link rel="icon" media="(prefers-color-scheme: dark)">` when there is a dark variant), otherwise `{assets}/favicon.png` from `$app/paths`. `error.html` keeps its static link, since it renders without the app.
- `contestant/login/+page.svelte` passes no `srcDark` to `PosterImage`. Add `appCustomization.current.contestantPoster?.urlDark`. The admin login poster is static (`/images/hero-admin.png`); an `adminPoster` member is optional, and see Pitfall 7.
- `theme-color`: two metas with `media`, whose content is `appCustomization.current.theme?.{light,dark}['base-300'] ?? STATIC_THEME…`.

### Pattern 7: Branded E2E dataset as a perm triad
- **Do not brand `e2e/base`.** It feeds `a11y-smoke`, `visual-regression` and the journeys (PITFALLS 10).
- Add `{ name: 'perm-branding' }` to `PERM_CHAIN` in `tests/playwright.config.ts`. `dataTriad` gives the setup, the teardown and a spec project in `tests/specs/perm`. The perm chain shares one `app_settings` row on the E2E project (`…0000e2`), so:
  - The spec's `afterAll` writes `customization: {}` back. A dependent next setup starts only after the spec project completes, so this runs before it. A teardown alone does not, because teardowns run **in parallel** with the next setup (`setupFromTemplate.ts` docblock).
  - The teardown repeats the reset (idempotent), removes every object under `<project>/project/branding/` and unregisters any user.
  - `e2e/base` declares `customization: {}` explicitly, so a crashed earlier run cannot leave the suite branded.
- dev-seed today **silently ignores** `app_settings.fixed[].customization`: Pass 5 writes only `row.settings`. Add a customization pass after Pass 5. Template asset references are local files (e.g. `{ asset: 'branding/logo.svg' }`). The pass uploads each file and turns it into a `path`, reads font metrics, runs `validateStoredCustomization`, and writes the whole column (`update({ customization })`, as `candidate-mail.spec.ts` does). It writes only when the template declares the member.
- Brand: pick a non-default light and dark input set that passes the pair table (check it with `deriveTheme` in a unit test of the template). Include a logo and a dark logo (SVGs with distinct, test-detectable content), a favicon, a poster with a dark variant, and an uploaded font. **Font asset:** reuse the vendored OFL Inter woff2 files under a distinct family name (e.g. `E2E Brand Sans`). This adds no new binary and keeps the licence trail intact (`apps/frontend/static/fonts/OFL.txt`). Copy OFL.txt next to them. If a visibly different face is wanted instead, vendor one OFL serif with its licence.
- Spec contents (one describe each): (1) JS off, light and dark contexts: computed `--color-primary`, `--line-color` and `--font-base` on `:root`, the header's background colour, `meta[name=theme-color][media*=light|dark]` content and `img` currentSrc of the logo, all asserted before any script runs. (2) JS on: the same values after hydration and after one client navigation, which shows hydration does not drop the style. (3) Network: collect every request. A request to the storage font URL exists, and no request goes to any host other than the app origin and the Supabase URL. (4) The favicon href and the poster `picture source` per scheme. (5) axe: `assertAxeScan` on a branded route table (home, elections or constituencies if the topology has them, the questions intro, results), each in light and in a **born-dark** context, with `assertDarkThemeApplied`. Use the shared scan core only: `scripts/assert-a11y-scan-wiring.mjs` check 4a forbids building your own axe gate.

### Anti-Patterns to Avoid
- **`<style>{css}</style>` inside `<svelte:head>`:** emits the literal `{css}` (measured). Use `{@html}`.
- **Plain `:root` for the runtime rule:** loses to `app.css`'s later, unlayered custom variables.
- **A light-only override:** the unlayered light rule also wins in dark mode.
- **Theme or logo choice from `darkMode.current` or `$effect`:** flashes. SSR `darkMode` is `false`.
- **OS/2 `xAvgCharWidth` for size-adjust:** about 28% off for Inter (1250 against 978 weighted).
- **`data-theme` on `<html>`:** disables the media-driven dark theme (`:root:not([data-theme])`).
- **Branding in `e2e/base`:** moves every screenshot and axe baseline.
- **Merging customization:** stale `faces` or `pathDark` survive a deep merge. Validate the whole object and replace it.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Palette, contrast and dark derivation | Any per-project colour maths | `deriveTheme`, `checkThemeContrast` (217) | Pair table, rejection naming, tested |
| Variable names | A second list of `--color-*` | `THEME_VARIABLES` / `themeDeclarations` | THEME-04 single map; drift test exists |
| Partial JSONB survival | Try/catch per field | `parseWithPartialPreserve` | Already drops failing top-level members and logs once |
| Storage path to URL | String concatenation in components | `parseStoredImage` (+ a `parseStoredFont` sibling) | One URL layout |
| axe gate | A new AxeBuilder call | `assertAxeScan`, `assertDarkThemeApplied` | Guarded by `assert-a11y-scan-wiring.mjs` |
| Perm dataset plumbing | Hand-wired projects | `dataTriad`, `setupFromTemplate`, `runTeardownAsserted`, `buildMinimal` | Chain ordering is subtle |
| Hex validation | New regexes | `HexColorSchema`, `FontNameSchema` (move `FontNameSchema` to an export if needed) | Already the CSS-injection guard |

**Key insight:** every security-relevant property of the runtime `<style>` comes from the schemas. The CSS builder must only splice values whose schema already restricts the character set.

## Runtime State Inventory

Not a rename or migration phase, but stored state is touched:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `app_settings.customization` of the default project (`seed.sql`, `…0001`) and the E2E project (`…00e2`): today without `theme`, `font` or `favicon`. Rows with those keys are written only by the new perm-branding setup. | Code only. The read side tolerates absence. `e2e/base` writes `{}` explicitly. |
| Live service config | Hosted Supabase: none (bucket config unchanged, no `allowed_mime_types`) | None |
| OS-registered state | None (verified: no OS hooks in the app) | None |
| Secrets/env vars | None new | None |
| Build artifacts | `apps/frontend/build/` (stale build at 11:03 on 2026-12-13 used for selector inspection) | Rebuild before any prod spike run (`yarn build`) |

## Common Pitfalls

### Pitfall 1: Stylesheet order makes `:root` lose
**What goes wrong:** the runtime rule is ignored for `--line-color`, `--progress-color` and `--progress-label-color`.
**Why:** `Head.build()` puts the `<svelte:head>` output before the `app.css` style tags and links, and those three variables are unlayered in `app.css` at equal specificity.
**How to avoid:** `:root:root` and `:root:root:not([data-theme])`. Unit-test the builder's selectors and E2E-assert `--line-color` in both schemes.
**Warning signs:** dividers in the default colour while the buttons are branded.

### Pitfall 2: Nested `<style>` in `<svelte:head>` is not interpolated
**What goes wrong:** the page ships `<style>{css}</style>` literally, and nothing is themed.
**How to avoid:** `{@html}`. Add a component test that renders the SSR HTML and finds a hex value.

### Pitfall 3: A closed project shows the static theme on contestant and admin entry screens
**What goes wrong:** `anon_select_app_settings` admits rows only when `project_open_for_voters`. Before opening, anon visitors (contestant login and registration, admin login) read no customization at all, so those pages render in the static theme and with the static logo, as they already do today for `publisherLogo`.
**How to avoid:** this is in scope as a known limitation unless the operator widens `get_public_app_settings`, which would be a function change and so a migration, contradicting D-01's no-migration line. See Open Question 1.
**Warning signs:** a branded E2E on a closed project fails on the login page.

### Pitfall 4: Font double download or CORS failure
**Why:** a preload without `crossorigin` is a no-cors request, and the `@font-face` fetch (always CORS) cannot reuse it.
**Measured:** local Storage returns `Access-Control-Allow-Origin: *` on GET and OPTIONS for `/storage/v1/object/public/public-assets/...` (Kong 2.8.1). Hosted is unverified.
**How to avoid:** `crossorigin="anonymous"` on the preload. Upload with `contentType: 'font/woff2'` (preserved, measured) and `cacheControl: STORED_IMAGE_CACHE_CONTROL` (without it Storage answers `cache-control: no-cache`, measured).

### Pitfall 5: size-adjust from the wrong width metric
See Pattern 5. Assert in a unit test that Inter's computed `xWidthAvg` falls within ±5% of capsize's 978.

### Pitfall 6: `ensureColors` against the wrong background, or a latency regression
**What goes wrong:** entity and category colours are contrast-adjusted against `STATIC_THEME` base-300 (`ensureColors.ts:6-7`, called from `universalDataProvider.ts`) and not against the project's.
**Constraint:** `(voters)/(located)/+layout.ts:109` deliberately does not await `parent()` before its fetches, because serialising behind the root load broke the focus reset.
**Recommendation [MEDIUM]:** give `ensureColors` a `backgrounds: { light, dark }` parameter and make `UniversalDataProvider` take an optional `backgrounds` in `AdapterSource`. The root load passes the backgrounds of the theme it just derived, because its own `getElectionData` runs after `getAppCustomization`. The located and nominations loads start their fetches unchanged, then `await parent()` **after** the fetches resolve and re-apply the colours with the parent's theme. SvelteKit waits for the root load before rendering anyway, so the added latency is about zero. Re-run `voter-journey`, `a11y-smoke`'s navigation tests and `layout.tracking.test.ts` to confirm.

### Pitfall 7: Orphaned branding files
There is no cleanup trigger for the project path: `delete_storage_object`'s whitelist covers the entity tables only (`400-storage.sql:654`). Replacing a font leaves the old object behind. For this phase, the dev-seed and E2E teardown remove `<project>/project/branding/*`. Flag the replace-time cleanup for Phase 220.

### Pitfall 8: Perm-chain bleed
A teardown runs in parallel with the next setup. Restore `customization` in the spec's `afterAll`, and make `e2e/base` write `{}`.

### Pitfall 9: Hydration drift
The universal load runs again in the browser, so `deriveTheme` runs on both sides with the same input and gives the same output. Do not make the CSS builder depend on locale or time. Svelte 5 hydrates head `{@html}` without re-inserting it. The spike's Q2 asserts a single `#project-theme` element after hydration.

## Code Examples

### 1. CSS builder (pure, unit-testable)
```ts
// apps/frontend/src/lib/utils/color/projectThemeCss.ts
import { themeDeclarations } from '@openvaa/app-shared';
import type { ResolvedTheme } from '@openvaa/app-shared';

function block(selector: string, decls: Array<[string, string]>): string {
  return `${selector}{${decls.map(([k, v]) => `${k}:${v}`).join(';')}}`;
}

/** The runtime theme as CSS. Light outranks app.css's unlayered `:root` rules by specificity, dark by one more class. */
export function projectThemeCss(theme: ResolvedTheme, fontBase?: string): string {
  const light = themeDeclarations(theme.light);
  const dark = themeDeclarations(theme.dark);
  if (fontBase) light.push(['--font-base', fontBase]);
  const css =
    block(':root:root', light) +
    block("[data-theme='dark']:root", dark) +
    `@media (prefers-color-scheme: dark){${block(':root:root:not([data-theme])', dark)}}`;
  if (css.includes('<')) throw new Error('projectThemeCss: unexpected "<" in theme CSS');
  return css;
}
```

### 2. Mount (root `+layout.svelte`)
```svelte
<svelte:head>
  {#if appCtx.appCustomization.current.theme}
    {@html `<style id="project-theme">${projectThemeCss(appCtx.appCustomization.current.theme)}</style>`}
  {/if}
  <meta name="theme-color" media="(prefers-color-scheme: light)"
    content={(appCtx.appCustomization.current.theme ?? STATIC_THEME).light['base-300']} />
  <meta name="theme-color" media="(prefers-color-scheme: dark)"
    content={(appCtx.appCustomization.current.theme ?? STATIC_THEME).dark['base-300']} />
</svelte:head>
```
Read `appCtx.appCustomization.current` in place. Never destructure it.

### 3. JS-off assertion (measured working: `page.evaluate` runs while page scripts do not)
```ts
test.use({ javaScriptEnabled: false, colorScheme: 'dark' });
const vars = await page.evaluate(() => {
  const s = getComputedStyle(document.documentElement);
  return { primary: s.getPropertyValue('--color-primary').trim(), line: s.getPropertyValue('--line-color').trim() };
});
expect(vars).toEqual({ primary: BRAND.dark.primary, line: DERIVED.dark['line-color'] });
```

### 4. woff2 header/table walk (prototype core)
```ts
// Node-only. Source: WOFF2 spec §5 (table directory, transforms), verified on Inter in-session.
const numTables = b.readUInt16BE(12), totalCompressed = b.readUInt32BE(20);
// directory at offset 48: flags byte (tag index | transform version), optional 4-byte tag, UIntBase128 origLength, [transformLength]
// glyf/loca: transformed unless version 3; all others: transformed unless version 0
const data = brotliDecompressSync(b.subarray(dirEnd, dirEnd + totalCompressed)); // tables concatenated, no padding
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Build-time-only colours (`vite.instanceTheme.ts`) | Build-time default + runtime per-project `<style>` from the same `deriveTheme` | 217 → 219 | The default stays byte-identical when a project has no theme |
| `headerStyle` free CSS strings | `header.background` base shade | 218 | No header branding in 219 |
| Font by URL (`staticSettings.font.url`, Google fallback) | Self-hosted woff2 + metric-matched fallback | v2.15 (Inter), 219 (per project) | GDPR posture kept for uploads |

**Deprecated/outdated:** the `fonts.googleapis.com` fallback in `+layout.svelte:239-250` is unreachable (`font.url` is required by the schema). Remove it. The `invert`/`dark:invert` classes in `AppLogo` are unreachable.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Hosted Supabase Storage sends `Access-Control-Allow-Origin` on public object GETs, as the local Kong does | Pitfall 4, spike Q3 | Fonts fail cross-origin in staging and production. The fallback face still renders, but BRAND-02 is unmet. The spike must curl a staging object. |
| A2 | The size-adjust and override formula (Next.js/fontaine convention) gives a CLS-reducing fallback | Pattern 4 | Visible reflow on swap. The spike measures the width delta. |
| A3 | `@capsizecss/unpack` cannot read woff2 | Alternatives | Low: it is not used either way. |
| A4 | In dev, Vite injects component CSS as `<style>` appended to `<head>` after hydration, i.e. after the runtime style | Summary, spike Q2 | If prepended, the order flips. `:root:root` still wins for the unlayered variables, so the risk is low. |
| A5 | Browsers honour `<link rel=icon media=(prefers-color-scheme: dark)>` (Chromium, Firefox); Safari ignores `media` on icons | Pattern 6 | The dark favicon is not shown in Safari. Acceptable, since D-05 allows the light asset in both. |
| A6 | Awaiting `parent()` after the located load's fetches resolve adds about 0 latency and does not break the focus reset | Pitfall 6 | A focus-reset regression. Verify with targeted E2E or choose another threading. |
| A7 | Liberation Sans/Serif advance widths equal Arial/Times New Roman (metric-compatible by design) | Pattern 5 | Fallback constants slightly off. Check against capsize's ranges. |

## Open Questions (RESOLVED)

1. **Should a closed project's contestant and admin entry screens be branded?**
   - What we know: anon cannot read `app_settings` before `project_open_for_voters`. `get_public_app_settings` returns four values only.
   - What's unclear: whether BRAND-01's "first paint" covers pre-launch contestant registration. The requirement text says "voter".
   - Recommendation: scope 219 to what anon can read (voter pages of an open project; any page for a signed-in grantee), and record it as a known limitation. If the operator wants pre-launch branding, it needs a function change: return the validated `theme`, `font`, `favicon` and logo subset from `get_public_app_settings`, as a new appended migration. That conflicts with D-01's "no migration", so ask before planning it.
   - **RESOLVED:** in scope; see 219-CONTEXT.md "Decisions after research" (pre-launch branding, appended migration extending `get_public_app_settings`; plans 03, 04, 09).
2. **`theme-color`: base-300, or the `header.background` shade?** The carried-in decision says base-300. When `header.background` is `base-100` or `base-200`, the mobile browser chrome would then differ from the header. Recommendation: use the header's shade (`appSettings.header.background`, default base-300), which equals the decision in the default case. Confirm with the operator, or keep base-300 literally.
   - **RESOLVED:** follows `appSettings.header.background`; see 219-CONTEXT.md "Decisions after research" (plan 06).
3. **Hosted CORS (A1).** Can the spike reach a staging Supabase public URL? If not, record the hosted check as a deploy-time smoke item in `test:e2e:deployed`.
   - **RESOLVED:** answered by spike Q3 (plan 01); if the hosted half is unreachable, the post-deploy curl check is the fallback, documented in plan 10.
4. **Font asset for the E2E brand:** reuse the Inter bytes under a new family name (recommended, no new binary), or vendor a visibly different OFL face?
   - **RESOLVED:** reuse the Inter bytes under a new family name; see 219-CONTEXT.md "Decisions after research" (plans 05, 08).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase | Spike Q3, dev-seed, E2E | ✓ (started this session with `openvaa-stack-up`; still running) | Docker 29.9.3, Kong 2.8.1 | — |
| Node | woff2 reader, builds | ✓ | 24 | — |
| Playwright Chromium | JS-off probes, E2E | ✓ (probe ran) | repo | — |
| Liberation fonts | Fallback-constant derivation | ✓ `/usr/share/fonts/truetype/liberation/` | — | capsize values as a sanity range |
| slopcheck | Package audit | ✗ (install not permitted) | — | No package is installed in this phase |
| Hosted staging Supabase | Spike Q3 hosted half | Unknown | — | Deployed-smoke check |

**Missing dependencies with no fallback:** none blocking.

## The Opening Spike (Plan 01)

**Shape:** a throwaway branch or worktree, or a git-ignored `tests/e2e-runs/219-01-spike/` for scripts. It produces `219-SPIKE.md` with a verdict per question, and keeps no production code, except that the woff2 reader prototype may be promoted. Time box: one session.

| # | Question | Method | Pass criterion |
|---|----------|--------|----------------|
| Q1 | Do `:root:root` (light) and `@media dark { :root:root:not([data-theme]) }` override all 23 `THEME_VARIABLES` plus `--font-base`, and does a plain `:root` fail for the three custom variables (control)? | Temporary hard-coded `{@html}` style in the root `<svelte:head>` with a deliberately non-default `ResolvedTheme` from `deriveTheme`. A Playwright script reads `getComputedStyle(:root)` for every variable plus the header's background and a `.btn-primary` background. | 24/24 values equal the expected ones in light and in a born-dark context. The control variant shows ≥1 mismatch on `--line-color` (this proves the selector matters). |
| Q2 | Is the order and outcome the same in Vite dev and in the production build, with JS off, JS on, after hydration and after one client navigation? | Run Q1's script against (a) `yarn dev` and (b) `yarn build && node apps/frontend/build`, both on the E2E project id. Record the `<head>` order (index of `#project-theme` against the app CSS `<style>`/`<link>`) and count `#project-theme` nodes after hydration. | All 4 configs × 2 schemes × {first paint, after navigation} pass Q1. Exactly one `#project-theme` after hydration. No Svelte hydration-mismatch warning in the console. |
| Q3 | Are woff2 files from `public-assets` loadable cross-origin, preloaded once, cacheable? | Local: upload `<project>/project/branding/<uuid>.woff2` with `contentType` and `cacheControl`, then curl GET/OPTIONS with `Origin`. In the browser, a page with preload plus `@font-face`: count network requests for the URL and check `document.fonts.check('16px "<Family>"')`. Hosted: curl `-I -H Origin:` against a staging public object if reachable. | `Access-Control-Allow-Origin` present (local: already measured `*`). Exactly one request per face. `fonts.check` true. `cache-control` is the immutable value. Hosted verdict recorded, or deferred to deployed smoke. |
| Q4 | Is `culori` needed? | Run `deriveTheme` over a matrix: 12 hues × {saturated, mid, dark} as primary, light-only (derived dark) and explicit dark. | Every input either derives with all pairs passing, or throws `ThemeContrastError` naming a pair. No NaN, no out-of-gamut hex, no exception of another kind. Measured already for 6 fully saturated hues. Verdict: **none** unless the matrix shows a defect. |
| Q5 | Do the in-house woff2 metrics and the override formula give a size-matched fallback? | Promote the prototype reader and add a weighted `xWidthAvg`. Derive the fallback constants from Liberation Sans/Serif. In Chromium, render a fixed paragraph in the brand font and in the fallback face with overrides, and compare the block widths and heights. | Inter's `xWidthAvg` is within ±5% of 978 (capsize). Paragraph width differs by ≤3% and line count is equal, against ≥10% without overrides (control). |
| Q6 | Measurement of the SSR cost | Time `deriveTheme` plus CSS building per request. | ≤2 ms p95 (measured 0.34 ms derive) → no memo. |

**Spike exit:** a verdict table, and any change to Patterns 1, 4 or 5 written back into the plans before plan 02 starts. If Q1 or Q2 fails in dev only, fall back to putting the three custom variables of `app.css` into `@layer base` (a 217 byte-identity test update) instead of chasing specificity.

## Suggested plan sequence (for the planner)
1. Spike (above).
2. app-shared: schema members (`theme`, `font`, `favicon`), `validateStoredCustomization`, font fallback math, unit tests (accept and reject tables, naming).
3. Frontend read side: the provider derive and resolve, `AppCustomization` type, `ProjectTheme` and the CSS builder, `theme-color`, favicon move, font link logic, `ensureColors` backgrounds. Unit and component tests.
4. `AppLogo` `<picture>`, contestant poster `srcDark`. Targeted E2E on `admin-access`, `voter-dark-mode`, `a11y-smoke` and `contestant-a11y-scan` (header logo everywhere).
5. dev-seed: woff2 reader, customization pass (upload → metrics → validate → replace), `e2e/base` `customization: {}`, `perm-branding` template. Unit tests.
6. E2E: the `perm-branding` triad and spec (JS off, network, assets, axe light and dark). Docs: the publishers' customization page, the developers' app-customization page, and the GDPR note for the stylesheet opt-in.
7. Close: visual check in the container (expect no baseline change), full suite run judged against the last full run on the base branch (`221-full`, 1041, if Phase 221 has closed, else `218-full`, 1027) plus deltas, and close todo #844.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (unit, per workspace); pgTAP via `supabase test db`; Playwright (E2E) |
| Config file | `packages/*/vitest.config.ts`, `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/app-shared test:unit` / `yarn workspace @openvaa/frontend test:unit -- projectTheme` |
| Full suite command | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| BRAND-01 | CSS builder emits both schemes with `:root:root` selectors, no `<` | unit | `yarn workspace @openvaa/frontend test:unit -- projectThemeCss` | ❌ Wave 0 |
| BRAND-01 | Provider derives theme; contrast failure drops only `theme` and logs | unit | `yarn workspace @openvaa/frontend test:unit -- supabaseDataProvider` | ✅ extend |
| BRAND-01 | JS off: brand vars, header bg, theme-color in light and dark | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-NN-perm-branding --no-db-reset --no-watch --project perm-branding` | ❌ Wave 0 |
| BRAND-02 | Font schema: upload requires 400+700 or variable 400-700; upload XOR stylesheet; https only; strict path | unit | `yarn workspace @openvaa/app-shared test:unit -- storedCustomization` | ✅ extend |
| BRAND-02 | woff2 reader metrics (Inter fixture), weighted `xWidthAvg`, variable detection | unit | `yarn workspace @openvaa/dev-seed test:unit -- readWoff2Metrics` | ❌ Wave 0 |
| BRAND-02 | Override math against fallback constants | unit | `yarn workspace @openvaa/app-shared test:unit -- fontFallback` | ❌ Wave 0 |
| BRAND-02 | Font served from storage, preloaded once, no third-party host | E2E | `--project perm-branding` | ❌ Wave 0 |
| BRAND-03 | `AppLogo` renders `<picture>` with a dark `source` when `urlDark` exists, and plain `<img>` otherwise; no `darkMode` import | component | `yarn workspace @openvaa/frontend test:unit -- AppLogo` | ❌ Wave 0 |
| BRAND-03 | Logo, favicon and poster per scheme | E2E | `--project perm-branding`; regressions `--project voter-dark-mode`, `--project admin-access` | ❌ / ✅ |
| BRAND-04 | `validateStoredCustomization` refuses, naming scheme, pair and ratio | unit | `yarn workspace @openvaa/app-shared test:unit -- validateCustomization` | ❌ Wave 0 |
| BRAND-04 | dev-seed writer refuses an invalid branded template before any write | unit | `yarn workspace @openvaa/dev-seed test:unit -- writer` | ✅ extend |
| BRAND-04 | Project-path branding objects: admin and project editor may write, entity grantee may not | pgTAP | `yarn workspace @openvaa/supabase test:db` (existing `06-storage-rls`, `20-storage-authority` cover `/project/`; optional new case for `branding/…woff2`) | ✅ |
| BRAND-07 | axe 0 violations, light and born-dark, branded routes | E2E | `--project perm-branding` | ❌ Wave 0 |
| BRAND-07 | Default baselines unchanged | visual | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/219-NN-visual-check` | ✅ |
| BRAND-07 | Default-brand a11y unchanged | E2E | `--project a11y-smoke`, `--project contestant-a11y-scan` | ✅ |

Gates per plan: `yarn workspace @openvaa/frontend check` (svelte-check 0 errors), ESLint and Prettier on touched files, `yarn build`.

### Sampling Rate
- **Per task commit:** the workspace's `test:unit` for the touched package.
- **Per plan:** one targeted `e2e-run.sh --project <p>` per affected project (perm-branding, a11y-smoke, voter-dark-mode, admin-access, contestant-a11y-scan, voter-journey when `ensureColors` threading changes), each new test red first, then green. Record deltas against the baseline full run (`221-full` if Phase 221 has closed, else `218-full`).
- **Phase gate:** one full run, judged against the baseline (1041 or 1027) plus the summed deltas (perm-branding adds its tests and setup/teardown projects), and a visual container check.

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/utils/color/projectThemeCss.test.ts`
- [ ] `packages/app-shared/src/settings/theme/validateCustomization.test.ts`, `fontFallback.test.ts`
- [ ] `packages/dev-seed/src/fonts/readWoff2Metrics.test.ts` (fixture: copy of an Inter woff2)
- [ ] `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts`
- [ ] `tests/tests/setup/perm/perm-branding.{setup,teardown}.ts`, `tests/tests/specs/perm/perm-branding.spec.ts`, `PERM_CHAIN` entry

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | Existing RLS: `app_settings` writes need `project.edit_app_settings`; storage project path via `storage_path_can` (same permission). Unchanged. |
| V5 Input Validation | yes | Zod strict schemas (hex, font-name charset, strict asset-path regex, https URL), `deriveTheme` contrast, read-side partial preserve |
| V6 Cryptography | no | — |
| V12 Files/Resources | yes | woff2 signature check (`wOF2`) and size limit at write; UUID object names; `contentType` set explicitly |
| V14 Config | yes | No CSP exists today (checked: no `csp` in `kit.config.js`, none in `hooks.server.ts`, none in `infra/`), so an inline `<style>` needs no nonce. If a CSP is added later, `style-src` needs a nonce or hash for `#project-theme` (`kit.csp` can nonce SvelteKit's own styles but not `{@html}` content). Note this in the docs. |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| CSS/HTML injection via stored branding (`</style>`, `url()` breakout) | Tampering | Schema character sets; the CSS builder only splices validated values; assert no `<` |
| Third-party tracking via font URL | Information disclosure | Uploads by default; stylesheet URL is an explicit opt-in documented as GDPR-relevant |
| Malformed font crashing the seed or the reader | DoS | Signature and bounds checks in the reader; errors name the file; the read side never parses fonts |
| Illegible palette (accessibility harm) | — | Pair table on write; ignored on read |
| Writes bypassing the app validator (`bulk_import`, PostgREST) | Tampering | Accepted residual (D-01); the read side drops and logs |

## Sources

### Primary (HIGH confidence)
- `node_modules/@sveltejs/kit/src/runtime/server/page/render.js` (3.4.0): `Head.build()` order, dev inline styles
- `apps/frontend/build/client/_app/immutable/assets/0.BYYW1TIw.css`: layer membership of each theme selector (parsed in session)
- Svelte 5.57.1 compiler output for `{@html}` and for nested `<style>` in `<svelte:head>` (compiled in session)
- Local Supabase Storage response headers for an uploaded `.woff2` (curl in session; probe object deleted)
- Playwright probe: `page.evaluate` with `javaScriptEnabled: false`, born-dark media, `:root:root` beating `@layer`
- woff2 prototype reader on `apps/frontend/static/fonts/inter-latin-{400,700}-normal.woff2`
- `deriveTheme` benchmark and saturated-input probe against `packages/app-shared/dist`
- Codebase: `storedCustomization.schema.ts`, `storedImage.schema.ts`, `parseOutcome.ts`, `supabaseDataProvider.ts`, `+layout.ts`, `+layout.svelte`, `app.html`, `app.css`, `AppLogo.svelte`, `PosterImage.svelte`, `ensureColors.ts`, `universalDataProvider.ts`, `(located)/+layout.ts`, `400-storage.sql`, `302-rls.sql`, `config.toml`, `dev-seed/src/writer.ts`, `AppSettingsGenerator.ts`, `supabaseAdminClient.ts`, `tests/playwright.config.ts`, `axeScan.ts`, `a11y-smoke.spec.ts`, `scripts/assert-a11y-scan-wiring.mjs`
- `@capsizecss/metrics` 4.5.0 data (Arial, Times New Roman, Inter) via `npm pack`

### Secondary (MEDIUM confidence)
- W3C WOFF2 spec §5 (table transforms, hmtx transform layout). Consistent with the prototype's results.
- capsize unpack README ([github.com/seek-oss/capsize/tree/master/packages/unpack](https://github.com/seek-oss/capsize/tree/master/packages/unpack)): API and metric fields; it does not mention WOFF2

### Tertiary (LOW confidence)
- Web search on Supabase Storage CORS for fonts: no authoritative Supabase statement found ([supabase-js issue 1662](https://github.com/supabase/supabase-js/issues/1662), [CORS for static assets and fonts](https://cloudstreet-dev.github.io/Understanding-CORS/ch12-static-assets-and-fonts.html)). The hosted check is left to the spike.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Nothing new; every version was read from node_modules.
- Architecture: HIGH for the cascade, the order and the SSR path (source plus measurement). MEDIUM for the `ensureColors` threading.
- Pitfalls: HIGH. Four of nine were measured in this session.

**Research date:** 2026-12-13
**Valid until:** 2027-01-12 (re-check the daisyUI selector shape and the SvelteKit `Head.build` order on any bump)
