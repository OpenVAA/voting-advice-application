---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 09
subsystem: tests/a11y, scripts/guards, frontend/admin-kit
tags: [admin, kit, a11y, axe, e2e, lint, bundle, skills]
requires:
  - the kit and its migrated pages (241-01..08), the content anchors admin-jobs-stats / admin-question-info-form / admin-argument-condensation-form (241-07)
  - scripts/assert-admin-kit-markup.mjs (241-02), e2e-hold.sh and project-pins.mjs (241-01)
provides:
  - E2E project admin-a11y-scan (KIT-06): 7 protected Admin pages x light/dark = 14 scans, in the PLAYWRIGHT_NO_A11Y block and PERM_CHAIN_ANCHOR
  - assert-a11y-scan-wiring Check 5 for admin-a11y-scan; the gated-block bound widened to {0,2400}
  - yarn lint:check runs yarn assert:admin-kit-markup (KIT-03)
  - KIT-04 measurement against the pre-phase tree, with measure.mjs and bundle-compare.mjs
  - the components skill describes the delivered kit
affects: [241-10, 245, 248]
tech-stack:
  added: []
  patterns: [one admin persona per scan project under its own address prefix with a zero-leftover afterAll, A/B/HEAD production builds to split a voter-closure delta into catalogue and code]
key-files:
  created:
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/scripts/measure.mjs
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/scripts/bundle-compare.mjs
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-09-e2e.md
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-09-guard.md
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-09-bundle.md
  modified:
    - tests/tests/utils/invitationConstants.ts
    - tests/playwright.config.ts
    - scripts/assert-a11y-scan-wiring.mjs
    - tests/README.md
    - package.json
    - apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte
    - apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte
    - apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte
    - .claude/skills/components/admin-kit.md
    - .claude/skills/components/SKILL.md
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
decisions:
  - "U-08 implemented as planned: admin-a11y-scan has its own admin persona (e2e-admin-a11y-scan-), data-setup-base as its only dependency, an empty stored session, membership in PERM_CHAIN_ANCHOR and the PLAYWRIGHT_NO_A11Y block; not the data-setup-admin-auth session, which waits for the whole perm chain"
  - "U-13: no lint rule added, because Phase 240 adopted no library; the evidence is bits-ui in 0 client files of A, B and HEAD and 0 kit markers in the voter closure"
  - "The question-info entry chooses the first election and 'Selected questions' in the browser so that the scrolling list is laid out, then asserts tabindex 0, overflow-y auto and max-height equal to half the viewport. As loaded, the page does not render the list"
  - "The contestant-page entry checks the short-name locale inputs, not the name ones: a candidate's page has first and last name plus the localized short name, and only an organization's page has a localized name"
  - "Muted text on the jobs surfaces uses text-secondary (the colour small-info uses) instead of base-content at 60-70 % opacity, which measured 3.67-3.69:1 on the light theme"
metrics:
  duration: ~4 h 10 min (of which ~2 h 50 min E2E: about 1 h 10 min waiting on the shared stack lock behind 244-full, and 45 min for the admin-access chain run)
  completed: 2026-12-13
  tasks: 3
  files: 19
---

# Phase 241 Plan 09: Admin a11y scan project, markup guard in lint, bundle measurement Summary

The new `admin-a11y-scan` project scans the Admin App's seven protected pages in the light and the dark theme, 14 tests. Its first red run found three real AA contrast failures on the jobs surfaces. They were fixed, the project was seen red again on the seeded `image-alt` alone, and it is now green 16/16. `yarn lint:check` runs the markup guard, which was seen failing on a seeded raw `<button>`. A three-build measurement shows that no kit module and no `bits-ui` reaches the voter app. The components skill now describes the delivered kit.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | admin-a11y-scan: spec, prefix, config, wiring checks, README; red then green | 68df53905 (test), b59f52e3a (evidence) |
| — | Rule 1 fix found by the red run: AA contrast on the jobs surfaces | db3edc892 |
| 2 | Markup guard in lint:check with a seeded negative control; KIT-04 bundle and CSS measurement | f63c3cc83 |
| 3 | Components skill describes the delivered kit | b44e7e789 |

## What was built

- **`tests/tests/specs/admin/admin-a11y-scan.spec.ts`** declares seven `declareLightAndDarkScans` entries: `admin-home`, `admin-contestants-list`, `admin-contestant-page`, `admin-pending-tasks`, `admin-jobs`, `admin-question-info` and `admin-argument-condensation`. Every test signs in through the login form as the spec's own admin. The subject candidate is `test-e2e-base-ca-ba-1`, resolved by external id with exactly one row asserted. `beforeAll` pre-clears the prefix and makes the admin. `afterAll` removes the admin and asserts 0 users left under `e2e-admin-a11y-scan-`. Each content anchor (`header-logout`, `admin-contestants-table`, `admin-contestant-fields-form`, `admin-pending-tasks-total`, `admin-jobs-stats`, `admin-question-info-form`, `admin-argument-condensation-form`) is asserted before the scan, so a scan of an error or redirect page cannot pass.
- **`tests/playwright.config.ts`**: the project is in the `PLAYWRIGHT_NO_A11Y` array after `contestant-a11y-scan`, with a LEAF comment. The anchor's conditional entry is now `['contestant-a11y-scan', 'admin-a11y-scan']`, and a docblock paragraph gives the reason. No other project collects the spec: the `--list --reporter=json` count is 0 for `admin-contestants`, `admin-access`, `admin-account-flows` and `admin-nomination-review`, and 14 for `admin-a11y-scan`.
- **`scripts/assert-a11y-scan-wiring.mjs`** adds Check 5 (the project, its `testMatch`, its empty `storageState`, its `data-setup-base` dependency, its gating and its anchor entry) and a `GATED_FILES` entry for the spec's `themedAxeScans` import. The gated-block bound is widened from 900 to 2400; the block now measures 2,176 characters. Each of the four negative controls exited 1, and the restored tree exits 0.
- **`tests/README.md`**: an admin table row, a default-on a11y table row, the opt-out lines, a section "The Admin App's accessibility scans" and a scans paragraph naming the seven entries and the 14 scans.
- **`package.json`**: `lint:check` now has `… yarn assert:a11y-scan-wiring && yarn assert:admin-kit-markup && …`. The guard reports 0 findings in 80 files (78 before the migration), and the login page's hidden `redirectTo` input is not flagged.
- **KIT-04** (`evidence/241-09-bundle.md`). PRE = `7b4c9acbc`, the parent of the first `adminApp.kit.json` commit. Three builds: A is the pre-phase tree, B is the pre-phase sources with the phase's messages, HEAD is `db3edc892`.

| | A | B | HEAD | HEAD − A |
|---|---|---|---|---|
| Voter JS closure (86 files) raw / gzip | 1,914,660 / 583,667 | 1,919,004 / 585,008 | 1,919,245 / 584,749 | +4,585 / +1,082 |
| Admin-only JS (37) | 225,840 / 76,926 | 225,840 / 76,964 | 237,046 / 80,804 | +11,206 / +3,878 |
| `app.css` (2) | 188,070 / 30,748 | 188,070 / 30,748 | 187,352 / 30,704 | −718 / −44 |
| `bits-ui` files (voter / all JS / all CSS) | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | — |

  - B − A (+4,344) is the catalogue chunk alone: in `en`, 18 keys added, 10 retired and the U-17 retext, × 7 locales.
  - HEAD − B is +241, not 0. Of that, +314 is the shared Svelte runtime chunk, which now carries the customizable-`<select>` support that `FormField`'s `select` kind compiles to; −47 is the catalogue chunk's renamed bindings; +25 is the start entry's hash list; and 47 files moved by −7 to +6 bytes of renamed imports. Every changed file has 0 kit markers.
  - Kit markers in voter files: 0 in A and 0 in HEAD. Admin-only files in HEAD hold `max-h-[50vh]` ×1 and `items-start border-s-4` ×1.
  - Every class selector added to `app.css` is attributed to the kit, and every removed one to the migrated pages.
  - HEAD's `app.css` contains `max-height:50vh` and `border-inline-start-width:4px`.
- **Skill**: `admin-kit.md` has a delivered-component table with ten rows, giving each component's import path, essential props and what it composes. `LocalizedField` is described as native inputs in the FormField style. The six inline row confirms stay inline, and dialog-mode confirms are `ConfirmDialog`. It adds a "Rules the kit enforces" list and a "Measured after Phase 241" table beside the 240 baseline. `SKILL.md` names the kit, and its `AdminTable` bullet now covers `sortable`, `sort`, `pagination` and `empty`. `audit-skill-links.sh components` exits 0. The kit lives outside the docs generator's three target directories, so `generate:docs` is unaffected.

## E2E: deltas and title pins against the last full run (`243-full`, 1028/1028)

| Run | HEAD | Exit | Result | Against `243-full` |
|---|---|---|---|---|
| `241-09-admin-a11y-scan-red` | a6c0714ce (+ seed) | 1 | 12 passed, 4 failed (the 2 jobs scans, plus question-info and argument-condensation on `color-contrast`) | red control spoiled by real defects; see deviations |
| `241-09-admin-a11y-scan-red-r2` | f63c3cc83 (+ seed) | 1 | 14 passed, 2 failed: `admin-jobs` and `admin-jobs (dark)`, on `image-alt` only | `e2e-spec-verdict --failed-test admin-jobs --failure-contains image-alt`: exit 0 |
| `241-09-admin-a11y-scan` | b44e7e789 | 0 | 16/16 | **admin-a11y-scan +14** (0 → 14). The 14 ADDED titles are `axe accessibility scan — <name>` and `… (dark)` for the seven names. `project-pins.mjs`: OK |
| `241-09-admin-contestants` | b44e7e789 | 0 | 49/49 | admin-contestants 47 → 47, delta 0, no title changed |
| `241-09-admin-access` | b44e7e789 | 0 | 887/887 (whole perm chain, 45.4 min) | 119 projects. All have delta 0 except admin-a11y-scan (+14). No title removed |

The phase's summed delta from this plan is **+14** (admin-a11y-scan). No run was void.

## Unit suite

After `yarn build` (full turbo cache), `yarn workspace @openvaa/frontend test:unit` gave Test Files 440 passed, 1 skipped (441); Tests **12349 passed, 33 skipped** (12382). This is identical to 241-08. `invitationConstants.test.ts` passes 2/2.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] AA contrast on the jobs surfaces**
- **Found during:** Task 1, first red run.
- **Issue:** The light scans of `admin-jobs`, `admin-question-info` and `admin-argument-condensation` failed axe `color-contrast`. The jobs page's `stat-title` labels measured 3.69:1, and `FeatureJobs`' "No active jobs" / "No past jobs" lines (`text-base-content/60`) measured 3.67:1. Dark passed.
- **Fix:** The stat titles take `text-secondary`. Every `text-base-content/60` and `/70` in `FeatureJobs` and `JobDetails` becomes `text-secondary` (`#666666` light, `#8c8c8c` dark), the colour `small-info` uses.
- **Files modified:** `apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte`, `apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte`, `apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte`.
- **Commit:** db3edc892. The 15 jobs unit tests pass. The fix's routes were then covered by targeted `admin-contestants` and `admin-access` runs.

**2. [Rule 3 - Blocking] The red control was made a second time under `-red-r2`**
- The first red directory failed two tests besides the seeded ones, so the plan's `--failed-test admin-jobs --failure-contains image-alt` fails on it (recorded in the evidence). The run was made again under `241-09-admin-a11y-scan-red-r2` after the fix, and that run satisfies the verdict exactly. The plan's `<automated>` line names the first directory. Read it with `-red-r2`.

**3. [Rule 3] `--passed admin-a11y-scan.spec.ts` cannot hold**
- `declareLightAndDarkScans` calls `test()` inside `themedAxeScans.ts`, so Playwright reports every scan's location as that file. The equivalent check is `e2e-spec-verdict.mjs <dir> --passed themedAxeScans.ts --passed-test 'axe accessibility scan — admin-'`, which exits 0. `project-pins.mjs` exits 0 with exactly 14 ADDED.

**4. Spec details the plan worded differently**
- The contestant-page entry asserts `admin-contestant-field-short_name-en` rather than `name` inputs. A candidate's page has no localized `name`.
- The question-info entry selects an election and "Selected questions" so that the list exists. It then asserts the cap directly with `toHaveCSS('max-height', <half the viewport>px)`; a scrollHeight comparison was not used, because a raw `expect` in a non-test function trips `playwright/no-standalone-expect`.
- Locators use `getByRole` (`combobox`, `radio`, nested `group`), as the repo's `playwright/no-raw-locators` rule requires.

**5. KIT-04 marker set**
- The plan's `rounded-box border-s-4` is `ErrorSummary`'s class string. `ErrorSummary` has no consumer yet and is tree-shaken from every build. `items-start border-s-4`, StatusBanner's string, was added as a third marker, and it is the banner's positive control.

**6. Order of commits**
- Task 2 (`f63c3cc83`) was committed before Task 1's test commit. The shared stack's lock was held by 244-full for about 40 minutes, so the three production builds ran while no hold of this worktree was in flight. The queued red hold had been stopped before taking the lock and was requeued after the last build.

## Known Stubs

None.

## Threat Flags

None. The new persona is covered by T-241-27: its own prefix in `INVITATION_ADDRESS_PREFIXES`, a pre-clear, and removal with a zero-leftover assertion.

## Self-Check: PASSED

- Files: `tests/tests/specs/admin/admin-a11y-scan.spec.ts`, `P241/scripts/measure.mjs`, `P241/scripts/bundle-compare.mjs`, and `P241/evidence/241-09-{e2e,guard,bundle}.md` are all present.
- Commits: db3edc892, f63c3cc83, 68df53905, b44e7e789 and b59f52e3a are all in `git log`.
