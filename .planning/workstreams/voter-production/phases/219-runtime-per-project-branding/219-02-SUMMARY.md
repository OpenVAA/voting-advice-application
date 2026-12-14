---
phase: 219-runtime-per-project-branding
plan: 02
subsystem: app-shared / branding schemas
tags: [zod, schema, theme, fonts, validation, tdd]
requires:
  - 219-01 (fallback constants, the xWidthAvg override formula, no culori, no memo)
provides:
  - StoredFontSchema, BrandingAssetPathSchema, BRANDING_ASSET_PATH, FontMetricsSchema; types StoredFont, StoredFontFace, FontMetrics
  - StoredCustomizationSchema members theme (shape only), font, favicon
  - validateStoredCustomization, CustomizationValidationError, StoredCustomizationWriteSchema, reportThemeContrastFailures
  - fontFallbackFace, fontFamilyStack, FALLBACK_FONT_METRICS, SANS_FONT_STACK, SERIF_FONT_STACK, EMOJI_FONT_STACK; types FontFallbackFace, FallbackFontMetrics, FontStyle
  - settings/cssSafe.schema.ts: FontNameSchema, AssetUrlSchema, isSafeAssetUrl, isHttpsUrl (internal leaf, not in the package barrel)
affects: [219-04, 219-05, 219-06, 219-08, 220]
tech-stack:
  added: []
  patterns:
    - "Read schema checks the theme's shape; the write schema (StoredCustomizationWriteSchema) adds the contrast refine"
    - "Anything spliced into CSS url() matches a strict branding path regex, never a free string"
    - "Upload weight rule as one superRefine over weight ranges: overlap in the same style is a duplicate; normal style needs 400+700 static or one variable face covering 400-700"
key-files:
  created:
    - packages/app-shared/src/data/schemas/storedFont.schema.ts
    - packages/app-shared/src/data/schemas/storedFont.schema.test.ts
    - packages/app-shared/src/settings/cssSafe.schema.ts
    - packages/app-shared/src/settings/theme/validateCustomization.ts
    - packages/app-shared/src/settings/theme/validateCustomization.test.ts
    - packages/app-shared/src/settings/theme/fontFallback.ts
    - packages/app-shared/src/settings/theme/fontFallback.test.ts
  modified:
    - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.test.ts
    - packages/app-shared/src/data/schemas/index.ts
    - packages/app-shared/src/settings/staticSettings.schema.ts
    - packages/app-shared/src/settings/theme/index.ts
decisions:
  - "219-02: FontNameSchema and the safe-URL check live in a leaf module, settings/cssSafe.schema.ts. Exporting them from staticSettings.schema.ts, as the plan wrote, closes an import cycle (staticSettings.schema -> validateCustomization -> storedCustomization -> storedFont -> staticSettings.schema) that fails at module init in either entry order"
  - "219-02: a font face's weight range may not overlap another face's in the same style (a static 700 beside a 100-900 variable is refused); the normal style needs 400+700 static or exactly one variable face covering 400-700; italic faces of any kind are optional"
  - "219-02: CustomizationValidationError names a root-level issue '(root)'; the message is 'Refused branding: <path>: <message>; ...'"
  - "219-02: fontFamilyStack('Inter', 'sans') equals app.css's --font-base, which a unit test reads from the file, so the shared stacks cannot drift from the build-time list before plan 06 switches the Vite plugin to them"
metrics:
  duration: ~35 min
  completed: 2026-12-14
  tasks: 3
  files: 12
---

# Phase 219 Plan 02: Branding Schemas, Write-Side Validator and Fallback Maths Summary

app-shared now holds the stored shape of per-project branding and its single write-side guard. `StoredCustomizationSchema` gains top-level `theme` (shape only), `font` and `favicon`. `StoredFontSchema` is a strict discriminated union: woff2 uploads under `<uuid>/project/branding/<uuid>.woff2` with the 400/700-or-variable rule, or an https stylesheet. `validateStoredCustomization` refuses bad branding and names each path, including scheme, pair and ratio for contrast. `fontFallbackFace` reproduces the spike's Inter overrides (107.54 / 90.08 / 22.43 / 0). Nothing is served differently.

## Tasks

| Task | Name | Commits (RED, GREEN) | Files |
|------|------|----------------------|-------|
| 1 | StoredFontSchema and the three new customization members | a06800c68, 63013b8f1 | storedFont.schema(.test).ts, storedCustomization.schema(.test).ts, data/schemas/index.ts, staticSettings.schema.ts, cssSafe.schema.ts |
| 2 | validateStoredCustomization, with the contrast refine shared | 92d4fecf0, 6fc9cde6f | validateCustomization(.test).ts, theme/index.ts, staticSettings.schema.ts |
| 3 | fontFallbackFace and the shared font-family stacks | 3c083ea94, e5fdafbc4 | fontFallback(.test).ts, theme/index.ts |

Each RED run failed for the expected reason before its GREEN commit. Tasks 1, 2 and 3 failed on the missing module, and Task 1's customization file also had 10 failing cases.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Import cycle broken with a leaf module.**
- **Found during:** Task 1, while wiring Task 2's import of `reportThemeContrastFailures` into `staticSettings.schema.ts`.
- **Issue:** The plan exports `FontNameSchema` from `staticSettings.schema.ts` for `storedFont.schema.ts`, and has `staticSettings.schema.ts` import the contrast refine from `validateCustomization.ts`, which imports `storedCustomization.schema.ts`. That closes a cycle, and both schemas read their imports at module top level, so it fails at module init with a TDZ error whichever module loads first.
- **Fix:** `FontNameSchema`, `AssetUrlSchema`, `isSafeAssetUrl` (and a split-out `isHttpsUrl`) moved unchanged into `packages/app-shared/src/settings/cssSafe.schema.ts`, and both schemas import them from there. 219-PATTERNS.md names this option ("or move it to a shared module and import it in both places"). The regex still exists once.
- **Acceptance effect:** `grep -c "export const FontNameSchema" staticSettings.schema.ts` is 0, not 1. The no-copy criterion (the charset regex once outside tests) holds. The `reportThemeContrastFailures` key link (staticSettings.schema.ts imports it from `./theme/validateCustomization`) holds.
- **Commit:** 63013b8f1

**2. [Rule 1 - Bug, test] Upper-case path case.** The first version of the case upper-cased the project uuid, which has no letters, so the path stayed valid. The case now upper-cases the file uuid. Fixed before the GREEN commit.

**3. Commit tag.** The repo's tag is the `[package]` suffix (as in 525903684 and 170e35938), not the plan's `[app-shared]`. Every code commit carries `[package]`.

**4. A targeted E2E run despite "No E2E run".** Following the operator brief (one targeted green run after the last code commit), one a11y-smoke run was made. The frontend's build-time `StaticSettingsSchema` validation now goes through the restructured modules. See § E2E.

### Rule interpretations recorded

- **Weight overlap:** "no duplicate weight/style" is enforced as "no two faces with intersecting weight ranges in the same style". A static face is the range [w, w]. This also refuses a static 700 beside a normal 100-900 variable face, which would otherwise be two `@font-face` rules for the same weight.
- **Variable faces:** "exactly one face is variable" counts the normal style only, so an italic variable face beside a normal one is allowed (italics are optional).
- **Stylesheet URL:** this is the same check as `isSafeAssetUrl` plus `https:` only, so same-origin paths are refused for a stylesheet font.

## Checks

- `yarn workspace @openvaa/app-shared test:unit`: 26 files, 471 tests passed (was 23 files / 395 at 219-01; 449 after Task 1, 460 after Task 2).
- `yarn workspace @openvaa/app-shared typecheck`: exit 0. `yarn workspace @openvaa/app-shared lint`: clean.
- `yarn build --filter=@openvaa/app-shared`: exit 0. The built barrel loads (no cycle), and `fontFallbackFace` on Inter returns 107.54 / 90.08 / 22.43 / 0.
- `yarn test:unit` (all workspaces): 27/27 turbo tasks successful.
- `yarn lint:check` exit 0; `yarn format:check` exit 0.
- `yarn workspace @openvaa/frontend check`: 2744 files, 0 errors, 0 warnings.
- `yarn assert:comment-hygiene`: 2943 files scanned, 0 violations.
- `grep -c "node:" packages/app-shared/src/settings/theme/fontFallback.ts`: 0.

## E2E

The plan expected no served change ("E2E deltas: none (no served change)"). One targeted run after the last code commit confirms it:

| Run dir | Head | Project | Result | Baseline (221-full-2, 358deb2da) | Delta |
|---------|------|---------|--------|----------------------------------|-------|
| `tests/e2e-runs/219-02-a11y-smoke` | e5fdafbc4 | a11y-smoke | 24/24 passed (26/26 with data-setup-base and data-teardown-base), 0 unexpected, 0 flaky, 0 skipped, exit 0, no VOID marker, preflight 1/0 | 24 | 0 |

There are no new or rewritten E2E tests, so no red-first run applies. There are no title pins and no new storage keys (`privacyAllowlists.ts` is untouched).

## Known Stubs

None. The new members are read by no served code yet. Plans 04 and 06 consume them.

## Threat Flags

None beyond the plan's register. T-219-01 and T-219-02 are mitigated in `storedFont.schema.ts` and `cssSafe.schema.ts`, with tests refusing `)`, `"`, `;`, `'`, `..`, non-woff2, upper-case hex, http, `javascript:` and whitespace. T-219-04 is mitigated in `validateCustomization.ts`.

## Requirements

BRAND-02 and BRAND-04 stay open. This plan provides their schemas and the write-side validator. Serving (plans 04/06) and the read-side drop (plan 04) close them.

## Self-Check: PASSED

- FOUND: storedFont.schema.ts, cssSafe.schema.ts, validateCustomization.ts, fontFallback.ts, tests/e2e-runs/219-02-a11y-smoke/results.json
- FOUND: commits a06800c68, 63013b8f1, 92d4fecf0, 6fc9cde6f, 3c083ea94, e5fdafbc4
