---
phase: 219-runtime-per-project-branding
plan: 05
subsystem: dev-seed
tags: [branding, fonts, woff2, metrics, assets, storage, admin-client, tdd]
status: complete
requires:
  - 219-02 (FontMetrics, FALLBACK_FONT_METRICS, STORED_IMAGE_CACHE_CONTROL)
provides:
  - packages/dev-seed/src/fonts/readWoff2Metrics.ts — readWoff2Metrics, readSfntMetrics, parseFvarWghtRange, WOFF2_MAX_BYTES, type ReadFontMetrics
  - packages/dev-seed/src/assets/branding/ — brand-400/700.woff2 (Inter bytes), OFL.txt, LICENSE.md, light/dark logos and favicons, light/dark posters
  - SupabaseAdminClient.uploadBrandingAsset, replaceAppCustomization, getAppCustomization, listBrandingPaths, removeBrandingObjects; type BrandingAssetExtension
affects: [219-08, 219-09]
tech-stack:
  added: []
  patterns:
    - "A binary parser over a bounds-checked reader whose every read names the file and the part being read; signature and size are checked before decompression, and Brotli output is capped at the directory's declared total"
key-files:
  created:
    - packages/dev-seed/src/fonts/readWoff2Metrics.ts
    - packages/dev-seed/tests/fonts/readWoff2Metrics.test.ts
    - packages/dev-seed/src/assets/branding/LICENSE.md
    - packages/dev-seed/src/assets/branding/OFL.txt
    - packages/dev-seed/src/assets/branding/brand-400.woff2
    - packages/dev-seed/src/assets/branding/brand-700.woff2
    - packages/dev-seed/src/assets/branding/logo.svg
    - packages/dev-seed/src/assets/branding/logo-dark.svg
    - packages/dev-seed/src/assets/branding/favicon.svg
    - packages/dev-seed/src/assets/branding/favicon-dark.svg
    - packages/dev-seed/src/assets/branding/poster.png
    - packages/dev-seed/src/assets/branding/poster-dark.png
    - packages/dev-seed/tests/brandingAssets.test.ts
    - packages/dev-seed/tests/supabaseAdminClient.branding.test.ts
  modified:
    - packages/dev-seed/src/supabaseAdminClient.ts
decisions:
  - "219-05: the branding asset set is 10 files (the plan's own files_modified list); the plan's '11' was a miscount"
  - "219-05: removeBrandingObjects carries its own remove call rather than sharing a helper with removePortraitStorageObjects, so the E2E teardowns' remover is untouched and the plan stays without a served change"
  - "219-05: replaceAppCustomization looks the row up by project and updates it by id, as replaceAppSettings does"
metrics:
  duration: ~20 min
  completed: 2026-12-14
  tasks: 3 of 3
  files: 15
---

# Phase 219 Plan 05: Font Metrics Reader, Branding Assets and Admin-Client Branding Methods Summary

A Node-only, dependency-free woff2/sfnt metrics reader (`node:zlib` Brotli only) gives `unitsPerEm`, the `hhea` vertical metrics, `usWeightClass`, the Lewand-weighted `xWidthAvg` and an `fvar` `wght` range, and refuses malformed input with the file's name. It reproduces Inter 400/700 at 984/1015 and recomputes `FALLBACK_FONT_METRICS` for Liberation Sans and Serif exactly. The branded dataset's assets are committed with a licence trail, and the admin client can upload branding objects under `<project>/project/branding/<uuid>.<ext>`, replace and read the customization column, and list and remove the branding objects.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | 5a74697a9 | test(219-05): add failing tests for the woff2 metrics reader [dev-seed] |
| 1 GREEN | fb2722169 | feat(219-05): read woff2 and sfnt font metrics at write time [dev-seed] |
| 2 | 6fdce0860 | feat(219-05): the branding asset set with its licence trail and inventory lock [dev-seed] |
| 3 RED | f916c219e | test(219-05): add failing tests for the admin-client branding methods [dev-seed] |
| 3 GREEN | a98bd7f51 | feat(219-05): admin-client branding storage and customization column methods [dev-seed] |

## What was built

- **Reader** (`readWoff2Metrics.ts`): `wOF2` signature, then the 2 MiB `WOFF2_MAX_BYTES` limit, then the `ttcf` refusal and the declared-length check, all before the directory is read. Directory: known-tag index or explicit tag, transform rules (glyf/loca transformed unless version 3, others unless version 0), UIntBase128 with the leading-zero and 5-byte checks. The Brotli input slice is bounds-checked, the output is capped (`maxOutputLength`) at the directory's total and must equal it. Tables: `head`, `hhea`, `OS/2`, `cmap` (format 12 preferred, else 4, platform 3 or 0), `hmtx` (untransformed, or transformed version 1), `fvar`. A glyph id ≥ `numberOfHMetrics` takes the last advance. A missing glyph for a weighted character throws.
- **Tests** (12): Inter 400 exact metrics and ±5% of 978, Inter 700, a synthetic WOFF2 with a transformed `hmtx` (xWidthAvg 924) and with a glyph past `numberOfHMetrics`, a variable synthetic font's `wghtRange`, the four refusals (signature, truncated mid-directory, compressed size past the buffer, over the limit), `parseFvarWghtRange` with and without `wght`, and the Liberation recompute. The Liberation case **ran** on this box (fonts present under `/usr/share/fonts/truetype/liberation`).
- **Assets**: Inter bytes as `brand-400/700.woff2` (`cmp`-identical), `OFL.txt`, hand-authored logos (240x64, `<title>`, ≤ 403 bytes) and favicons (32x32, rounded square and a letter "E"), each with `data-brand-variant`; `poster.png` = `hero-origins.png`, `poster-dark.png` = `hero.png`. `brandingAssets.test.ts` (6 tests) locks the set.
- **Admin client**: the five methods, a `BRANDING_CONTENT_TYPES` map and the exported `BrandingAssetExtension` type. Listing pages by 1000 and treats not-found as `[]`. 18 tests in `supabaseAdminClient.branding.test.ts`.

## Gates

- `yarn build`: green (cached)
- `yarn lint:check`: exit 0 (warnings only, all pre-existing; none in the files of this plan)
- `yarn format:check`: green
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn test:unit`: exit 0; dev-seed 80 files / 1320 tests (was 77 files before this plan), frontend 12612 passed / 33 skipped, repo-gates 327 passed / 1 skipped, the rest green
- `yarn assert:comment-hygiene`: 0 violations
- dev-seed `typecheck` and `lint`: green

## E2E

E2E deltas: none (no served change). Nothing under `apps/`, `tests/` or the setup path changes. The new admin-client methods have no caller until plans 08 and 09. No existing method's body changed: the diff of `supabaseAdminClient.ts` against `dfe39761a` adds lines only. Project counts remain those of `tests/e2e-runs/219-04-perm-closed-project-2/results.json` (1041), and no title is added or removed.

## Deviations from Plan

1. **[Rule 1 - Plan miscount] 10 branding files, not 11.** The plan's acceptance says `ls … | wc -l` is 11, but its own files_modified lists 10 files under `assets/branding/` (2 woff2, OFL.txt, LICENSE.md, 4 SVGs, 2 PNGs), and the task says "exactly the files listed". The inventory test locks those 10.
2. **No shared remover.** The plan says "reuse the remover's batching". `removePortraitStorageObjects` does not batch, and extracting a shared helper from it would change a helper that every E2E teardown uses, which would need targeted E2E runs in a plan meant to have no served change. `removeBrandingObjects` carries its own remove call instead (about 8 lines that mirror the portrait remover).
3. **Error-message prefix for a failed row lookup.** `replaceAppCustomization` throws `replaceAppCustomization: failed to fetch app_settings: <message>` when the row lookup fails, and `replaceAppCustomization: <message>` when the update fails, as the behavior states.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. T-219-03 (signature, size, bounds, capped decompression, named errors), T-219-01 (randomUUID object names under the project prefix, explicit content type) and T-219-S2 (fixed extension map, refusal before any request) are implemented and tested.

## Self-Check: PASSED

- All 15 files in key-files exist.
- Commits 5a74697a9, fb2722169, 6fdce0860, f916c219e and a98bd7f51 are on `feat/voter-production-readiness`.
