---
phase: 223-front-pages-and-sharing
plan: 06
subsystem: voter-front-page
tags: [voter-app, front-page, partner-logos, a11y, i18n]
requires: [223-03, 223-05]
provides:
  - PartnerLogoStrip dynamic component (props HTMLAttributes<HTMLUListElement> & { logos: Array<PartnerLogo> })
  - test ids voter-home-partner-logos (ul) and voter-home-partner-logo (li)
  - dynamic.frontPage.partnerLogos ("Partners") and dynamic.frontPage.partnerLink ("Partner: {host}") in seven catalogues
  - the voter front page lists appCustomization.current.partnerLogos after the About link and the survey banner, before the footer
affects: [223-12 perm-front-page E2E (partner strip), 223-11 editor preview wording]
tech-stack:
  added: []
  patterns: [a snippet for the picture/img pair rendered inside or outside a link]
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/partnerLogos/PartnerLogoStrip.svelte
    - apps/frontend/src/lib/dynamic-components/partnerLogos/PartnerLogoStrip.type.ts
    - apps/frontend/src/lib/dynamic-components/partnerLogos/PartnerLogoStrip.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/partnerLogos/index.ts
  modified:
    - apps/frontend/src/routes/(voters)/+page.svelte
    - apps/frontend/src/routes/(voters)/page.svelte.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/dynamic.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
    - apps/frontend/src/lib/dynamic-components/README.md
key-decisions:
  - "`dynamic.frontPage.partnerLink` is 'Partner: {host}' in sv, da, et and lb as in English (the same word); the four are recorded in the same-as-base allowlist"
  - "The strip reads `t` from the app context, like AppLogo and Footer; the link's host comes from `new URL(href).host`, falling back to the href"
metrics:
  duration: ~25min
  completed: 2026-12-18
  tasks: 2
  files: 18
---

# Phase 223 Plan 06: Partner logo strip on the voter front page Summary

A `PartnerLogoStrip` lists the project's partner logos (already resolved for the locale) in their stored order as a labelled, wrapping list, with the dark image by colour scheme, links opening in a new tab with `rel="noopener noreferrer"` and named by the alt or else "Partner: <host>", and decorative images when the alt is empty; the voter front page shows it before the footer when the project has partner logos.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | PartnerLogoStrip and its catalogue keys | 93f0c3f13 (RED), 0215d8ba7 (GREEN) |
| 2 | The strip on the front page | f02ac668c (RED), a3cd5c65c (GREEN) |

No refactor commits were needed.

## Verification

- RED: task 1 failed on the missing module; task 2 failed its ordering case (the absent and empty cases held already).
- `PartnerLogoStrip` 7 tests (order and label, dark source, link rel and target, host-named link with decorative image, unlinked, empty list, class merge; axe on linked, unlinked and decorative logos); front page 7 tests; partnerLogos plus i18n 3452 tests green.
- Each of the seven `dynamic.json` holds both keys; `assert:i18n-catalog-namespaces` 0 violations; svelte-check 0 errors, 0 warnings.
- Lint chain: `turbo run lint` 14/14, `eslint tests` 0, `typecheck:tests` 0, `turbo run typecheck` without supabase 24/24, supabase typecheck 0, all 24 asserts pass. `yarn test:unit` 27/27 tasks green; frontend 509 files, 13669 tests green.
- E2E: none (operator ruling). Expected delta 0 against 222-full-6: no existing dataset stores partner logos except `perm-front-page`, which has no project until plan 12 (+14 there); the default front page is unchanged.

## Deviations from Plan

**1. [Rule 2 - Docs] dynamic-components README** gained a `PartnerLogoStrip` row (0215d8ba7).

Otherwise none - plan executed as written.

## Threat mitigations

- T-223-03: `target="_blank" rel="noopener noreferrer"` on every partner link; the mount test asserts `rel` and `target`.
- T-223-01c: alt, href and the host label are bound as attributes (no `{@html}`); the href is http(s) only by the stored schema.

## Self-Check: PASSED

- The four `partnerLogos/` files exist; commits 93f0c3f13, 0215d8ba7, f02ac668c, a3cd5c65c are on the branch.
