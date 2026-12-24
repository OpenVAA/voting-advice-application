---
phase: 223-front-pages-and-sharing
plan: 13
subsystem: e2e-branding-editor
tags: [e2e, playwright, branding-editor, partner-logos, posters, open-graph, closed-project, a11y]
requires: [223-11, 223-12]
provides:
  - perm-branding-editor test `an admin poster and a link preview image are shown on the next load, and a WebP preview image is refused`
  - perm-branding-editor test `partner logos are added, reordered, localised and removed, and removed files are deleted`
  - the editor's axe test also scans with one partner logo's form open, light and dark
  - perm-closed-project's no-script login loop asserts the contestant and admin posters with their alt
  - testIds.admin.branding.partnerLogos.*; branding.ts `shownUrl`
affects: [223-15 full run (+2 tests in perm-branding-editor)]
tech-stack:
  added: []
  patterns: [a 1 x 1 lossless WebP written to the test's output directory for the type refusal, partner entries located by position and checked by data-partner-id]
key-files:
  created: []
  modified:
    - tests/tests/specs/perm/perm-branding-editor.spec.ts
    - tests/tests/specs/perm/perm-closed-project.spec.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/utils/branding.ts
key-decisions:
  - "Partner A and B inputs (files, alt, href) come from PERM_FRONT_PAGE_PARTNERS and its asset files, so the editor test and perm-front-page share one source"
  - "The axe extension arranges its one partner logo with the service role (an upload and a replaceAppCustomization), then opens its Edit form in the light page and the dark context before scanning"
  - "The closed project's contestant poster has no dark file, so `shownUrl` gives the light file in the dark scheme and `expectPoster` asserts no dark <source>"
metrics:
  duration: ~35min
  completed: 2026-12-18
  tasks: 2
---

# Phase 223 Plan 13: Editor and closed-project login E2E Summary

perm-branding-editor gains two tests (admin poster and link preview image on the next load with a WebP refusal; partner logos added, moved with focus kept, shown in order and localised on the voter front page, removed with their files deleted) and scans the editor with a partner form open, and perm-closed-project's login loop now asserts both posters a closed project answers publicly.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Two editor tests and the axe extension | 4db4f2504 |
| 2 | Posters on a closed project's logins | 58012f137 |

## Title pins

- perm-branding-editor (new, after the images test): `an admin poster and a link preview image are shown on the next load, and a WebP preview image is refused`; `partner logos are added, reordered, localised and removed, and removed files are deleted`.
- Extended without a new test: `axe accessibility scan — branding-editor, in light and in dark` (adds labels `branding-editor-partner-form` and `branding-editor-partner-form-dark`); perm-closed-project `the contestant login and the admin login paint the brand (light|dark)`.

## Verification

- `npx tsc --noEmit -p tests` clean; ESLint and Prettier clean on the touched files; no new `waitForTimeout`.
- `playwright test --list --project perm-branding-editor`: the spec lists **15** tests; 222-full-6's file had 13 (`git show` of the pre-phase file: 13 `test(` declarations), so **+2**.
- `--list --project perm-closed-project`: the spec lists 16 tests, unchanged (delta 0).
- Default run list: **1127 tests in 169 files** (1125 after 223-12, + 2) = 222-full-6's 1111 + 16, the phase's expected total.
- `grep -c "adminPoster\|contestantPoster" perm-closed-project.spec.ts` = 5.
- Lint chain (turbo lint, eslint tests, typecheck:tests, turbo typecheck without supabase, supabase typecheck with DENO_CERT, all 24 asserts): pass. svelte-check 0 errors, 0 warnings. `yarn test:unit` (DENO_CERT set): 27/27 tasks green.
- E2E: no run (operator ruling 2026-12-17). Expected deltas against 222-full-6: perm-branding-editor **+2**, perm-closed-project **0**; projects +0.

## Deviations from Plan

**1. Partner link** — the plan named `https://example.org/a`; the test uses partner A's href from `PERM_FRONT_PAGE_PARTNERS` (`https://example.org/partner-a`) so the expected values are imported, not copied.

**2. Extra pins** — the editor test also checks the stored order, A's stored dark path and href and B's stored `fi` replacement, the link of A on the voter front page, and that B's files stay after A is removed; the admin poster test checks the preview alt and that storage holds the same paths after the WebP refusal.

**3. `shownUrl` helper** (branding.ts) — not in the plan's file list for task 2; needed because the closed project's contestant poster has no dark file (`urls.contestantPoster[scheme]` would not exist on `ImageUrls`).

**4. A missing poster fails by name** — `storedPoster()` throws `the closed project stores no <member>` rather than an `expect(...).toBeDefined()` followed by a cast, which TypeScript cannot narrow.

## Threat mitigations

- T-223-13-01: every editor test still starts from an empty customization and no branding objects (`beforeEach`), and the `afterAll` asserts nothing is left; the partner test asserts the removed entry's light and dark files are deleted.
- T-223-13-02 (accept): unchanged; plan 08's route tests cover the gate.

## Self-Check: PASSED

- The four modified files exist; commits 4db4f2504 and 58012f137 are on the branch.
