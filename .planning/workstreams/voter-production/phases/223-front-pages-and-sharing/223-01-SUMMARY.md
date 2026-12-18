---
phase: 223-front-pages-and-sharing
plan: 01
subsystem: app-shared
tags: [branding, customization, settings, zod, schema]
requires: []
provides:
  - isWebUrl (cssSafe.schema.ts)
  - StoredPartnerLogoImageSchema, StoredPartnerLogoSchema, StoredPartnerLogosSchema, StoredPartnerLogo, PARTNER_LOGOS_MAX
  - StoredCustomizationSchema members adminPoster, shareImage, partnerLogos
  - StoredSettingsSchema header.showShare and frontPage { showSteps, skipIntro }
  - DynamicSettings.header.showShare (default true), DynamicSettings.frontPage (defaults false/false)
affects: [223-02 migration, 223-03 frontend seam, 223-04 dev-seed, 223-05 steps/skip, 223-08 editor server, 223-10 share action]
tech-stack:
  added: []
  patterns: [z.strictObject at every level, superRefine for duplicate ids at the later entry]
key-files:
  created:
    - packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts
    - packages/app-shared/src/data/schemas/storedPartnerLogo.schema.test.ts
    - packages/app-shared/src/settings/cssSafe.schema.test.ts
  modified:
    - packages/app-shared/src/settings/cssSafe.schema.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.test.ts
    - packages/app-shared/src/data/schemas/index.ts
    - packages/app-shared/src/settings/theme/validateCustomization.test.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
key-decisions:
  - "isWebUrl allows http: as well as https: (a link is opened, never loaded as a resource); javascript:, data:, relative and scheme-less strings are refused"
  - "A duplicate partner logo id is reported at the later entry (`partnerLogos.<i>.id`)"
  - "isWebUrl is not exported from the package root yet (cssSafe.schema.ts is not in the barrel); plan 08 exports it if the frontend needs it"
metrics:
  duration: ~25min
  completed: 2026-12-18
  tasks: 2
  files: 12
---

# Phase 223 Plan 01: Stored front-page shapes and settings Summary

Three new strict customization members (`adminPoster` and `shareImage` poster-shaped, an ordered `partnerLogos` list of at most 12 UUID-keyed entries with per-locale replacement images, localized alt and an http(s)-only `href`) and three settings (`header.showShare` default on, `frontPage.showSteps`/`frontPage.skipIntro` default off), each level with its own rejection test.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Partner logo schema, `isWebUrl`, three customization members | 151f28dbb (RED), 3810ff46b (GREEN) |
| 2 | Share and front-page settings with defaults | dac235776 (RED), 78c45dc67 (GREEN) |

No refactor commits were needed.

## Verification

- RED runs: task 1 failed 22 tests across 4 files (missing module, unknown members); task 2 failed its 6 new tests.
- `yarn workspace @openvaa/app-shared vitest run`: 36 files, 672 tests green.
- `yarn workspace @openvaa/app-shared build` green; `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (the required `frontPage` member compiles everywhere).
- Frontend unit tests: 503 files, 13550 tests green.
- `npx eslint` on the changed app-shared directories: clean; Prettier clean.
- E2E: none (no served change). Expected delta 0 against 222-full-6.

## Deviations from Plan

None - plan executed exactly as written. (The validator `partnerLogos.0.href` case went into the existing `validateCustomization.test.ts`, a file outside the plan's list but named by its behavior.)

## Threat mitigations

- T-223-01: `isWebUrl` refine on `href`; rejection tests for `javascript:`, `data:`, relative.
- T-223-01b: `z.strictObject` on `adminPoster`/`shareImage` (via `StoredPosterSchema`), the partner logo entry, its `byLocale` image and `frontPage`, each with an unknown-key test.

## Self-Check: PASSED

- Files created exist; commits 151f28dbb, 3810ff46b, dac235776, 78c45dc67 are on the branch.
