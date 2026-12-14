---
phase: 219-runtime-per-project-branding
plan: 09
subsystem: e2e / branding
tags: [branding, e2e, perm-chain, axe, js-off, closed-project]
status: complete
requires:
  - 219-03 (get_public_app_settings answers the branding subset)
  - 219-06 (ProjectTheme SSR emission, head theme-color and favicon)
  - 219-07 (AppLogo on <picture>)
  - 219-08 (perm-branding template, writer customization passes)
provides:
  - tests/tests/specs/perm/perm-branding.spec.ts — 14 tests: JS-off first paint light/dark, hydration and a client navigation, font from storage and no foreign request, favicon and poster per scheme, axe light/dark on home, first question and results, contrast-failing theme dropped alone
  - perm-branding triad (setup, teardown, spec) as the second PERM_CHAIN entry
  - setupFromTemplate step 3c (customization replace-and-assert)
  - tests/tests/utils/branding.ts — derived expectations and page reads shared by both specs
  - tests/tests/setup/shared/runEveryStep.ts — the closed-project teardown's step runner, shared
  - perm-closed-project carries the perm-branding customization; two branded entry-screen tests
affects: [219-10]
tech-stack:
  added: []
  patterns:
    - "Expected branding values come from deriveTheme over the template's own inputs and from the paths the writer stored, never from literals"
key-files:
  created:
    - tests/tests/specs/perm/perm-branding.spec.ts
    - tests/tests/setup/perm/perm-branding.setup.ts
    - tests/tests/setup/perm/perm-branding.teardown.ts
    - tests/tests/setup/shared/runEveryStep.ts
    - tests/tests/utils/branding.ts
  modified:
    - tests/tests/setup/shared/setupFromTemplate.ts
    - tests/tests/setup/perm/perm-closed-project.teardown.ts
    - tests/tests/specs/perm/perm-closed-project.spec.ts
    - tests/playwright.config.ts
    - tests/README.md
    - packages/dev-seed/src/index.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-closed-project.ts
decisions:
  - "219-09: perm-branding runs without a serial chain; its beforeAll only reads the stored brand, and the afterAll that empties the column sits on the last describe, so a failure does not skip later tests"
  - "219-09: the closed project's branded entry tests are a top-level describe declared before the serial one, whose afterAll reopens the project"
  - "219-09: the axe red mutation sets neutral and base-content to base-300; text equal to its background (1:1) is reported by axe as incomplete, not as a violation"
metrics:
  duration: about 6 h wall clock, nearly all of it E2E runs (7 perm-branding and 2 perm-closed-project closures plus the green run)
  completed: 2026-12-14
  tasks: 3 of 3
  files: 12
---

# Phase 219 Plan 09: Branded E2E proof (perm-branding triad and branded closed-project entry screens) Summary

A `perm-branding` data triad, second in the perm chain, proves in a browser that a project's brand reaches the first server-rendered paint with no script in both schemes and survives hydration and a client navigation, that its font comes from storage with no request outside the app and Supabase, that the favicon and poster follow the scheme, that axe is clean on the branded voter routes in light and dark, and that a stored theme failing contrast is dropped alone; the terminal closed-project node proves an anonymous visitor's contestant and admin logins are branded before the project opens, and `setupFromTemplate` stops the brand from reaching any later dataset.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 (prereq) | 5e0ec5b42 | feat(219-09): export the perm-branding brand from the package root [dev-seed] |
| 1 | 99090e502 | test(219-09): perm-branding triad, its spec and the customization guard in setupFromTemplate |
| 2 RED | ba6e6a8cd | test(219-09): branded entry screens of a closed project for an anonymous visitor |
| 2 GREEN | 898baae2d | feat(219-09): the closed project carries the perm-branding customization [dev-seed] |
| 3 (fix found by red run) | 48eb8127c | test(219-09): perm-branding runs its tests unchained, the restore on its last describe |
| 3 (fix found by red run) | 161a37952 | test(219-09): the closed project's branded entry tests run before and outside its serial chain |
| gate | 5af2adb71 | style(219-09): sort the closed-project template's imports [dev-seed] |
| gate | e017e533d | docs(219-09): word the perm-branding rigidity contract without the forbidden call names |

## What was built

- **setupFromTemplate step 3c** (after the settings replace and the 3b overlay): a template whose `app_settings.fixed[0]` has no own `customization` gets `removeBrandingObjects()`, `replaceAppCustomization({})` and `getAppCustomization()` asserted `toEqual({})`; a template that declares one is asserted to have the template's key set persisted and to pass `validateStoredCustomization`.
- **perm-branding triad**: setup `setupFromTemplate('perm-branding', { extraTeardownPrefix: ['test-', 'e2e-perm-'] })`; teardown runs three independent steps through `runEveryStep` (empty the column, remove the branding objects, `runTeardownAsserted`). `{ name: 'perm-branding' }` is the second `PERM_CHAIN` entry, after `perm-1e1cg1co`, before `perm-2e-shared`, with a one-line comment; no comment naming the chain head changed. Both README diagrams gained `data-setup-perm-branding`.
- **perm-branding.spec.ts** (14 tests, one test type `minimalVoterResultsTest`): JS-off first paint light and dark (every `themeDeclarations` variable, `--font-base`, header bar background, both theme-color metas, header logo `currentSrc`); hydration plus a click from home to the intro (one `#project-theme`); font (`document.fonts.check`, a loaded `E2E Brand Sans` face, the preloaded face requested exactly once, no foreign origin); favicon links and poster `<picture>` light, and the dark poster in a born-dark context; axe on home, first question and results in light and born-dark (after `assertDarkThemeApplied`); a theme whose light primary equals its light base (asserted to throw `ThemeContrastError`) written directly and dropped alone, then the stored brand written back and asserted `toEqual`.
- **utils/branding.ts**: `brandingUrlsOf` (validates the stored value with `validateStoredCustomization` and builds the public URLs), `expectPalettePainted`, `expectBrandFont`, `expectHeaderBackground`, `expectHeaderLogo`, `expectBrandFavicon`, `expectThemeColors`, `expectProjectThemeCount`, `expectPoster`. The raw locators for head elements, the logo image and the poster `<picture>` sit in three private helpers, each with a `// reason:` line.
- **Closed project**: the template passes `customization: PERM_BRANDING_CUSTOMIZATION`; the teardown also empties the column and removes the branding objects (five steps); the spec has a describe with one JS-off test per scheme over the contestant login and the admin login (full palette, font, logo, favicon). README: "asserts three things" and the third bullet.

## E2E

Every run: `flock … tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>`. No run was void (no `VOID-host-suspend.txt` anywhere).

| Run dir | Head (+ uncommitted mutation) | Result |
|---------|-------------------------------|--------|
| `219-09-perm-branding-red` | 99090e502, ProjectTheme mount and AppLogo `<source>` removed | exit 1: 391 passed, 1 failed, 13 did not run. The first test (JS-off light) failed on the default palette; the serial chain skipped the other 13, so the spec was restructured (48eb8127c) |
| `219-09-perm-branding-red-2` | 48eb8127c, same mutation | exit 1: 399 passed, 6 failed. Failed: JS-off light and dark, hydration light and dark (default palette), font (no loaded `E2E Brand Sans` face), contrast-drop (`--font-base` is Inter). Favicon, poster and the six axe scans passed |
| `219-09-perm-branding-red-contrast-drop` | 48eb8127c, `resolveCustomization` returns `{}` when the theme cannot be derived | exit 1: 404 passed, 1 failed: test (6) alone, on `--font-base` (the brand font gone with the whole customization) |
| `219-09-perm-branding-red-axe` | 48eb8127c, `base-content` = `base-100` in both schemes | exit 1: 399 passed, 6 failed: (1)/(2) ×4 and only `branded-results` and `branded-results (dark)` among the scans; home and question passed (see deviation 4) |
| `219-09-perm-branding-red-axe-2` | 48eb8127c, `neutral` and `base-content` = `base-100` | incomplete: the session's container restarted at test ~306/405; no wrapper exit. Not evidence |
| `219-09-perm-branding-red-axe-3` | same mutation as axe-2, after `openvaa-stack-up` | exit 1: same 6 failures as red-axe: 1:1 text is axe-incomplete, not a violation |
| `219-09-perm-branding-red-axe-4` | 48eb8127c, `neutral` and `base-content` = `base-300` | exit 1: 395 passed, 10 failed: all six axe scans with `color-contrast` only, plus (1)/(2) ×4; font, favicon, poster ×2 and (6) passed |
| `219-09-perm-closed-project-red` | 48eb8127c, `_getAppCustomization` returns `{}` for a closed project | exit 1: 1039 passed, 1 failed (branded light), 19 skipped by the serial describe; the describe was moved out of it (161a37952) |
| `219-09-perm-closed-project-red-2` | 161a37952, same mutation | exit 1: 1057 passed, 2 failed: the two new branded entry tests (default palette); everything else passed |
| **`219-09-perm-closed-project`** | **5af2adb71, clean tree** | **Green.** `wrapper-exit` 0, 2026-12-14T19:56:19Z to 20:53:57Z (Playwright 57 min). 1059 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight 1 success, 0 failures; restore ok |

The green closed-project run's closure is every project of the suite, including `data-setup-perm-branding`, `perm-branding` and `data-teardown-perm-branding`, `a11y-smoke`, `voter-prefs-tracking` and every perm and base project whose setup now passes through step 3c. That one run is the final targeted run for every project this plan touches; no separate green `219-09-perm-branding` run was made (each later perm-branding red run already showed every non-mutated test green). No new browser storage key is written, so `privacyAllowlists.ts` is unchanged.

**Deltas against `tests/e2e-runs/219-08-perm-closed-project/results.json`** (138 projects, 1041 tests) **to `219-09-perm-closed-project`** (141 projects, 1059 tests):

- new `data-setup-perm-branding` +1 (`import perm-branding dataset`)
- new `data-teardown-perm-branding` +1 (`delete perm-branding dataset and its branding`)
- new `perm-branding` +14
- `perm-closed-project` 22 → 24 (+2: `the contestant login and the admin login paint the brand (light)` / `(dark)`)
- every other project 0; no title removed or changed (title pins: none)

Phase 219's summed deltas through 219-09: +18 tests, +3 projects against the 221-full-2 baseline.

## Gates

| Gate | Result |
|------|--------|
| `yarn build` | green |
| `yarn lint:check` | green after 5af2adb71 (import order in the template) |
| `yarn format:check` | green |
| `yarn workspace @openvaa/frontend check` | 3928 files, 0 errors, 0 warnings |
| `yarn typecheck:tests` | green |
| `yarn test:unit` | 27/27 turbo tasks; dev-seed 82 files / 1343 tests |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn assert:a11y-scan-wiring` | 0 violations |
| Plan greps | `name: 'perm-branding'` once, directly after `perm-1e1cg1co`, before `perm-2e-shared`; no changed line naming `1e1cg1co`; `ThemeContrastError` and `deriveTheme(PERM_BRANDING_THEME)` in the spec, no `'#rrggbb'` literal, no `AxeBuilder`, no `expect.soft` / `.catch(`; `replaceAppCustomization` in step 3c; `data-setup-perm-branding` twice in the README, each right after the `(FIRST` line; `PERM_BRANDING_CUSTOMIZATION` in the template; `removeBrandingObjects` in the closed-project teardown; `asserts three things` once |

## Deviations from Plan

1. **[Rule 3 - Blocking] `PERM_BRANDING_THEME` was not exported from `@openvaa/dev-seed`'s root.** The package exports only `.`, and plan 08 re-exported the constants from `templates/index.ts` alone. The root now exports the three brand constants (5e0ec5b42).
2. **[Rule 1 - Bug] Serial mode hid red tests.** The first red run showed one failure and 13 did-not-run. perm-branding no longer runs serially: `beforeAll` only reads, and the `afterAll` that empties the column moved to the last describe (the plan put it on the file). The closed-project branded describe moved from inside the serial describe to a top-level describe before it, for the same reason; it still runs while the project is closed (48eb8127c, 161a37952).
3. **`assertAxeScan` takes `(page, route, testInfo, label)`**, not `(page, label)`. The scans pass route entries (`raw` for home and question, `answered` for results through `minimalVoterResultsPage`).
4. **Axe red mutation changed.** The plan's `base-content` = `base-100` reddened only the results scans: home and question text use `neutral`, and text equal to its background is axe-incomplete (`equalRatio`), not a violation. The recorded axe red run sets `neutral` and `base-content` to `base-300` (about 1.25:1), which fails every scan with `color-contrast`.
5. **Raw locators.** The test ESLint config forbids `.locator()`; head elements, the logo image and the poster `<picture>` are reached through three helpers in `utils/branding.ts`, each with a `// reason:` line. The header bar's background is read through the menu toggle's test id with `evaluate` on its parent.
6. **Extra shared modules.** `utils/branding.ts` (both specs use it) and `setup/shared/runEveryStep.ts` (the closed-project teardown's runner, now shared with the perm-branding teardown, with a label argument).
7. **Closed-project tests check the full palette**, not only `--color-primary`, `--color-base-100` and `--line-color`.
8. **One green run.** Per the operator's brief, the final green run is `perm-closed-project`, whose closure contains perm-branding; there is no separate `219-09-perm-branding` green directory.
9. **Interrupted run.** `219-09-perm-branding-red-axe-2` stopped when the session's container restarted; `openvaa-stack-up` brought the stack back, imgproxy was reachable from storage, and the run was repeated as `red-axe-3`.
10. **Comment-only commit after the green run.** The plan's `expect.soft|.catch(` grep matched the spec's rigidity-contract docblock, so e017e533d rewords that one comment line. No code, test or title changed; the green run's head is 5af2adb71.

## Known Stubs

None.

## Threat Flags

None beyond the register: T-219-02 (the font test fails on any request origin other than the app's and Supabase's), T-219-06 (the closed-project tests show anon receives the branding subset), T-219-B (step 3c, the last describe's `afterAll`, and both teardowns empty the column and remove the objects).

## Self-Check: PASSED

- FOUND: every file in key-files
- FOUND: commits 5e0ec5b42, 99090e502, ba6e6a8cd, 898baae2d, 48eb8127c, 161a37952, 5af2adb71, e017e533d
- FOUND: green `tests/e2e-runs/219-09-perm-closed-project` (wrapper-exit 0, 1059 passed, no VOID marker); red dirs with wrapper-exit 1: perm-branding-red, -red-2, -red-contrast-drop, -red-axe, -red-axe-3, -red-axe-4, perm-closed-project-red, -red-2
- `git status --short apps packages tests` empty after the restores
