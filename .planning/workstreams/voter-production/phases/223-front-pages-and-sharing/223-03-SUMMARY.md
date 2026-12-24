---
phase: 223-front-pages-and-sharing
plan: 03
subsystem: frontend-adapter
tags: [supabase-adapter, customization, posters, partner-logos, closed-project]
requires: [223-01, 223-02]
provides:
  - AppCustomization.adminPoster, shareImage, partnerLogos
  - PartnerLogo type ({ id, url, urlDark?, alt, href? })
  - parseStoredPartnerLogos(stored, supabaseUrl, locale, defaultLocale)
  - PUBLIC_CUSTOMIZATION_KEYS with the four public images
affects: [223-05/06 front page, 223-07 admin login poster, 223-09 OG tags, 223-11 editor previews, 223-12/13 E2E]
tech-stack:
  added: []
  patterns: [derive step beside storageUrl.ts, getLocalized alt fallback, allowlisted copy of the RPC answer]
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.test.ts
  modified:
    - apps/frontend/src/lib/contexts/app/appCustomization.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
key-decisions:
  - "A partner logo's locale replacement replaces both its light and dark image; a replacement without a dark image gives no dark URL even when the default has one"
  - "storageUrl.ts was not modified: the helper lives in its own file and imports toPublicAssetUrl"
metrics:
  duration: ~25min
  completed: 2026-12-18
  tasks: 2
  files: 5
---

# Phase 223 Plan 03: Frontend data seam for the new customization members Summary

The Supabase adapter resolves `adminPoster` and `shareImage` like the posters (absolute URLs, alt in the request's locale with fallback), turns `partnerLogos` into an ordered list of `{ id, url, urlDark?, alt, href? }` for the request's locale (locale replacement image first, empty alt when none), and copies the four now-public images of a closed project from `get_public_app_settings` while still ignoring overrides, FAQ and partner logos.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Partner logo derive helper and the app type | fe2cbb69f (RED), daa3b8430 (GREEN) |
| 2 | Provider resolves the new members, copies the public images | 51f124193 (RED), e6a0f875e (GREEN) |

## Verification

- RED: the helper test failed on the missing module; the provider run failed exactly its 4 new tests (144 others passed).
- `vitest run src/lib/api/adapters/supabase`: 27 files, 902 tests green (33 skipped, as before).
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- ESLint and Prettier clean on every changed file.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: no spec asserts a closed project's posters today (perm-closed-project has no image assertion; perm-branding-editor's contestant poster check runs on an open project). Served change to note for the phase's full run: a closed project's Contestant App login now shows its stored `contestantPoster` instead of the default hero, because the RPC answers it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Lint rule on coalescing a parse result**
- **Found during:** Task 2 lint pass
- **Issue:** the task 1 test wrote `parseStoredPartnerLogos(...) ?? []`, refused by the repo's `no-restricted-syntax` rule for `parse*` calls.
- **Fix:** read `?.[0]` instead; fixed in the task 2 commit.
- **Commit:** e6a0f875e

`storageUrl.ts` (listed in the plan's files) needed no change.

## Threat mitigations

- T-223-01: the read goes through `parseStoredCustomization` (strict schema with `isWebUrl`), so a bad href drops `partnerLogos` alone; provider test pins it with one failure record.
- T-223-02: `PUBLIC_CUSTOMIZATION_KEYS` allowlist; the closed-project test proves overrides, FAQ and partner logos in an answer are ignored.

## Self-Check: PASSED

- Created files exist; commits fe2cbb69f, daa3b8430, 51f124193 and e6a0f875e are on the branch.
