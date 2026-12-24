# Phase 217: Theme Derivation Foundation - Research

**Researched:** 2026-12-12
**Domain:** colour derivation (OKLCH, WCAG 2.x contrast), daisyUI 5 / Tailwind 4 theme variables, Vite build-time transform, Tailwind utility emission
**Confidence:** HIGH (every claim below was read from the tree or computed on it; the derivation constants were prototyped against today's palette)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- D-01: drift accepted; default base-200, base-300 and line-color come from the generic derivation, not pinned to today's hex. ROADMAP SC1 amended.
- D-02: changed default screenshots regenerated in Phase 217, in the visual container only; a before/after table (variable, old hex, new hex, contrast of each pair) is recorded for review. No plan closes with a red visual project.
- D-03: inputs per scheme: `primary`, `secondary`, `accent`, `neutral`, `base-100`, `warning`, optional `tint` (defaults to `primary`), `overrides` (pin any derived variable). `staticSettings.colors` takes this shape. Derivation maths are discretion; the default may set `tint` to today's teal.
- D-04: success, info, error stay aliases of primary, accent, warning (and their `*-content`).
- D-05: `deriveTheme` only chooses or adjusts `*-content`; brand inputs are never altered; a failing brand pair rejects the whole input with an error naming the scheme, the pair and the measured ratio; the check is exported for Phase 220.
- D-06: the pair table (text 4.5:1, non-text 3:1, `--line-color` exempt), applied to derived values and overrides alike; unit tests run passing and rejected cases in both schemes.
- D-07: overrides are checked; a rejected override names itself.
- D-08: dark inputs optional; derived from light by OKLCH lightness mapping, hue kept, then the same check. The default keeps explicit dark inputs.
- D-09: dark `--line-color`, `--progress-color`, `--progress-label-color` emitted under `@media (prefers-color-scheme: dark) { :root:not([data-theme]) }`, keeping `[data-theme='dark']`; from the derived palette through the shared map.
- D-10: one exported brand-key-to-CSS-variable map in app-shared replaces `THEME_DECLARATIONS`; each daisyUI colour variable set exactly once per scheme, enforced by a test against `app.css`.
- D-11: font weights collapse to 400/700; rewrite 9 `font-medium` and 6 `font-semibold`; a guard fails on any `font-*` weight class with no utility.

### Claude's Discretion
Derivation maths; content-colour strategy; module layout under `packages/app-shared/src/settings/theme/`; whether the colour utilities move now; whether `ensureColors` takes the resolved base-300 now or in 219. No new runtime dependency; `culori` fallback only.

### Deferred Ideas (OUT OF SCOPE)
Runtime theme emission, `ProjectTheme`, the customization `theme` schema (219); `headerStyle` move (218/219).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| THEME-01 | Brand inputs → full light and dark palette by one pure app-shared function, used by build-time and runtime theme | § Derivation rule, § Architecture Patterns 1-2; runtime use is Phase 219, this phase ships the function and the build-time use |
| THEME-02 | WCAG 2.1 AA in both schemes, unfixable input rejected naming the pair, unit-tested over a pair table | § Contrast pair table, § Rejection contract |
| THEME-03 | One deliberate font-weight set; no dead `font-*` class | § Font utilities |
| THEME-04 | One shared map from brand keys to CSS variables; no variable unset or set twice | § Variable map |
</phase_requirements>

## Summary

The build-time theme today is a splice: `apps/frontend/vite.instanceTheme.ts` writes `staticSettings.colors` (nine required hex values per scheme, six optional `*-content`) into the two `@plugin 'daisyui/theme'` blocks of `apps/frontend/src/app.css` through `THEME_DECLARATIONS`, which maps one key to one or two daisyUI variables (`primary` → `--color-primary` and `--color-success`). The light `--line-color` is written into the `:root, [data-theme='light']` block and the dark one into `[data-theme='dark']`, which never matches (no code sets `data-theme`; dark mode is daisyUI's `prefersdark` media query, `:root:not([data-theme])` inside `@media (prefers-color-scheme: dark)`, verified in `node_modules/daisyui/theme/index.js` and the built CSS). So the dark divider colour today is the light `#d9d9d9`.

Today's ladder is not arbitrary. Measured: light base-200 and base-300 sit at WCAG luminance ratios 1.11:1 and 1.25:1 from base-100, both at OKLCH hue ~204 (a teal-cyan); dark base-200 is 1.12:1 and base-300 1.32:1 from black at hue ~200-214 with chroma under 0.007; both line colours are achromatic at ~1.4:1. A rule that solves OKLCH lightness for a target contrast ratio against base-100, with chroma `min(tintChroma, α·L)` at the tint's hue, reproduces the light ladder to one hex step and the line colour exactly (prototype below). The drift D-01 accepts is therefore small: light base-200 `#e8f5f6`→`#e8f6f7`, base-300 `#d1ebee`→`#d1ebed`; dark base-200 `#101212`→`#101111`, base-300 `#1f2324`→`#1b1e1f`, dark line `#262626`→`#272727` (and the dark line is newly applied, D-09).

Every `*-content` today is black or white, chosen as the higher-contrast of the two; `base-content` equals `neutral` in both schemes. Choosing the higher-contrast of black and white always reaches at least 4.58:1 (the worst case is a mid-luminance colour, where both reach √21 ≈ 4.58), so no lightness walk is ever needed for a content colour on an opaque brand colour; the walk is unnecessary code and is omitted.

**Primary recommendation:** put sRGB/hex/luminance/contrast and a ~60-line OKLCH module in `packages/app-shared/src/utils/color/`, and `deriveTheme`, the pair table, the variable map and the input schema in `packages/app-shared/src/settings/theme/`. Rewire `vite.instanceTheme.ts` to write `themeDeclarations(deriveTheme(colors))` into the same blocks it writes today, plus the new dark media block. Keep `app.css`'s literals equal to the derived default so the existing "shipped settings leave `app.css` byte-identical" test keeps proving the plugin and the file agree.

## Standard Stack

No new dependency. Everything used is already in the tree:

| Item | Where | Use |
|------|-------|-----|
| `luminance`, `setLuminance` | `apps/frontend/src/lib/utils/color/luminance.ts` | WCAG 2.x relative luminance (0.03928 threshold, the WCAG 2.x text) |
| `calcContrast`, `adjustContrast` | `apps/frontend/src/lib/utils/color/adjustContrast.ts` | contrast ratio with the 0.05 flare term; entity colour adjustment (`ensureColors`) |
| `parseColorString`, `rgbToHex`, `RGB` | same dir | hex/rgb parsing; `parseColorString` imports `log` from `@openvaa/app-shared` (inside app-shared use `../../logging/logger`) |
| `HexColorSchema` (private) | `packages/app-shared/src/settings/staticSettings.schema.ts:7` | six-digit hex; export it or move it with the theme schema |
| daisyUI 5.8.2, Tailwind 4.3.3 | catalog | variables read through `var(--color-*)`; `@theme` (never `@theme inline`) |
| `@tailwindcss/node` | installed | not needed by the recommended font guard (§ Font utilities) |

OKLab/OKLCH matrices: Björn Ottosson's published sRGB↔OKLab matrices (the same ones CSS Color 4 uses). Gamut handling: reduce chroma until the sRGB channels are in [0,1] (binary search on C); the ladder uses chroma ≤ 0.03, always in gamut, so the clamp only matters for the derived dark brand colours (D-08).

## Architecture Patterns

### Module layout (recommended)

```
packages/app-shared/src/utils/color/
  rgb.ts            RGB type                         (moved from the frontend)
  rgbToHex.ts                                        (moved)
  parseColorString.ts                                (moved; logger import made relative)
  luminance.ts      luminance, setLuminance          (moved)
  adjustContrast.ts adjustContrast, calcContrast     (moved)
  oklch.ts          hexToOklch, oklchToHex (gamut clamp)   (new)
  index.ts          barrel
packages/app-shared/src/settings/theme/
  themeKeys.ts      THEME_INPUT_KEYS, PALETTE_KEYS, types (ThemeColorInput, ThemeInput, ResolvedPalette, ResolvedTheme)
  themeVariables.ts THEME_VARIABLES (PaletteKey → CSS variable), themeDeclarations(palette)
  contrastPairs.ts  THEME_CONTRAST_PAIRS, checkThemeContrast(palette, scheme) → ContrastFailure[]
  deriveTheme.ts    deriveTheme(input) → ResolvedTheme, ThemeContrastError
  themeInput.schema.ts ThemeColorInputSchema, ThemeInputSchema (zod, strict)
  index.ts
```

`toHexColor.ts` (+ test), `parseColors.ts`, `ensureColors.ts` (+ test) and `PreviewColorContrast.svelte` stay in the frontend: they are frontend-specific (data `Colors`, a component, `HEX_COLOR` used by the frontend's own writers) and import the moved maths from `@openvaa/app-shared`. The moved five have no importer outside `apps/frontend/src/lib/utils/color/` except `tests/tests/utils/nonTextContrast.ts` (imports `luminance` by relative path into the frontend; the tests workspace already imports `@openvaa/app-shared` elsewhere, e.g. `voter-locale-prefix.spec.ts:17`).

### Pattern 1: Derive from inputs, emit plain data
`deriveTheme(input: ThemeInput): ResolvedTheme` where `ResolvedTheme = { light: ResolvedPalette; dark: ResolvedPalette }` and `ResolvedPalette = Readonly<Record<PaletteKey, string>>` (lowercase `#rrggbb`). No classes, no functions in the output: Phase 219 passes it through `+layout.ts` load data.

### Pattern 2: One map, two writers
`THEME_VARIABLES: Readonly<Record<PaletteKey, string>>` gives one CSS variable per palette key (the alias keys `success`, `info`, `error` and their contents are palette keys of their own, so the map is one-to-one). `themeDeclarations(palette)` returns `Array<[variable, hex]>` in map order. The Vite plugin uses it now; `ProjectTheme` uses it in 219.

### Pattern 3: Check, never clamp, the given values
Brand inputs and overrides are measured, never adjusted (D-05). Content colours are chosen. A failing pair throws `ThemeContrastError` carrying `failures: ContrastFailure[]` (plain data: `scheme`, `foreground`, `background`, `ratio`, `minimum`, `kind: 'text' | 'non-text'`, `override?: PaletteKey`), and its message names the first failure: `deriveTheme: the light scheme fails 'warning' on 'base-300': 4.12:1, below 4.5:1`. For an override: `… (override 'base-300')`. For a derived dark scheme: scheme label `dark (derived)`.

### Anti-patterns
- A second hand-written list of `--color-*` names anywhere (Pitfall 1). The plugin test iterates `THEME_VARIABLES`.
- `color-mix()` or relative colour syntax for anything contrast-relevant (STACK.md): the values must be concrete hex so they can be checked in TS.
- `@theme inline` (STACK.md).

## Derivation rule (recommended constants, prototyped)

Per scheme, from `base-100` (B), `tint` (T, default `primary`), `neutral` (N):

| Output | Rule |
|--------|------|
| `base-200` | OKLCH hue of T, chroma `min(C(T), 0.015·L)`, lightness solved (bisection, 40 steps) so `contrast(base-200, B) = 1.11`; darker than B when B is light (luminance ≥ 0.18), lighter when B is dark |
| `base-300` | as base-200 with ratio 1.25 and chroma factor 0.03 |
| `line-color` | achromatic (chroma 0), ratio 1.4 against B, same direction |
| `*-content` (primary, secondary, accent, neutral, warning) | `#000000` or `#ffffff`, whichever has the higher contrast on the colour (≥ 4.58:1 always) |
| `base-content` | N (passes by the table, which requires N as text on base-100/200/300 at 4.5:1) |
| `success`, `info`, `error` (+ content) | primary, accent, warning (+ content) (D-04) |
| `progress-color`, `progress-label-color` | N (today `var(--color-neutral)`; equal rendering) |
| overrides | replace the derived value of their key; then the whole palette is checked |

Prototype output (Node, Ottosson matrices, today's inputs; the default `tint` set to today's base-300 hex, i.e. today's teal):

| Scheme | Variable | Today | Derived | Ratio to base-100 |
|--------|----------|-------|---------|-------------------|
| light | base-200 | `#e8f5f6` | `#e8f6f7` | 1.108 |
| light | base-300 | `#d1ebee` | `#d1ebed` | 1.249 |
| light | line-color | `#d9d9d9` | `#d9d9d9` | 1.41 |
| dark | base-200 | `#101212` | `#101111` | 1.110 |
| dark | base-300 | `#1f2324` | `#1b1e1f` | 1.252 |
| dark | line-color | `#262626` (never applied; `#d9d9d9` shown) | `#272727` | 1.41 |

With `tint` = primary instead the light ladder turns blue (`#eff3fe`, `#dee6fa`): a visible change. Recommended default: light `tint: '#d1ebee'`, dark `tint: '#1f2324'` (today's teal) — D-03 allows it, and it keeps the visual drift at one hex step. Every other default value (brand colours, contents, base-content) derives to exactly today's literal.

Contrast margins after derivation (today's brand inputs): the lowest text pair is light secondary on base-300 ≈ 4.60:1 and dark warning on base-300 rises from 4.56 to ≈ 4.8 (the dark base-300 gets darker). Every pair in the table passes; the unit tests pin this.

**Dark derived from light (D-08):** dark `base-100` = OKLCH L `1 − L(light base-100)` at the light base-100's hue and chroma ≤ 0.01 (white → black); dark tint = light tint's hue with chroma ≤ 0.01; each brand colour keeps its hue, starts at `L' = 1 − L`, and its L is raised (or lowered, if the dark base is light) in 0.01 steps until it reaches 4.5:1 as text on the derived dark base-300 and 3:1 on base-100, with chroma clamped into gamut at each step; if L reaches 1 (or 0) without passing, the input is rejected naming `dark (derived)`. Then the ladder and contents are derived as for any scheme and the same check runs. With today's light inputs this yields a dark palette that passes the table (the light primary `#2546a8`, L 0.43, maps to L ≥ 0.66).

## Contrast pair table (D-06, per scheme)

| Kind | Minimum | Foreground | Background |
|------|---------|-----------|------------|
| text | 4.5 | `X-content` | `X`, for X in primary, secondary, accent, neutral, warning, success, info, error |
| text | 4.5 | `base-content` | base-100, base-200, base-300 |
| text | 4.5 | X | base-100, base-200, base-300, for X in primary, secondary, accent, neutral, warning, success, info, error |
| text | 4.5 | `progress-label-color` | base-100 |
| non-text | 3 | X | base-100, for X in primary, secondary, accent, neutral, warning, `progress-color` |
| exempt | — | `line-color` | — |

The alias rows (success, info, error) and the two progress rows extend D-06's literal list so that an override of an alias or a progress variable cannot slip a failing pair through (D-06's own last bullet, D-07). With the defaults they duplicate primary/accent/warning/neutral rows and pass identically. The ratio is computed with the moved `calcContrast` (WCAG 2.x, flare 0.05) and compared unrounded (`ratio < minimum` fails; 4.499 fails).

## Variable map (THEME-04)

`THEME_VARIABLES` (23 keys): the 20 daisyUI colour variables `--color-{primary, primary-content, secondary, secondary-content, accent, accent-content, neutral, neutral-content, base-100, base-200, base-300, base-content, info, info-content, success, success-content, warning, warning-content, error, error-content}` and the three custom `--line-color`, `--progress-color`, `--progress-label-color`. The daisyUI blocks of `app.css` declare exactly those 20 `--color-*` today (read: lines 14-34, 43-63). The plugin writes the 20 into the daisyUI block of each scheme and the 3 into the custom blocks: light `:root, [data-theme='light']`; dark both `[data-theme='dark']` and a new `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { … } }` block (D-09). `--control-edge-color: var(--color-secondary)` stays a reference in the light/`:root` block and is not a palette key (it follows the scheme through `--color-secondary`).

Exactly-once test (D-10): for each scheme, the set of `--color-*` names declared in the daisyUI block equals the set of map values starting with `--color-`, each occurring once; each custom block declares each custom map variable once. The plugin already throws on a missing or duplicated declaration; the test adds the "nothing unmapped" direction.

Specificity of the new dark block: `:root:not([data-theme])` is (0,2,0) inside the media query and the block is unlayered and after `:root, [data-theme='light']` (0,1,0), so it wins in dark without any `!important`.

## Settings shape

`StaticSettings.colors` becomes `{ light: ThemeColorInput; dark?: ThemeColorInput }` with `ThemeColorInput = { primary, secondary, accent, neutral, 'base-100', warning: string; tint?: string; overrides?: Partial<Record<DerivedKey, string>> }` where `DerivedKey` is every palette key that is not an input key. The schema is strict; `StaticSettingsSchemaParity` keeps type and schema equal. `StaticSettingsSchema` gains a `superRefine` on `colors` that runs `deriveTheme` and reports each `ContrastFailure` as an issue at `['colors', scheme]`, so `resolveStaticSettings` (and through it the app-shared tsup build with an instance overlay) fails naming the pair. The shipped `staticSettings.ts` keeps explicit dark inputs (D-08). An `instance/staticSettings.json` overlay is deep-merged, so an overlay cannot remove the shipped dark inputs: a deployment that changes only its light inputs keeps the shipped dark ones. That is correct for this phase (the default gives explicit dark inputs); derived dark is exercised by unit tests and by Phase 219's stored theme, which is not merged over the shipped dark.

Existing overlays that set `base-200`, `base-300`, `line-color` or a `*-content` key at the top level of a scheme now fail the strict schema with "Unrecognized key"; they move under `overrides`. `instance/README.md`'s example (`"primary-content": "#ffffff"`) changes accordingly.

## Consumers of `staticSettings.colors`

| Site | Today | Change |
|------|-------|--------|
| `apps/frontend/vite.instanceTheme.ts` | splices `colors` via `THEME_DECLARATIONS` | writes `themeDeclarations(deriveTheme(colors)[scheme])` |
| `apps/frontend/src/routes/+layout.svelte:244-245` | `staticSettings.colors.*['base-300']` | `STATIC_THEME.*['base-300']` |
| `apps/frontend/src/lib/utils/color/ensureColors.ts:6-7` | `staticSettings.colors?.*?.['base-300'] ?? '…'` | `STATIC_THEME.*['base-300']` (no fallback needed: `deriveTheme` always yields it) |
| `ensureColors.test.ts:14-15` | same | same |
| `packages/app-shared/src/settings/staticSettings.schema.test.ts:48-92` | content-key tests | rewritten for the input shape |
| `resolveStaticSettings.test.ts:24-27` | overlays `light.primary` | still valid (primary is an input) |
| docs: `apps/docs/.../frontend/styling/+page.md:17-44`, `configuration/static-settings/+page.md:10`, `instance/README.md:28-48` | describe the old shape and "change both places" | describe inputs, derivation and the contrast guarantee |

`STATIC_THEME` is a new frontend module (`apps/frontend/src/lib/utils/color/staticTheme.ts`) exporting `deriveTheme(staticSettings.colors)`. `ensureColors` keeps reading the static base-300 in this phase; Phase 219 passes the project's resolved base-300 (ARCHITECTURE knock-on). This is the discretion call: the signature change belongs with the runtime theme that makes the background vary.

## Font utilities (THEME-03)

`app.css` `@theme` clears `--font-weight-*` and `--font-*` and declares `--font-weight-normal: 400`, `--font-weight-bold: 700`, `--font-base`, `--font-emoji`. Usage counted under `apps/frontend/src`: `font-bold` 68, `font-normal` 15, `font-medium` 9, `font-semibold` 6, `font-mono` 2, `font-base` 2 (`@apply`), `font-emoji` 1. The built CSS (`apps/frontend/build/client/_app/immutable/assets/0.*.css`) has a `.font-bold` rule and no `.font-medium`, `.font-semibold` or `.font-mono` rule. So `font-mono` (`JobDetails.svelte:99`, `CopyLinkDialog.svelte:137`) is a third dead class that SC4 ("no `font-*` class under `apps/frontend/src` emits nothing") covers, beyond D-11's weights.

Sites: `font-semibold` — `WarningMessages.svelte:31`, `InfoMessages.svelte:30`, `FeatureJobs.svelte:83,104` (all `h3`), `question-info/+page.svelte:198` (a `span` label), `:220` (`h3`); `font-medium` — `JobDetails.svelte:89` (badge), `:118,120,123,125,129,131,144` (`span`s), `question-info/+page.svelte:228` (`span`). `app.css` `@layer base` gives every `h3` `font-bold` (`@apply text-lg font-bold`), so the five `h3` sites render at 700 today and become `font-bold`; every `span` and the badge render at the inherited 400 today and become `font-normal`. Choosing by the weight each site renders at today is the reading of D-11 under which nothing renders differently (the alternative, promoting the label spans to bold, would change pixels in the Admin App for a type-scale decision the context did not take).

Guard (recommended): a Vitest test in the frontend (node environment) that collects every `font-<name>` token in class contexts under `apps/frontend/src` (`.svelte`, `.ts`, `.css` `@apply`), excluding CSS property names (a token followed by `:`, such as `font-variant-emoji:`), and fails for any `<name>` that is not a `--font-weight-<name>` or `--font-<name>` declared in `app.css`'s `@theme` block, naming the file, line and class. It reads the allowed set from `app.css` itself, so adding a weight to the theme is the one way to allow a class. Compiling with `@tailwindcss/node` would be more literal but loads daisyUI and the whole source scan in a unit test; the source-token rule is exact for this theme because every `font-*` utility Tailwind generates from the theme is `--font-weight-*` or `--font-*` (family), and the arbitrary forms (`font-[…]`) are excluded by the token pattern.

## Visual and E2E impact

- `visual-regression` (opt-in, `PLAYWRIGHT_VISUAL=1`, four light-scheme baselines under `tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/`, `threshold: 0.2`, `maxDiffPixels: 200`). One-step hex changes in base-200/300 are probably within the per-pixel threshold, but D-02 requires the baselines to be regenerated in the phase: `tests/scripts/visual-container.sh --update-snapshots-all`, then a check run. Prerequisites (script header): `yarn build`, `yarn db:start`, `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0`, Docker running, the pinned image present locally (the script refuses to pull; exit 4).
- `a11y-smoke`, `contestant-a11y-scan`, `contestant-entry-scan`: axe `color-contrast` in both schemes on every scanned surface; `contestant-a11y-scan`, `contestant-entry-scan` and `voter-prefs-tracking` (via `contestant-terms-tracking.spec.ts`) also measure SC 1.4.11 control edges with `tests/tests/utils/nonTextContrast.ts`, which imports the moved `luminance`.
- `voter-dark-mode`: asserts the media match only; the D-09 divider change is visual, not asserted.
- No spec pins a palette hex (searched `tests/tests` for every ladder hex and its `rgb()` form). `organizationDetail.fixture.ts` reads `bg-base-300` computed at runtime.
- Last full run: `tests/e2e-runs/s936-on-stack-1`, 1027 passed, exit 0, at `b091db6a8`, which is 46183e4b2 (this branch's base) plus two commits that change no spec or project (stack-slot infrastructure). Its per-project counts are the baseline; the first E2E plan confirms them with `npx playwright test -c tests/playwright.config.ts --list` on this branch.

## Common Pitfalls

1. **A stale app-shared `dist/`.** The frontend resolves `@openvaa/app-shared` to `dist/`; after any app-shared edit run `yarn build --filter=@openvaa/app-shared` before frontend tests, `check` or E2E (the visual script's header says the same).
2. **Two sources of contrast truth.** Leaving copies of `luminance`/`calcContrast` in the frontend after app-shared has them. The frontend copies are deleted in the plan that switches their importers.
3. **`superRefine` order.** A strict-key or hex failure must be reported before the contrast refine runs (zod runs refinements only on a successful inner parse; keep the refine on the `colors` object).
4. **Byte-identity test.** `vite.instanceTheme.test.ts` "returns app.css byte-for-byte unchanged with the shipped settings" fails until `app.css` carries the derived literals; update `app.css` in the same commit as the plugin.
5. **Dark custom variables.** Adding the media block without keeping `[data-theme='dark']` breaks D-09; adding it before the light block loses the cascade.
6. **Comment hygiene.** No `D-NN`, phase narrative or planning paths in comments (`yarn assert:comment-hygiene`).

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | Vitest (app-shared project via root `vitest.config.ts`; frontend `apps/frontend/vitest.config.ts`, jsdom, with node-environment files at the app root); Playwright + axe for E2E; the visual container for screenshots |
| Quick run | `yarn workspace @openvaa/app-shared test:unit`, `cd apps/frontend && yarn vitest run <paths>` |
| Full unit | `yarn test:unit` |
| Targeted E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-NN-<project> --no-db-reset --no-watch --project <project>'` |
| Full E2E | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-full --no-db-reset --no-watch'` (final plan only), judged against `s936-on-stack-1` (1027) with summed deltas (expected 0: the phase adds no E2E test) |
| Visual | `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/217-visual-rebaseline --update-snapshots-all`, then `--run-dir tests/e2e-runs/217-visual-check` |

### Requirement → test map

| Req | Behaviour | Test | Type |
|-----|-----------|------|------|
| THEME-01 | default inputs derive the documented palette; derived dark from light inputs passes; output is plain lowercase hex | `packages/app-shared/src/settings/theme/deriveTheme.test.ts` | unit |
| THEME-01 | the build writes the derived palette; shipped settings leave `app.css` byte-identical; a changed input changes only its derived variables | `apps/frontend/vite.instanceTheme.test.ts` | unit |
| THEME-02 | pair table passes and rejects, both schemes, naming scheme/pair/ratio, overrides named | `contrastPairs.test.ts`, `deriveTheme.test.ts` | unit |
| THEME-02 | an overlay with a failing brand colour fails `resolveStaticSettings` naming the pair | `resolveStaticSettings.test.ts` | unit |
| THEME-02 | axe colour contrast in both schemes on the real pages | `a11y-smoke`, `contestant-a11y-scan`, `contestant-entry-scan` | E2E |
| THEME-03 | no `font-*` class without a theme utility | `apps/frontend/fontUtilities.test.ts` | unit (guard) |
| THEME-04 | every map variable declared exactly once per scheme block; no `--color-*` in a daisyUI block outside the map | `vite.instanceTheme.test.ts` | unit |
| D-02 | baselines regenerated, check run green | `visual-regression` in the container | visual |

Wave 0: none — every framework is installed; new test files are created by their tasks (TDD).

## Open Questions (RESOLVED)

1. **Move the colour utilities now?** RESOLVED: move the five pure modules (`rgb`, `rgbToHex`, `parseColorString`, `luminance`, `adjustContrast`) into `packages/app-shared/src/utils/color/`; `deriveTheme` needs them and a second copy would be a second source of contrast truth. `toHexColor`, `parseColors`, `ensureColors`, `PreviewColorContrast` stay in the frontend and import from app-shared.
2. **`ensureColors` background now or in 219?** RESOLVED: now it reads the static derived base-300 (`STATIC_THEME`); the parameter for a project's base-300 lands with the runtime theme in 219.
3. **Default tint?** RESOLVED: today's teal (light `#d1ebee`, dark `#1f2324`), keeping the drift at one hex step.
4. **Content-colour strategy?** RESOLVED: black or white by higher contrast; no lightness walk (always ≥ 4.58:1).
5. **`font-mono`?** RESOLVED: SC4 covers every `font-*` class; `font-mono` emits nothing, so its two sites drop the class (no rendering change), and the guard covers family classes too.
6. **Progress variables as hex or `var(--color-neutral)`?** RESOLVED: hex from the palette (D-09 "from the derived palette"); equal rendering.

## Sources

- Repo, read directly: `apps/frontend/vite.instanceTheme.ts`, `vite.instanceTheme.test.ts`, `vite.config.ts`, `src/app.css`, `src/routes/+layout.svelte`, `src/lib/utils/color/*`, `packages/app-shared/src/settings/staticSettings{,.type,.schema,.schema.test}.ts`, `resolveStaticSettings{,.test}.ts`, `packages/app-shared/tsup.config.ts`, `tests/playwright.config.ts`, `tests/scripts/visual-container.sh`, `tests/tests/utils/{axeScan,nonTextContrast}.ts`, `tests/tests/fixtures/shared/theme.fixture.ts`, `node_modules/daisyui/theme/index.js`, the built CSS under `apps/frontend/build/client/_app/immutable/assets/`, the three folded todos, the workstream research files.
- Prototype: a Node script implementing the rule above on today's inputs (Ottosson matrices, WCAG 2.x luminance); its output is the table in § Derivation rule.
