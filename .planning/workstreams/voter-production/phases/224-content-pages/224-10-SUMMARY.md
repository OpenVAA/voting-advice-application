---
phase: 224-content-pages
plan: 10
subsystem: verification
tags: [gates, e2e, throwaway, hygiene, checklist, localized-images]
requires: [224-09]
provides:
  - green local gates on the phase head
  - targeted E2E runs covering the seven existing projects, counts equal to 223-full
  - the parked throwaway browser proof of PAGES-01..05 for Phase 229
  - the aggregated flag list and the note for Kalle's localized-images branch
affects: [phase-229, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/224-content-pages/throwaway/224-content-pages.throwaway.spec.ts
    - .planning/workstreams/voter-production/phases/224-content-pages/deferred-items.md
  modified:
    - apps/frontend/src/lib/utils/markdown.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/page.svelte.test.ts
decisions:
  - Four targeted runs cover the seven projects. perm-org-matching sits near the end of the perm chain, so its run pulls in voter-journey, perm-branding-editor and perm-front-page (and 108 other projects) as dependencies; cold-entry-dataroot, voter-results-redraw and a11y-smoke depend only on data-setup-base and each got its own run. The throwaway run on perm-front-page repeated perm-front-page, perm-branding-editor and voter-journey
  - The whole-editor axe test of the branding page gets a 20 s timeout rather than a narrower scan, because its point is the whole editor with every group customised
  - The throwaway must share one worker with perm-front-page.spec.ts (workers 1 on the widened chain entry), because both files write the one settings row
metrics:
  duration: 190min
  completed: 2026-12-19
---

# Phase 224 Plan 10: Phase close Summary

Phase 224 closes green. The local gates pass on the phase head. Four targeted runs cover the seven existing projects, and every project's test count equals 223-full's. The six-test throwaway on the perm-front-page dataset passed once in a browser and is parked for Phase 229. Two test-only fixes landed (a planning reference in a test comment, and a timeout on the whole-editor axe test). No product code changed in this plan.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Quality passes and local gates | 01f58e7e7, 46676615f | markdown.test.ts, branding page.svelte.test.ts |
| 2 | Targeted runs of the existing projects | none (run artefacts) | tests/e2e-runs/224-close-* |
| 3 | The throwaway browser proof, parked | 7671af926 | throwaway/224-content-pages.throwaway.spec.ts |
| 4 | Push and notices | this SUMMARY's commit | 224-10-SUMMARY.md, deferred-items.md |

## Task 1: quality passes and local gates

**Comment hygiene.** I read every comment added in the phase diff (`7a53bd313..HEAD -- apps packages tests infra`, 237 comment lines). There was one finding: `markdown.test.ts` cited "the content-model spike". It now describes the payloads instead (01f58e7e7). `hygiene-grep-report.sh --assert-clean` exits 1 on the whole tree (phase-ref 32, spike-ref 18, D-NN 52, `§` 174, `.planning/` 10, task ids 110, phase-plan ids 13). None of those hits is on a line the phase added: the same patterns grepped over the phase's added lines return 0 matches. So the red gate predates the phase and is not this phase's to fix. `assert:comment-hygiene`, the repository's own gate, passes.

**Code review checklist** (against the phase diff):

| Item | Disposition |
| ---- | ----------- |
| Solves the issues (PAGES-01..05) | met: spike + model (01), schemas (02), Markdown and sanitiser (03), provider/hero/video (04), five pages (05, 06), editor (07, 08), docs (09), browser proof (10) |
| OWASP top 10 | met: content texts go through `sanitizeContentHtml` (allow-list, URI regexp, forced rel); uploads typed by bytes; strict schemas; throwaway test 2 proves the payload inert in a browser |
| Code style guide | met (lint chain green) |
| No `any` | met: no `any`, `@ts-ignore` or new eslint-disable in the phase's source diff |
| No repetition | met: one hero union, one `pickLocaleImage` shared with partner logos, one `renderMarkdown` path |
| New entities documented | met: TSDoc on every export; component docblocks for `Markdown`, `PageHero` |
| Repo docs updated | met (09): app-customization, app-settings, schema reference, generated component pages |
| Tracking events | not applicable: no new voter action; the page video keeps one tracking event across kept navigations (`endTrackingOnNavigate`, 04) |
| Svelte component guidelines | met: runes props, `concatClass`, restProps |
| Errors handled and logged | met: invalid stored `pages` dropped member-wise on read; editor refuses with named members |
| Failing checks | met: gates green after 46676615f |
| Shared dependencies not unduly affected | met: `sanitizeHtml` keeps its profile for its other call sites; partner logos on `pickLocaleImage` unchanged in behaviour; voter-results-redraw, cold-entry-dataroot green |
| WCAG A/AA | met: axe in component tests and a11y-smoke green; decorative heroes presentational; alt per locale |
| Keyboard and screen reader | met: no new interactive voter control; editor slots use the shared `Input` |
| No hard-coded locale | met: no `'en'`/`'fi'` in non-test source of the phase diff |
| Tests assert behaviour | met: counts derived; the one new timeout is a ceiling |
| Docs where necessary | met (09) |
| Comment hygiene | fixed (01f58e7e7), see above |
| Clean linear history, commit guidelines | met on the feature branch (one fixup-style commit per finding; squash is the PR's concern) |
| No fixes of itself | not applicable before the PR cut; the review stack squashes |
| Formatting separate | met (style commits 7e15f661d, 6294f1e91) |
| `[db]` tag | not applicable: no migration (A9) |
| E2E fixtures, Supabase backend/adapter, Edge Functions sections | not applicable: no canonical E2E, schema, adapter or function change |

**Gates** (on 01f58e7e7, unit rerun on 46676615f):

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 |
| lint chain (`turbo lint`, `eslint tests`, `typecheck:tests`, turbo typecheck without supabase, supabase typecheck with DENO_CERT, the lint:check asserts) | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend check` | exit 0 |
| `yarn test:unit` | first run exit 1: 1 timeout (below); rerun after the fix exit 0: frontend 14032 passed / 33 skipped, app-shared 714, dev-seed 1502, supabase 1897, data 341, repo-gates 391 / 1 skipped, the rest green |
| every root `assert:*` (26 scripts) | all ok |
| `git diff --exit-code packages/supabase-types` | 0 |

## Task 2: targeted runs

Baseline: `223-full`, the last complete full run. It listed 1127 tests; the per-project listed counts are the baseline. `223-full-2` was stopped by an operator ruling and is not evidence. No canonical test was added in this phase, so the expected delta is 0 for every project.

| Run dir | Project run | Exit | Void | Passed / listed | Target projects (count = 223-full) |
| ------- | ----------- | ---- | ---- | --------------- | ---------------------------------- |
| `tests/e2e-runs/224-close-cold-entry-dataroot` | cold-entry-dataroot | 0 | no | 7 / 7 | cold-entry-dataroot 5 = 5 |
| `tests/e2e-runs/224-close-voter-results-redraw` | voter-results-redraw | 0 | no | 7 / 7 | voter-results-redraw 5 = 5 |
| `tests/e2e-runs/224-close-a11y-smoke` | a11y-smoke | 0 | no | 28 / 28 | a11y-smoke 26 = 26 |
| `tests/e2e-runs/224-close-perm-org-matching` | perm-org-matching | 0 | no | 584 / 584 | perm-org-matching 3 = 3, perm-branding-editor 15 = 15, perm-front-page 12 = 12, voter-journey 3 = 3; all 112 projects in the run equal 223-full's listing |

No failed, flaky, skipped or did-not-run test. No title change. Delta 0. The plan's verify loop looks for a `224-close-<project>` directory per project; perm-branding-editor, perm-front-page and voter-journey have none, because the perm-org-matching run covers them (and the throwaway run covers them again).

## Task 3: throwaway browser proof

The spec ran under `perm-front-page` through an uncommitted widening of its chain entry: `specMatch: /[\\/](perm-front-page\.spec|224-content-pages\.throwaway\.spec)\.ts$/, workers: 1`. Afterwards `tests/playwright.config.ts` was checked out from HEAD and the spec moved to `.planning/workstreams/voter-production/phases/224-content-pages/throwaway/224-content-pages.throwaway.spec.ts`; `tests/` is clean.

| Run dir | Exit | Result | Cause and fix |
| ------- | ---- | ------ | ------------- |
| `224-throwaway` | 1 | 448 passed, 1 failed, 5 did not run | Test fault: test 1 opened `/about` for `fi`, but the test route builder leaves the locale out. Now `localePath('fi')` + route. |
| `224-throwaway-2` | 1 | 450 passed, 1 failed, 3 did not run | Test fault: test 3 expected the election list to stay visible without the date. The dataset's election has no info text, so the list then holds only an empty `<p>` and is hidden. Now asserts attached and no date line. The empty `<p>` predates this phase and is logged in deferred-items.md. |
| `224-throwaway-3` | none | killed | The container restarted mid-run: no `wrapper-exit`, not evidence. The directory is kept. |
| `224-throwaway-4` | 1 | 453 passed, 1 failed | All six throwaway tests passed. perm-front-page's own "showShare off hides the share button" failed: the timeline in results.json shows the throwaway's `finally` restore of the settings row (worker 40, test 6 ending 22:26:25.6) landing just after that test wrote `showShare: false` (worker 41, from 22:26:22.7). Root cause: two files writing one settings row in parallel workers. Fix: `workers: 1` on the widened entry, and the spec header now states the constraint. |
| `224-throwaway-5` | 0 | **454 / 454 passed**, no void | perm-front-page 18 = 12 own + 6 throwaway; perm-branding-editor 15, voter-journey 3 |

What the six tests prove in Chromium: (1) the About image hero shows the default files with the en alt under `en`, and the `byLocale.fi` file with the fi alt under `/fi`. (2) `about.showOrganizationMatching` and `about.showSource` false remove both sections. An `about.content` override with `<strong>`, `<img onerror>`, a `javascript:` link and a normal link renders the `strong`, no `img`, no `onerror` anywhere, no `javascript:` href, and gives the normal link `rel="noopener noreferrer"` and `target="_blank"`; no JS dialog opened. (3) A `none` hero on Info shows no hero, and `info.showElectionDate: false` removes the date line. (4) An intro video hero shows in the layout player with its track while the steps stay listed; `intro.showSteps: false` hides them. (5) The results image hero shows with its alt above the ingress. (6) A results video hero plays, keeps playing across an entity-tab switch, is paused but not ended when an org's drawer opens, stays loaded after the drawer closes, and is hidden after a client-side navigation to About. Test 6 leaves through an anchor injected into `<main>`, so the navigation is client-side; it goes to About rather than Questions, because both are outside results and clear the player the same way.

## Task 4: flags for Kalle's localized-images branch (aggregated, phase 224)

| File | Change | Commits |
| ---- | ------ | ------- |
| `packages/app-shared/src/data/schemas/storedImage.schema.ts` | new `StoredLocalizedImageSchema` (strict `{ path, pathDark?, width?, height?, focalPoint? }`) and `StoredLocalizedPosterSchema` (`StoredPosterSchema` + `byLocale`) | db9633c34 |
| `packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts` | `StoredPartnerLogoImageSchema` is now the shared `StoredLocalizedImageSchema` | db9633c34, 7e15f661d (import order) |
| `packages/app-shared/src/data/utils/pickLocaleImage.ts` | new `pickLocaleImage(image, locale)` | db9633c34 |
| `packages/app-shared/src/data/schemas/storedCustomization.schema.ts` | new `pages` member (`StoredContentPagesSchema` in `storedContentPages.schema.ts`) | 83c2aef9f |
| `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` | customization resolution: `result.pages = parseStoredContentPages(...)` | 36c5de5c3 |
| `apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts` | resolves through `pickLocaleImage` | 36c5de5c3 |
| `apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte` | slot type widened to page hero slots, action names by slot kind, new `note` prop | 37d5713a4, 6294f1e91 |
| `apps/frontend/src/lib/server/branding/brandingActions.ts` | `loadBranding` answers `pageHeroes`, `RESET_NOTICES.pages`, `BrandingPageHeroSummary` | b5eedf3d4, 8b87d66d5 |
| `apps/frontend/src/lib/server/branding/brandingUpload.ts` | `PAGE_HERO_RULE` in `checkImageUpload`; `referencedBrandingPaths` collects `pages` image paths including `byLocale` | b5eedf3d4 |

Unchanged in the whole phase: the staticSettings schema (`staticSettings.schema.ts`, no commit in `7a53bd313..HEAD`) and the account mail settings function (`account_access_mail_settings`; the phase has no migration). Related, not on the list: the new `pageHeroActions.ts` (1dfe563ab, b5eedf3d4), `brandingGroups.ts` and `imageSlotInfo.ts` (`pages` group and slots).

### Note for the coordinator to forward to Kalle

> Kalle, the shared per-locale image shape from Phase 224 is on `feat/voter-production-readiness`, so `feat/localized-branding-images` can rebase onto it.
>
> - `StoredLocalizedImageSchema`, in `packages/app-shared/src/data/schemas/storedImage.schema.ts`, is strict and exactly the shape we agreed: `{ path, pathDark?, width?, height?, focalPoint? }`, with no alt. `StoredLocalizedPosterSchema` = `StoredPosterSchema.extend({ byLocale: record(locale -> StoredLocalizedImageSchema) })`, and the alt stays the poster's localized `alt` (db9633c34).
> - `pickLocaleImage(image, locale)`, in `packages/app-shared/src/data/utils/pickLocaleImage.ts`: the locale's `byLocale` entry replaces the light and dark files, size and focal point together; otherwise the default image's own are returned. It never returns the alt (db9633c34).
> - Partner logos now use both: `StoredPartnerLogoImageSchema` is the shared schema, and `parsePartnerLogos.ts` resolves through `pickLocaleImage` (db9633c34, 36c5de5c3). Their behaviour is unchanged.
> - The content-page heroes are the first new consumer. `customization.pages.<page>.hero = { type: 'image', image: StoredLocalizedPoster }` (or emoji/video/none) for about, info, privacy, intro and results (83c2aef9f). The Supabase provider resolves it per request locale with `pickLocaleImage` plus `parseStoredPoster` (36c5de5c3).
> - In the editor, `ImageSlot.svelte` now also edits the five page hero slots (light, dark, alt per locale, and an optional `note`) (37d5713a4). Per-locale replacement uploads are still import-only. `brandingActions.ts` and `brandingUpload.ts` changed for the page heroes (b5eedf3d4, 8b87d66d5), so expect conflicts there. Unchanged: the staticSettings schema and the account mail settings function.
> - Docs: developers-guide app-customization, § Per-locale images and § Content pages (8a8b726fe).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Planning reference in a test comment**
- **Found during:** Task 1 (hygiene read)
- **Fix:** `markdown.test.ts` describes the injection payloads instead of citing the spike
- **Commit:** 01f58e7e7

**2. [Rule 1 - Bug] Whole-editor axe test timed out under the parallel unit run**
- **Found during:** Task 1 (`yarn test:unit`)
- **Issue:** with plan 08's Content pages group mounted, axe over the whole branding editor takes about 2.2 s alone. Under turbo's parallel unit run on 4 CPUs it passed vitest's default 5 s.
- **Fix:** an explicit 20 s timeout (`AXE_TIMEOUT_MS`) on that one test; the group-scoped axe test keeps the default
- **Commit:** 46676615f

**3. [Rule 1 - Bug] Throwaway concurrency with perm-front-page.spec.ts**
- **Found during:** Task 3 (224-throwaway-4)
- **Fix:** `workers: 1` on the uncommitted widening, and the constraint is in the parked spec's header (no committed config change)

The throwaway's own route and assumption faults (runs 1 and 2) were test-authoring errors, fixed before the parked copy. One out-of-scope finding is logged in `deferred-items.md`.

## Verification

- Gates green (Task 1). Seven targeted projects green at baseline counts, delta 0 (Task 2). Throwaway green in `224-throwaway-5`, then parked; `tests/` clean and `tests/playwright.config.ts` equal to HEAD (Task 3).
- No full suite and no CI evidence push (standing rule 2026-12-18; Phase 229 makes the full run).
- No void marker in any run directory. `224-throwaway-3` has no `wrapper-exit` (container restart) and is not evidence.

## Self-Check: PASSED

The parked spec and deferred-items.md exist; commits 01f58e7e7, 46676615f and 7671af926 are in `git log`; the run directories above exist with the stated `wrapper-exit` values.
