---
phase: 223-front-pages-and-sharing
plan: 14
subsystem: docs
tags: [docs, app-customization, link-previews, partner-logos, settings, admin-app, generated-components]
requires: [223-11, 223-12]
provides:
  - app-customization: `adminPoster`, `shareImage`, `partnerLogos` in the stored members and the upload table, `### Partner logos`, `### Link previews`, the four images a closed project serves
  - publishers guide: Images and Partner logos parts of the branding page, `header.showShare`, `### frontPage` (`showSteps`, `skipIntro`) with defaults
  - Admin App page: the login poster and a `## Branding` section naming the four groups
  - database skill: the nine branding members of `get_public_app_settings` in the app_settings entry
  - generated component pages for IntroSteps, OpenGraphTags, PartnerLogoStrip, ShareAction (and StepSlider from phase 222)
affects: [223-15 (docs current for the quality passes)]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/introSteps/IntroSteps/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/openGraph/OpenGraphTags/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/partnerLogos/PartnerLogoStrip/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/topBarActions/ShareAction/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/input/StepSlider/+page.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/topBarActions/VoterTopBarActions/+page.md
    - .claude/skills/database/schema-reference.md
    - apps/frontend/src/lib/dynamic-components/README.md
key-decisions:
  - "Values were read from code: upload limits from brandingUpload.ts (admin poster 5 MiB raster, share image PNG/JPEG 2 MiB, partner files 512 KiB / SVG 128 KiB), defaults from dynamicSettings.ts (showShare true, showSteps/skipIntro false), the fallback chain from shareImage.ts, the locale replacement rule from parsePartnerLogos.ts"
  - "The docs state that only the shipped default image carries og:image:width/height, as OpenGraphTags does"
  - "The StepSlider page (phase 222's component, never generated) was committed in its own commit rather than reverted, so the generator stays idempotent"
metrics:
  duration: ~30min
  completed: 2026-12-18
  tasks: 2
---

# Phase 223 Plan 14: Front page, link preview and partner logo docs Summary

The docs now describe what the phase shipped: the three new customization members with their shapes and limits, a Link previews section (tags, image fallback chain, `ORIGIN`, the `dynamic.share.*` keys, the WebP and 1200 × 630 notes), the Partner logos member, the four images a closed project serves, the `header.showShare` and `frontPage` settings with defaults, the branding editor's four groups on the publishers' and the Admin App pages, and regenerated component pages.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Customization, settings and admin docs | 76b160c0e |
| 2 | Regenerate the component pages and validate links | 92e807105, 77c2e9a0d (StepSlider) |

## Verification

- `grep -c "partnerLogos\|shareImage\|adminPoster"` app-customization = 10; it has `### Link previews` and `### Partner logos`.
- `grep -c "showShare\|skipIntro\|showSteps"` app-settings = 3, each with its default (`true`, `false`, `false`).
- `yarn format:check`: all files pass (after formatting the dynamic-components README, see below).
- `generate:docs` exit 0; a second run leaves `git status` clean; `validate:links`: 0 findings in every category; four of the phase's generated pages tracked.
- Lint chain (turbo lint, eslint tests, typecheck:tests, turbo typecheck without supabase, supabase typecheck with DENO_CERT, all 24 asserts): pass. svelte-check 0 errors, 0 warnings. `yarn test:unit` (DENO_CERT set): 27/27 tasks green.
- E2E: no change, delta 0 (docs only).

## Deviations from Plan

**1. [Rule 3 - Blocking] dynamic-components README table** — `yarn format:check` failed on `apps/frontend/src/lib/dynamic-components/README.md`, whose `OpenGraphTags` row (223-09) was one space short of the table's column width; Prettier fixed the one line (76b160c0e).

**2. StepSlider generated page** — the generator also produced a page for `StepSlider` (added in phase 222, its page never committed). The plan says to revert unrelated generated pages, but reverting it would leave the generator non-idempotent (the plan's own criterion), and the page is the generator's correct output for a shipped component. It was committed separately (77c2e9a0d) so it can be dropped on its own if wanted.

**3. Admin App page** — it had no branding-editor description and still said the Admin App had no editor for the customization; that sentence was corrected and a `## Branding` section added, plus a sentence on the login poster in Access.

**4. Database skill** — the `get_public_app_settings` row of the functions table already listed the nine members (223-02); the app_settings entry's prose, which still said five, was updated.

## Threat mitigations

- T-223-14-01: the docs name `ORIGIN` only, never a host or a secret value.

## Self-Check: PASSED

- The five generated pages and the edited pages exist; commits 76b160c0e, 92e807105 and 77c2e9a0d are on the branch.
