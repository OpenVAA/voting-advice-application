---
phase: 223-front-pages-and-sharing
plan: 07
subsystem: login-pages
tags: [admin-app, contestant-app, login, branding, poster]
requires: [223-03]
provides:
  - Admin App login hero from appCustomization.current.adminPoster (url, urlDark, alt) with the /images/hero-admin.png fallback
  - admin login mount test (routes/admin/login/page.svelte.test.ts)
  - contestant login dark-poster pin
affects: [223-13 closed-project login posters in E2E]
tech-stack:
  added: []
  patterns: [fake admin context mount of a login page]
key-files:
  created:
    - apps/frontend/src/routes/admin/login/page.svelte.test.ts
  modified:
    - apps/frontend/src/routes/admin/login/+page.svelte
    - apps/frontend/src/routes/contestant/login/+page.svelte
    - apps/frontend/src/routes/contestant/login/page.svelte.test.ts
key-decisions:
  - "No second logo on either login page: the top bar's AppLogo already shows the project's logo (A1)"
metrics:
  duration: ~15min
  completed: 2026-12-18
  tasks: 1
  files: 4
---

# Phase 223 Plan 07: Admin login poster Summary

The Admin App login hero now draws the project's `adminPoster` pair (dark by `prefers-color-scheme`, alt of the locale) with the default admin poster as fallback, and the Contestant App login's `contestantPoster` use is pinned for its dark variant as well; both docstrings name the poster pair and the top bar's logo.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Admin poster on the Admin login, and both heroes pinned | f489e241c (RED), a2023f353 (GREEN) |

## Verification

- RED: the admin "project's admin poster" case failed (`/images/hero-admin.png` rendered); the admin fallback case and the new contestant dark-variant case passed at once (pinning current behaviour, as the plan expected).
- Admin and contestant login tests: 121 green (the contestant file already pinned the light poster, its fallback and its alt).
- `grep -c "hero-admin.png"` = 1, `grep -c "adminPoster"` = 3 in `admin/login/+page.svelte`; svelte-check 0 errors, 0 warnings.
- Lint chain: `turbo run lint` 14/14, `eslint tests` 0, `typecheck:tests` 0, `turbo run typecheck` without supabase 24/24, supabase typecheck 0, all 24 asserts pass. `yarn test:unit` 27/27 tasks green; frontend 508 files, 13655 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: no spec asserts the admin login's poster (`perm-branding` now stores an admin poster since 223-04, which the admin login of that project shows instead of the default; no image assertion on it); plans 12 and 13 add the browser checks.

## Deviations from Plan

None - plan executed exactly as written.

## Threat mitigations

- T-223-07 (accept): the admin poster is a public branding image, served through the public RPC (D-07).

## Self-Check: PASSED

- `admin/login/page.svelte.test.ts` exists; commits f489e241c and a2023f353 are on the branch.
