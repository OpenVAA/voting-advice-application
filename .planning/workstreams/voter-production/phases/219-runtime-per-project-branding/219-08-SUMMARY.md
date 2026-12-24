---
phase: 219-runtime-per-project-branding
plan: 08
subsystem: dev-seed
tags: [branding, dev-seed, writer, customization, templates, tdd]
status: complete
requires:
  - 219-02 (validateStoredCustomization, CustomizationValidationError, ThemeInput)
  - 219-05 (readWoff2Metrics, branding assets, admin-client branding methods)
provides:
  - packages/dev-seed/src/brandingAssets.ts — BRANDING_ASSETS_DIR, TemplateImageRef, TemplateFontFaceRef, TemplateUploadFont, TemplateCustomization, PlaceBrandingAsset, resolveBrandingAssets
  - Writer Pass 0c (resolve against placeholder paths + validateStoredCustomization before any write) and Pass 5b (remove old branding objects, upload, validate again, replace the column whole)
  - buildMinimal `customization` option
  - perm-branding template with PERM_BRANDING_THEME, PERM_BRANDING_FONT_FAMILY, PERM_BRANDING_CUSTOMIZATION (re-exported from templates/index.ts)
  - e2e/base `customization: {}`
affects: [219-09, 219-10]
tech-stack:
  added: []
  patterns:
    - "A template names branding assets by file; one resolver turns refs into stored paths through a `place` callback, used once with placeholders (validate before write) and once with uploads (write)"
key-files:
  created:
    - packages/dev-seed/src/brandingAssets.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-branding.ts
    - packages/dev-seed/tests/writerCustomization.test.ts
    - packages/dev-seed/tests/templates/perm-branding.test.ts
  modified:
    - packages/dev-seed/src/writer.ts
    - packages/dev-seed/src/templates/_helpers/buildMinimal.ts
    - packages/dev-seed/src/templates/index.ts
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/tests/writerSettingsValidation.test.ts
    - packages/dev-seed/README.md
decisions:
  - "219-08: each distinct asset file is read and uploaded once per write, even when two members name it"
  - "219-08: a row takes part in the customization passes only when it has an own `customization` key; the generator's synthetic row (count 1, no built-in uses it) carries `customization: {}` and so clears the column"
  - "219-08: perm-branding leaves `openForVoters` undeclared (project openness untouched), like every buildMinimal perm"
metrics:
  duration: about 25 min of execution plus a 65-min targeted E2E run
  completed: 2026-12-14
  tasks: 3 of 3
  files: 10
---

# Phase 219 Plan 08: dev-seed customization write path, perm-branding and an unbranded e2e/base Summary

The dev-seed writer now writes a template's `app_settings.customization`: Pass 0c resolves the asset refs against placeholder branding paths, reads the regular face's metrics and runs `validateStoredCustomization` before anything is written, refusing with the template's name and every failing path; Pass 5b removes the project's old branding objects, uploads each asset once, validates again with the real paths and replaces the column whole. `perm-branding` is the branded dataset for plan 09, and `e2e/base` pins `customization: {}`.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | eae04b0cb | test(219-08): add failing tests for the writer's customization passes [dev-seed] |
| 1 GREEN | 9e2dd7b4f | feat(219-08): the writer validates and writes a template's customization [dev-seed] |
| 2 RED | b41a3833f | test(219-08): add failing tests for perm-branding and the empty base customization [dev-seed] |
| 2 GREEN | d4fe5ccaf | feat(219-08): perm-branding template and an empty customization for e2e/base [dev-seed] |
| 3 | none | run artefacts only: `tests/e2e-runs/219-08-perm-closed-project` |

## What was built

- **brandingAssets.ts**: the template-side types; `resolveBrandingAssets(customization, place)` refuses an asset name that is empty or contains `/`, `\` or `..`, or whose extension is not woff2/svg/png; reads each distinct file once from `BRANDING_ASSETS_DIR`; awaits `place` sequentially (an error is rethrown naming the asset); maps `{ asset, assetDark, alt }` to `{ path, pathDark, alt }`; for an upload font maps faces to `{ path, weight, italic? }` and sets `metrics` from the 400 normal face (or the single variable normal face) with exactly `unitsPerEm`, `ascent`, `descent`, `lineGap`, `xWidthAvg`. A stylesheet font and every other member pass through.
- **writer.ts**: class docblock and `write()` pass list name Pass 0c and Pass 5b; `resolveCustomization` (resolve + validate, wrapping a resolution error as `Template '<name>' names branding the writer cannot store: …` and a refusal as `… validateStoredCustomization refuses, so nothing was written. Refused branding: <path>: <reason>…`); `placeholderBrandingPath()` (`00000000-0000-4000-8000-000000000000/project/branding/00000000-0000-4000-8000-<index>.<ext>`). Pass 5b logs `customization replaced (N branding assets uploaded, M old objects removed)`. 8 occurrences of `validateStoredCustomization`.
- **perm-branding**: `buildMinimal({ externalIdPrefix: 'e2e-perm-branding-', candidates: 2, opinionQuestions: 2, settingsOverlay: { header: { background: 'base-200' } }, customization })`. Final theme inputs (pass the pair table, `deriveTheme` succeeds; primaries differ from the static theme in both schemes):
  - light: primary `#6b2d7a`, secondary `#5f5a66`, accent `#a3431f`, neutral `#2e2633`, base-100 `#fbf8f4`, warning `#a82525`, tint `#efe3f2`
  - dark: primary `#c99ad6`, secondary `#a49fab`, accent `#e8945f`, neutral `#e6dfe9`, base-100 `#141016`, warning `#ef7d7d`, tint `#2a2130` (warning was `#e16060` first, which failed `warning`/`error` on base-300 at 4.35:1)
  - font `E2E Brand Sans` (sans) from `brand-400.woff2` / `brand-700.woff2`; `logo.svg`/`logo-dark.svg`, `favicon.svg`/`favicon-dark.svg`, `poster.png`/`poster-dark.png`; `publisherName: { en: 'E2E Brand' }` (the minimal template is `en`-only).
- **Registration**: import, `'perm-branding'` map entry with a comment, re-export of the template and its three constants.
- **README**: the `perm-branding` built-in and the `app_settings.fixed[0].customization` template field.

## TDD record

- **Task 1 RED (eae04b0cb):** 11 of 12 failed (no branding call made at all); the "no customization key" case passed, as expected of the unchanged writer. **GREEN:** 12/12, plus `writer` and `writerSettingsValidation` (87 together).
- **Task 2 RED (b41a3833f):** the file failed to load (`Cannot find module …/perm-branding`). The same commit gave the built-in write test the branding mocks and a per-template `replaceAppCustomization` count, needed once `e2e/base` declares a customization. **GREEN:** 7/7.

## Real-database smoke (not a gate)

Before the E2E run, a scratch script wrote `perm-branding` into the E2E project (`…0e2`) through the real writer: 8 assets uploaded, the column held the stored object with Inter metrics `{ unitsPerEm 2048, ascent 1984, descent -494, lineGap 0, xWidthAvg 984 }`, a public GET of a face returned 200 `font/woff2`. The script then restored `{}`, removed the 8 objects and tore the prefix down.

## Gates

| Gate | Result |
|------|--------|
| `yarn build` | green |
| `yarn lint:check` | exit 0 (dev-seed `ctx` unused-arg warnings pre-existing) |
| `yarn format:check` | green |
| `yarn workspace @openvaa/frontend check` | 3928 files, 0 errors, 0 warnings |
| `yarn test:unit` | exit 0, 27/27 turbo tasks; dev-seed 82 files / 1343 tests (was 80 / 1320) |
| `yarn assert:comment-hygiene` | 0 violations |
| dev-seed `typecheck`, `lint` | green (0 errors) |
| Plan greps | `perm-branding` ×4 in templates/index.ts; one `customization: {}` in e2e/base.ts; no `D-NN`/phase refs in brandingAssets.ts; Pass 0c/5b in code and docblock |

## E2E

One targeted run, `--project perm-closed-project`, whose closure is every project: every data setup runs the writer, and `e2e/base` now replaces the column with `{}` and removes the project's branding objects. No E2E test added, renamed or removed (no red-first run). No new browser storage key.

| Run dir | Head | Result |
|---------|------|--------|
| `tests/e2e-runs/219-08-perm-closed-project` | d4fe5ccaf | **Green.** `wrapper-exit` 0, no `VOID-host-suspend.txt`, 2026-12-14T14:00:50Z to 15:06:02Z (Playwright 1.1 h). 1041 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight 1 success, 0 failures; stack restore ok. |

**Deltas against `tests/e2e-runs/219-07-perm-closed-project/results.json`:** 0 for every one of the 138 projects (1041 to 1041); no title removed or added; no title pins. Phase 219's summed deltas through 219-08 stay 0 against the 221-full-2 baseline.

## Deviations from Plan

1. **[Rule 3 - Blocking] `writerSettingsValidation.test.ts` mocks** — its per-built-in write test mocks the admin client without branding methods, so `e2e/base`'s `customization: {}` (and `perm-branding`) would throw there. The mock gained `uploadBrandingAsset`, `replaceAppCustomization` and `removeBrandingObjects`, `expectNothingWritten` covers them, and the test asserts one column write per row that declares a customization. Commit b41a3833f.
2. **[Rule 2 - Docs] README** — documented the `customization` field and the `perm-branding` built-in, including that seeding it by hand brands the default project. Commit d4fe5ccaf.
3. **Dark `warning` input** adjusted from `#e16060` to `#ef7d7d` to pass the pair table, as the plan's action allows.

## Known Stubs

None.

## Threat Flags

None beyond the register: T-219-04 (validated before any write and again before the column write; refusal names template, scheme, pair, ratio), T-219-03 (metrics via `readWoff2Metrics`, errors name the asset), T-219-T (names with `/`, `\`, `..` or an unsupported extension refused, files read only from `BRANDING_ASSETS_DIR`), T-219-B (`e2e/base` declares `customization: {}`).

## Self-Check: PASSED

- FOUND: every file in key-files
- FOUND: commits eae04b0cb, 9e2dd7b4f, b41a3833f, d4fe5ccaf
- FOUND: green `tests/e2e-runs/219-08-perm-closed-project` (wrapper-exit 0, 1041 passed, no VOID marker)
