---
phase: 223-front-pages-and-sharing
plan: 04
subsystem: dev-seed
tags: [dev-seed, branding, assets, templates, e2e-data]
requires: [223-01]
provides:
  - TemplatePartnerLogoRef; TemplateCustomization adminPoster, shareImage, partnerLogos
  - resolveBrandingAssets resolves adminPoster, shareImage and partnerLogos (byLocale replacements)
  - eight committed assets (admin-poster(-dark).png, contestant-poster.png, share.png 1200x630, partner-a(-dark).svg, partner-b(-fi).png)
  - PERM_BRANDING_CONTESTANT_POSTER_ALT, PERM_BRANDING_ADMIN_POSTER_ALT; perm-branding and perm-closed-project carry both posters
  - perm-front-page template and PERM_FRONT_PAGE_PREFIX/OVERRIDES/SHARE_ALT/PARTNERS/CUSTOMIZATION (exported from @openvaa/dev-seed)
affects: [223-12 perm-front-page triad, 223-13 closed-project login posters, the full run (perm-branding and perm-closed-project datasets now hold two more posters)]
tech-stack:
  added: []
  patterns: [asset refs resolved by a place callback, each file placed once; ImageMagick-generated fixtures (not a dependency)]
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-front-page.ts
    - packages/dev-seed/tests/templates/perm-front-page.test.ts
    - packages/dev-seed/src/assets/branding/admin-poster.png
    - packages/dev-seed/src/assets/branding/admin-poster-dark.png
    - packages/dev-seed/src/assets/branding/contestant-poster.png
    - packages/dev-seed/src/assets/branding/share.png
    - packages/dev-seed/src/assets/branding/partner-a.svg
    - packages/dev-seed/src/assets/branding/partner-a-dark.svg
    - packages/dev-seed/src/assets/branding/partner-b.png
    - packages/dev-seed/src/assets/branding/partner-b-fi.png
  modified:
    - packages/dev-seed/src/brandingAssets.ts
    - packages/dev-seed/src/assets/branding/LICENSE.md
    - packages/dev-seed/tests/brandingAssets.test.ts
    - packages/dev-seed/tests/writerCustomization.test.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-branding.ts
    - packages/dev-seed/src/templates/index.ts
    - packages/dev-seed/src/index.ts
    - scripts/assert-project-scoped-queries.mjs
key-decisions:
  - "Partner logo ids of perm-front-page are fixed UUIDs (3f1c9a52-…-9c01 for A, 8b2d4e6f-…-3f02 for B) so the spec can address entries"
  - "perm-front-page's contestant and admin posters carry no alt (decorative); perm-branding's carry an alt in en/fi/sv, so the two datasets cover both cases"
  - "perm-front-page's voter poster has its own alt (E2E front poster …) and publisherName 'E2E Front Page', distinct from perm-branding's"
metrics:
  duration: ~45min
  completed: 2026-12-18
  tasks: 2
  files: 18
---

# Phase 223 Plan 04: dev-seed front-page assets and the perm-front-page dataset Summary

dev-seed templates can name `adminPoster`, `shareImage` and ordered `partnerLogos` (with per-locale replacement images) by committed asset file, the writer places each file once, `perm-branding` (and so the closed project) gains a contestant and an admin poster with alt per locale, and the new `perm-front-page` dataset (steps, skip and share on, every front-page image, two partner logos, ingress and share text overrides) is registered for plan 12.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Asset refs for the new members, and the asset files | f8046c994 (RED), 703eb5f06 (GREEN) |
| 2 | perm-branding posters and the perm-front-page template | 6dfba5d68 (RED), 535f726ca (GREEN) |
| - | Guard fix for plan 03's new adapter source | 5fdd10dd4 |

## Verification

- RED: task 1 failed its 12 new tests (missing files, unknown members); task 2's template test failed on the missing module and exports.
- `yarn workspace @openvaa/dev-seed vitest run`: 91 files, 1502 tests green; `tsc --noEmit` clean (the package's `build` is a no-op).
- `identify share.png`: PNG 1200x630, 8.4 KB; every new PNG is under 10 KB (limit 200 KB).
- Phase-wide gates after plans 01-04: `turbo run lint` 14/14, `eslint tests` 0 errors (1 pre-existing warning in headerLogout.fixture.ts), `typecheck:tests` 0, `turbo run typecheck` (without supabase) 24/24, supabase typecheck with DENO_CERT 0, all 24 `assert:*` of `lint:check` pass, `yarn test:unit` 27/27 tasks green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: perm-front-page has no project yet (plan 12 adds the triad, +14); the two extra posters in perm-branding/perm-closed-project are not asserted by any current spec (no image assertions on their login pages; their branding-object count is not pinned).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, plan 03] parsePartnerLogos.ts missing from the project-scoping guard**
- **Found during:** Task 2 (full dev-seed run: `projectScopingGate.test.ts` failed 2 tests)
- **Issue:** the guard requires every Supabase adapter source in `GUARDED_SOURCES`; plan 03 added `utils/parsePartnerLogos.ts` without it (plan 03 ran only the adapter tests).
- **Fix:** added it to `scripts/assert-project-scoped-queries.mjs`; `yarn assert:project-scoped-queries` 0 violations, gate test 121/121.
- **Commit:** 5fdd10dd4

**2. [Rule 3 - Blocking] Lint in the task 1 test**
- **Issue:** an arrow-function `const` in `writerCustomization.test.ts` broke `func-style`; the task 1 feature commit went in before the lint result was read.
- **Fix:** function declaration, folded into the task 2 RED commit 6dfba5d68.

**3. Test file name** — the template test is `tests/templates/perm-front-page.test.ts` (the directory's kebab-case convention, as `perm-branding.test.ts`), not `permFrontPage.test.ts` as the plan listed.

**4. Package root exports** — the new perm-branding alt constants and every `PERM_FRONT_PAGE_*` constant are also re-exported from `packages/dev-seed/src/index.ts` (not in the plan's file list) so the plan 12 spec can import them from `@openvaa/dev-seed` as the perm-branding spec does.

## Threat mitigations

- T-223-04c: `assetExtension` applies to partner and `byLocale` assets; tests refuse `../x.png` and `partner-b-fi.gif` naming each.
- T-223-04d: hand-written SVGs (shapes and text, `<title>`, `data-brand-variant`); a test refuses `<script`, `href=` and `url(` in every committed SVG.

## Self-Check: PASSED

- All ten created files exist; commits f8046c994, 703eb5f06, 6dfba5d68, 535f726ca and 5fdd10dd4 are on the branch.
