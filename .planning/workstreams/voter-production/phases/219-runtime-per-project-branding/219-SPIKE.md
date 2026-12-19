# Phase 219 — Opening Spike (plan 01)

**Run:** 2026-12-14, head e501d1353, Chromium via Playwright 1.63.0, Node 24, local Supabase (Kong 2.8.1).
**Probe scripts:** `tests/e2e-runs/219-01-spike/` (git-ignored, not committed): `input.mjs`, `patch-layout.py`, `q1q2.mjs`, `trap.mjs`, `q3.mjs`, `q4.mjs`, `q5.mjs`, `q6.mjs`, `woff2.mjs`; raw outputs `q1q2-*.json`, `q3.out`, `q4-L0.5.out`, `q4-L0.6.out`, `q5-sans.out`.
**Tree:** the temporary root-layout edit was reverted with `git checkout -- apps/frontend/src/routes/+layout.svelte`; `git status --short apps packages tests` is empty.

## Verdicts

| # | Question | Method | Criterion | Measured | Verdict |
|---|----------|--------|-----------|----------|---------|
| Q1 | Do `:root:root` (light) and `@media (prefers-color-scheme: dark){:root:root:not([data-theme])}` (dark) override all 23 `THEME_VARIABLES` + `--font-base`, and does plain `:root` fail (control)? | Temporary `{@html}` `<style id="project-theme">` in the root `<svelte:head>` from `deriveTheme(INPUT)`; `q1q2.mjs` reads `getComputedStyle(:root)` | 24/24 in light and born-dark; control shows ≥1 mismatch on `--line-color` | dev JS off: light **24/24**, dark **24/24**. Control (`:root` / `[data-theme='dark']` / `:root:not([data-theme])`), dev JS off: light 21/24, dark 21/24, mismatches exactly `--line-color`, `--progress-color`, `--progress-label-color` (they keep `app.css`'s `#d9d9d9`/`#333333` light and `#272727`/`#cccccc` dark) | **PASS** |
| Q2 | Same order and outcome in Vite dev and production, JS off/on, after hydration and one client navigation? | `q1q2.mjs` against `yarn dev` (default project `…0001`) and `node apps/frontend/build` (same project id), 2 schemes x JS off/on, JS on also after a click on the About link | All 16 cells pass Q1; exactly one `#project-theme` after hydration; no hydration warning | 16/16 cells 24/24 (table below). `#project-theme` count 1 in every cell. 0 console messages matching `hydrat`, 0 console errors | **PASS** |
| Q3 | woff2 from `public-assets`: CORS, single request with preload, cacheable? | `q3.mjs`: upload Inter 400 to `<project>/project/branding/<uuid>.woff2` with `contentType: 'font/woff2'`, `cacheControl: '31536000, immutable'`; curl GET/HEAD/OPTIONS with `Origin`; Chromium page on a throwaway `node:http` origin with preload + `@font-face` | ACAO on GET and OPTIONS; 1 request per face with `crossorigin="anonymous"`; `fonts.check` true; cache-control immutable; hosted recorded or deferred | GET/HEAD/OPTIONS: `Access-Control-Allow-Origin: *`; `Content-Type: font/woff2`; `cache-control: max-age=31536000, immutable`. With `crossorigin="anonymous"`: **1** request; without: **2** (control). `fonts.check('16px "Spike Brand"')` true. Hosted: **deferred** (staging host not reachable from this session) | **PASS** (local); hosted deferred to the post-deploy check |
| Q4 | Is `culori` needed? | `q4.mjs`: 12 hues x {saturated, mid, dark} as primary, each light-only and with explicit dark (144 inputs over two lightness bands) | Each input derives or throws `ThemeContrastError` naming a pair; 0 NaN, 0 non-hex, 0 foreign exceptions | Band L=0.5: 72 inputs, 70 derived, 2 rejected. Band L=0.6: 72 inputs, 24 derived, 48 rejected. Total 144: 94 derived, 50 rejected, every rejection a `ThemeContrastError` with a named pair; 0 NaN, 0 non-hex, 0 foreign | **PASS** — `culori`: **none** |
| Q5 | Do the in-house metrics and the override formula give a size-matched fallback? | `woff2.mjs` reader (woff2 + sfnt, weighted `xWidthAvg`); `q5.mjs` renders one 390-character paragraph at 16 px three ways (Inter; Liberation Sans with overrides; Liberation Sans without) | Inter `xWidthAvg` within ±5% of 978; override width within 3% and equal line count; control ≥10% | Inter 400 `xWidthAvg` **984** (+0.61% vs 978). Override: width **+0.39%**, lines 7 = 7. Control: width **−6.55%**, lines 6 ≠ 7 | **PASS** on the reader and the override arm; the control's ≥10% threshold is **not met as written** (see § Q5 note) — the formula is confirmed |
| Q6 | SSR cost of `deriveTheme` + CSS per request | `q6.mjs`: 1000 timed iterations after 100 warm-up | ≤ 2 ms p95 → no memo | explicit dark: p50 0.140 ms, **p95 0.258 ms**, p99 0.420 ms. Light-only (derived dark): p50 0.218 ms, **p95 0.370 ms**, p99 0.462 ms. First cold call 6.3 ms (module JIT, once per process) | **PASS** — **no memo** |

## Theme input used (Q1, Q2, Q6)

Every one of the 23 values of both schemes differs from `STATIC_THEME` (checked: 0 equal values), so a lost declaration cannot pass by coincidence.

```js
{
  light: {
    primary: '#7a1fa2', secondary: '#5a5a70', accent: '#0b6e4f', neutral: '#2b2b3a', 'base-100': '#fdfcf7', warning: '#9e2a2a', tint: '#efe3f6',
    overrides: { 'primary-content': '#fffffe', 'secondary-content': '#fffffe', 'accent-content': '#fffffe', 'neutral-content': '#fffffe',
      'info-content': '#fffffe', 'success-content': '#fffffe', 'warning-content': '#fffffe', 'error-content': '#fffffe',
      'line-color': '#c8c0d0', 'progress-color': '#3a2b44', 'progress-label-color': '#3a2b44' }
  },
  dark: {
    primary: '#c792ea', secondary: '#9a9ab0', accent: '#34c29a', neutral: '#d4d4e0', 'base-100': '#0b0a10', warning: '#ef7777', tint: '#241b2b',
    overrides: { 'primary-content': '#010101', 'secondary-content': '#010101', 'accent-content': '#010101', 'neutral-content': '#010101',
      'info-content': '#010101', 'success-content': '#010101', 'warning-content': '#010101', 'error-content': '#010101',
      'line-color': '#3a3344', 'progress-color': '#d8c8e4', 'progress-label-color': '#d8c8e4' }
  }
}
```

Emitted CSS (selectors as Pattern 1): `:root:root{…23 light…;--font-base:'Spike Sans', sans-serif}[data-theme='dark']:root{…23 dark…}@media (prefers-color-scheme: dark){:root:root:not([data-theme]){…23 dark…}}`.

## Q2 cells and head order

| Config | Scheme | JS | First paint | After client nav (`/` → `/about`) | `#project-theme` count | Header bar (`header > div`) |
|--------|--------|----|-------------|-----------------------------------|------------------------|-----------------------------|
| dev | light | off | 24/24 | n/a | 1 | brand base-300 `rgb(235, 223, 241)` |
| dev | dark | off | 24/24 | n/a | 1 | brand base-300 `rgb(36, 34, 38)` |
| dev | light | on | 24/24 | 24/24 (client) | 1 / 1 | brand base-300 |
| dev | dark | on | 24/24 | 24/24 (client) | 1 / 1 | brand base-300 |
| prod | light | off | 24/24 | n/a | 1 | brand (see note) |
| prod | dark | off | 24/24 | n/a | 1 | brand (see note) |
| prod | light | on | 24/24 | 24/24 (client) | 1 / 1 | brand (see note) |
| prod | dark | on | 24/24 | 24/24 (client) | 1 / 1 | brand (see note) |

`.btn-primary` computed background equals the brand primary in every cell (light `rgb(122, 31, 162)`, dark `rgb(199, 146, 234)`).

Header bar note: the first runs measured the nearest painted ancestor of `<header>` rather than the bar itself (the bar is `header > div`, which carries the `bg-base-*` class from `header.background`). A final dev run measured `header > div` directly: brand base-300 in all four dev cells, first paint and after navigation. The prod build uses the same compiled classes, and every prod variable cell was 24/24, so the bar is not re-measured there.

Client navigation was checked with a `window` marker set before the click: present after the click = client navigation. On a cold dev server the first JS-on context's click ran before the router was ready and loaded a full document. That is a probe-timing artefact, not a theme effect (the values were 24/24 either way). The warm reruns of the same cell were client navigations.

**Head order (index among `document.head.children`):**
- dev, JS off: `#project-theme` at 3; `/fonts/inter.css` link at 6; the inlined app CSS `<style>` at 8.
- dev, JS on (after hydration): `#project-theme` at 3; inter.css 6; Vite-injected `<style data-vite-dev-id>` for `app.css` at 8, then `Banner.svelte` 9, `Video.svelte` 10, `+layout.svelte` 11. The same after client navigation.
- prod, JS off and on: `#project-theme` at 65; inter.css 68; `main.*.css` 70; `0.*.css` 71. The same after client navigation.

So the runtime style comes **before** every app stylesheet in both dev and production (Pitfall 1 confirmed). Specificity alone carries the override, and the control shows that plain `:root` loses exactly the three unlayered custom variables.

**Selector decision:** confirmed as written: `:root:root` (light, plus `--font-base`), `[data-theme='dark']:root` (parity), `@media (prefers-color-scheme: dark){:root:root:not([data-theme])}` (dark). The `@layer base` fallback is **not** needed.

**Nested-style trap (Pitfall 2), for plan 06's SSR test:** compiled with `svelte/compiler` (`generate: 'server'`, runes) and rendered with `svelte/server`, using `css = ':root{--x:#123456}'`:
- `<svelte:head><style>{css}</style></svelte:head>` → head `<style>{css}</style>` (the literal `{css}`, not interpolated): the known failing shape.
- `<svelte:head>{@html \`<style id="project-theme">${css}</style>\`}</svelte:head>` → head `<style id="project-theme">:root{--x:#123456}</style>`.

## `culori` decision

**None.** No input over 144 primaries (12 hues x 3 levels x 2 dark variants x 2 lightness bands) produced NaN, a non-`#rrggbb` value or a non-`ThemeContrastError` exception. Rejections were all light-scheme `primary`/`success` against `base-100`/`base-200`/`base-300` (expected for L≈0.6 primaries on white). The derived dark scheme never rejected. The in-gamut maximum chroma was found with an independent OKLCH→linear-sRGB routine in the probe, not with the package's `oklchToHex`.

## Fonts

### Metrics (hhea ascent/descent/lineGap; weighted `xWidthAvg` over a-z and space, rounded to an integer)

| Font | unitsPerEm | ascent | descent | lineGap | usWeightClass | xWidthAvg | hmtx | fvar |
|------|-----------:|-------:|--------:|--------:|--------------:|----------:|------|------|
| Inter 400 (`inter-latin-400-normal.woff2`) | 2048 | 1984 | -494 | 0 | 400 | **984** (983.80) | untransformed | none |
| Inter 700 (`inter-latin-700-normal.woff2`) | 2048 | 1984 | -494 | 0 | 700 | 1015 (1014.52) | untransformed | none |
| **Liberation Sans** Regular | **2048** | **1854** | **-434** | **67** | 400 | **915** (915.39) | (sfnt) | none |
| **Liberation Serif** Regular | **2048** | **1825** | **-443** | **87** | 400 | **830** (829.61) | (sfnt) | none |
| Liberation Sans Bold (reference only) | 2048 | 1854 | -434 | 67 | 700 | 991 | (sfnt) | none |

- Inter 400 vs capsize's 978: **+0.61%** (criterion ±5%). Sanity range: Liberation Sans 915 vs capsize Arial 913 (+0.2%), Liberation Serif 830 vs capsize Times 832 (−0.2%).
- Reader cross-check: the advance of glyph `a` in Inter 400 measured by Chromium at `font-size: 2048px` is 1150 px, and the reader's `hmtx` value is 1150.
- Inter's hhea and typo metrics agree (`USE_TYPO_METRICS` set). The Liberation fonts' hhea values equal their win metrics (1854/434, 1825/443), which is what Chromium uses on Linux. The constants above are the hhea values.
- **Not exercised on real data:** both Inter files store `hmtx` untransformed, so the transformed-`hmtx` branch (WOFF2 §5.4 version 1: one flags byte, then `advanceWidth[numberOfHMetrics]`) is implemented in the probe but was never hit. Plan 05 now tests it on a synthetic directory (see Plan rewrites).

### Weighting table (plan 05 implements exactly this)

English letter frequencies (Lewand, as tabulated in Wikipedia's "Letter frequency", in percent of letters) plus the space at weight 18. `xWidthAvg = round(Σ advance(c)·w(c) / Σ w(c))`, where Σ w = 118.000.

| char | weight | char | weight | char | weight |
|------|-------:|------|-------:|------|-------:|
| a | 8.167 | j | 0.153 | s | 6.327 |
| b | 1.492 | k | 0.772 | t | 9.056 |
| c | 2.782 | l | 4.025 | u | 2.758 |
| d | 4.253 | m | 2.406 | v | 0.978 |
| e | 12.702 | n | 6.749 | w | 2.36 |
| f | 2.228 | o | 7.507 | x | 0.15 |
| g | 2.015 | p | 1.929 | y | 1.974 |
| h | 6.094 | q | 0.095 | z | 0.074 |
| i | 6.966 | r | 5.987 | ' ' (space, U+0020) | 18 |

Glyphs are found through `cmap` (format 12 preferred, else format 4, platform 3 or 0). A character without a glyph is an error. The advance of a glyph id ≥ `numberOfHMetrics` is the last entry's.

### Override formula (passed)

`sizeAdjust = (xWidthAvg/UPM) / (fbXWidthAvg/fbUPM)`; `ascent-override = ascent/(UPM·sizeAdjust)`; `descent-override = |descent|/(UPM·sizeAdjust)`; `line-gap-override = lineGap/(UPM·sizeAdjust)`, all as percentages.

Inter 400 vs Liberation Sans: `size-adjust: 107.5410%; ascent-override: 90.0819%; descent-override: 22.4297%; line-gap-override: 0%`.

Chromium applies `size-adjust` to the overrides as well, so dividing by `sizeAdjust` is right: the effective line box is (90.08% + 22.43%) x 1.0754 x 16 px = 19.36 px, equal to Inter's (1984 + 494)/2048 x 16 px.

### Q5 renders (one paragraph, 16 px; unwrapped width; wrapped in a 480 px box)

| Pairing | Brand width | Override width (Δ) | No-override width (Δ) | Lines brand / override / plain |
|---------|------------:|-------------------:|----------------------:|-------------------------------|
| Inter 400 vs Liberation Sans (`xWidthAvg` formula) | 3000.8 | 3012.4 (**+0.39%**) | 2804.3 (−6.55%) | 7 / 7 / 6 |
| Inter 400 vs Liberation Serif | 3000.8 | 2982.3 (**−0.62%**) | 2517.6 (−16.10%) | 7 / 7 / 6 |
| Alternative `sizeAdjust` from cap height (sans) | 3000.8 | 2963.1 (−1.25%) | — | 7 / 7 |
| Alternative `sizeAdjust` from x-height (sans) | 3000.8 | 2894.7 (−3.54%, fails) | — | 7 / 7 |
| Bold text: Inter 700 vs one fallback face (`local('Liberation Sans')`, overrides from Inter 400), the face Pattern 4 emits | 3094.4 | 3012.4 (−2.65%) | 2804.3 (−9.37%) | 7 / 7 / 6 |
| Bold text: Inter 700 vs `local('Liberation Sans Bold')`, overrides from Inter 700 (reference) | 3094.4 | 3097.1 (+0.09%) | 3026.2 (−2.20%) | 7 / 7 / 7 |

Block height with `line-height: 1.5` (the app's preflight value): brand 168, override 168 (0.00%), plain 144 (−14.29%). With `line-height: normal`, the override is 133 against 140 for the brand (−5.00%). That comes from Chromium rounding ascent and descent to whole pixels separately: 15.50 px rounds differently for the two faces. The app does not use `normal`.

**Q5 note (control threshold):** the ≥10% control figure was an estimate. Inter is only 7.5% wider than Arial-class text by the measured ratio (984/915 = 1.0754), so a control without overrides cannot differ by 10% in width for this pair. It measured −6.55%, with one line fewer and −14.3% block height at `line-height: 1.5`. The serif pairing's control differs by −16.1%. The criterion's purpose, showing that the overrides matter, holds. The `xWidthAvg` formula is the best of the three tried and is the one plans 02 and 06 use.

**One fallback face for all weights:** the bold row shows that the single regular-based fallback face Pattern 4 emits stays within 3% for bold text (−2.65%, equal lines). Pattern 4 is unchanged.

## CORS and caching (Q3)

- **Local** (`http://127.0.0.1:54321/storage/v1/object/public/public-assets/<project>/project/branding/<uuid>.woff2`, `Origin: http://localhost:5173`):
  - GET: `200`, `Access-Control-Allow-Origin: *`, `Content-Type: font/woff2`, `cache-control: max-age=31536000, immutable`
  - HEAD: the same headers.
  - OPTIONS (`Access-Control-Request-Method: GET`): `200`, `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS,TRACE,CONNECT`
  - Storage stores the upload's `cacheControl: '31536000, immutable'` (= `STORED_IMAGE_CACHE_CONTROL`) and serves it with a `max-age=` prefix. A test that checks the response header must expect `max-age=31536000, immutable`.
- **Browser** (page on `http://localhost:<free port>`, a cross-origin request to Storage):
  - with `<link rel="preload" as="font" type="font/woff2" crossorigin="anonymous">` + `@font-face`: **1** request (Playwright and CDP agree), `document.fonts.check('16px "Spike Brand"')` = true, face status `loaded`.
  - control without `crossorigin`: **2** requests to the same URL (the preload is not reused), and the font still loads.
- **Cleanup:** the probe object was removed in a `finally`; `list('<project>/project/branding')` returns 0 objects afterwards.
- **Hosted: deferred** to a manual post-deploy check. The staging project host (`https://cofbsatfrdysyphajsky.supabase.co`, from `infra/envs/staging/aws/terraform.tfvars`) is refused by this session's network proxy (HTTP 403 from the agent proxy, not from Supabase). Nothing hosted was created or written. Plan 10 puts the check in the developers' customization docs:

  ```bash
  # After uploading a branding font: replace <ref>, <project> and <file>.
  curl -sI -H 'Origin: https://example.org' \
    'https://<ref>.supabase.co/storage/v1/object/public/public-assets/<project>/project/branding/<file>.woff2' \
    | grep -iE '^(HTTP|access-control-allow-origin|content-type|cache-control)'
  # Expect: 200, access-control-allow-origin: * (or the requesting origin), content-type: font/woff2,
  # cache-control: max-age=31536000, immutable
  ```

## SSR cost and memo decision (Q6)

The p95 is 0.258 ms with an explicit dark scheme and 0.370 ms with a derived dark, against a 2 ms budget. **No memo.** The 6.3 ms first call is a one-time JIT warm-up per server process.

## Plan rewrites

No verdict changes Pattern 1 (selectors) or Pattern 4 (emission and formula). One gap found by the spike is written back into plan 05 (Pattern 5, the reader):

- **219-05-PLAN.md, Task (readWoff2Metrics) `<behavior>`:** added a case for a transformed `hmtx` (version 1), built synthetically, because neither Inter file exercises that branch. Also states the measured Inter numbers (400: `xWidthAvg` 984; 700: 1015) and the rounding (`Math.round` of the weighted mean).

Plans 02, 04 and 06 need no edit. Plan 02's `FALLBACK_FONT_METRICS` takes the bold integers in § Metrics, and its sans and serif local sources stay as written. Plan 06's selectors are the confirmed ones. Plan 09 measures the header bar on `header > div` (the element that carries the `header.background` class); its text already says "the header bar's computed background".
