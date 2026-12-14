---
phase: 219-runtime-per-project-branding
plan: 10
subsystem: docs / e2e / a11y
tags: [branding, docs, todo, visual, full-run, focus]
status: complete
requires:
  - 219-01..09 (the branding implementation and its E2E proof)
provides:
  - "Developers' Branding section in app-customization (stored members, validation on write and read, head emission, third-party stylesheet opt-in, closed-project subset, hosted CORS check, CSP note, Safari favicon note, no automatic deletion of replaced files)"
  - "Branding pointers in the styling, static-settings and publishers' app-settings pages"
  - "Generated component pages for ProjectTheme (new) and AppLogo (changed)"
  - "Todo #844 closed with resolves_phase 219 and a Resolution section"
  - "focusNavigationTarget yields to a focus move or a pointer press made before its first frame"
  - "Visual check green with no baseline written; the phase's full run green, 1059/1059"
affects: [phase 219 verification]
tech-stack:
  added: []
  patterns:
    - "The post-navigation focus reset compares against the element focused when it was called, not when its first frame ran"
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/projectTheme/ProjectTheme/+page.md
    - .planning/todos/done/2026-11-28-runtime-theme-colors-and-font.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/styling/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/appLogo/AppLogo/+page.md
    - apps/frontend/src/lib/utils/focusNavigationTarget.ts
    - apps/frontend/src/lib/utils/focusNavigationTarget.test.ts
decisions:
  - "219-10: the post-navigation focus reset is cancelled by any focus move or pointer press after afterNavigate, including before its first animation frame; focus that fell back to the body is not a move"
  - "219-10: the docs say the Admin App has no customization editor; validateStoredCustomization is the check a writer runs, and the dev-seed writer runs it"
metrics:
  duration: about 3 h 40 min wall clock, most of it two full E2E runs
  completed: 2026-12-14
  tasks: 3 of 3
  files: 10
---

# Phase 219 Plan 10: Docs, todo #844, visual check and the phase's full run Summary

**Runtime branding is documented for developers and publishers, with the third-party stylesheet opt-in, the hosted CORS check and the CSP requirement spelled out. Todo #844 is closed. The default-brand screenshots are unchanged. The phase's full run is green at 1059 of 1059, after a fix to the post-navigation focus reset. The first full run had exposed it: the reset could take focus from an element the user had just focused.**

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 114118c41 | docs(219-10): document runtime per-project branding |
| 1 | 301ce8a38 | docs(219-10): close todo #844, runtime theme colours and font |
| 3 (fix, RED) | bcab5bf47 | test(219-10): the navigation focus reset yields to a focus move or a press before its first frame |
| 3 (fix, GREEN) | 1c8f39366 | fix(219-10): the navigation focus reset never takes focus moved before its first frame |

## Task 1: Docs and the todo

- **app-customization:** the intro list names the branding, the stored-shape list names `theme`, `font` and `favicon`, and a new `## Branding` section covers:
  - the stored members: `theme` in the static `colors` shape with `tint` and `overrides`; `font` as uploads (400 and 700 static faces, or one variable face over 400-700, optional italics) or an `https:` stylesheet, never both; `favicon`, `publisherLogo`, `poster` and `contestantPoster`, each with an optional `pathDark`;
  - the file location `<project id>/project/branding/<file uuid>.<ext>` and the immutable caching; replaced files are not deleted automatically yet;
  - validation on write with `validateStoredCustomization` (run by the dev-seed writer). `bulk_import` and direct writes skip it, and the read side then drops failing members one by one; a dropped theme is logged once and the static theme applies;
  - how the brand reaches the page: the inline `#project-theme` style through `THEME_VARIABLES`, `theme-color` following `header.background`, the favicon links, and logo and posters as `<picture>` so the browser picks the scheme. Safari ignores `media` on favicon links;
  - "Fonts from a stylesheet": a request to a third-party host that sees each visitor's IP address, a GDPR matter. Uploads are the recommended, privacy-preserving default;
  - "Before the project opens": the `get_public_app_settings` subset (theme, font, favicon, publisher logo and name), not the posters;
  - "Hosting checks": the Storage CORS curl check from 219-SPIKE.md with its expected headers, and the Content-Security-Policy note (a hash or nonce for `#project-theme`, the Storage origin for fonts and images, and the stylesheet host for a stylesheet font).
- **Editing it:** writes made by hand are not validated on the way in, so run them through `validateStoredCustomization`; dev-seed templates can declare a `customization`.
- **styling, static-settings:** one paragraph each: a stored theme overrides the build-time palette at run time through the same `deriveTheme`, contrast check and `THEME_VARIABLES`. In static-settings, the `logo` bullet's claim that the logo is "uploaded in the Admin App" now points to App customization, because no such editor exists.
- **publishers' app-settings:** a short branding paragraph that recommends uploaded fonts and points to the developers' section.
- `yarn workspace @openvaa/docs generate:docs` wrote the new `ProjectTheme` page and the changed `AppLogo` page and index. `yarn workspace @openvaa/docs build`: exit 0. `yarn format:check`: green.
- **Todo:** moved to `.planning/todos/done/` with `resolves_phase: 219` and a `## Resolution` section listing plans 219-02 through 219-10 with their commits.

Acceptance greps: the customization page contains `stylesheet`, `third-party`, `get_public_app_settings`, `Access-Control-Allow-Origin` and `Content-Security-Policy`.

## Task 2: Visual check

`yarn build`; `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0` in its own process group; `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/219-10-visual-check` at 301ce8a38, with no `--update-snapshots*`. Result: **exit 0, 8 passed (4 visual), 0 unexpected, 0 flaky, 0 skipped.** The dev server was then stopped through its process group. `git status --short tests/tests/specs/visual` is empty, so no baseline was written. BRAND-07 holds: the default brand looks exactly as it did.

## Task 3: The phase's full run

### First run: red

`tests/e2e-runs/219-full` at 301ce8a38: **wrapper-exit 1. 499 passed, 1 failed, 559 did not run.** No void marker.

- **Failed:** `voter-journey` › full voter journey end-to-end › "answer remaining base questions at polar-MAX…". On the ranking question, `press('Enter')` on the pool button "Rank option B" ranked nothing (`ranked-label` count 0).
- **Root cause, from the trace:**
  1. The settle released as soon as the question heading's text changed.
  2. The test focused the pool button and pressed Enter about 30 ms later.
  3. The screencast still showed the previous question 80 ms after the press. A document View Transition was holding back rendering, and with it animation frames.
  4. The root layout's `afterNavigate` focus reset (`focusNavigationTarget`) does its first lookup in a `requestAnimationFrame`. Once that frame ran, it moved focus to the question heading without checking whether focus had moved since the call. The final frame shows the heading focused.
  5. The Enter therefore reached the heading or lost its target, and nothing was ranked.
- **Classification:** an app defect, not a test defect. A keyboard user who acts during a navigation's transition has focus taken away. The function's own contract ("never takes focus from the user") was honoured only while it waited for a late target, not before its first frame.
- **Fix (1c8f39366):**
  - The element focused at the call is recorded, and the pointer-press listener is installed at the call.
  - Before the first lookup, and on every mutation while the target is pending, a move of focus to another element cancels the reset. A fall back to the body, because the focused element left the page, is not a move.
  - Three unit cases were added, each run red before the code that makes it pass. The first two are committed red in bcab5bf47; the third was run red against the first version of the fix and is committed with it: a focus move before the first frame, a pointer press before the first frame, and the focused element being removed before the first frame (the target is still focused).
  - `focusNavigationTarget.test.ts`: 14/14. Frontend unit tests: 442 files, 12639 passed.

### Second run: green (the phase's evidence)

`flock … tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-full-2 --no-db-reset --no-watch` at **1c8f39366** on a clean tree (`git status --short apps packages tests` empty):

- **wrapper-exit 0, no `VOID-host-suspend.txt`, 1059 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run.** 2026-12-14T21:32:55Z to 22:29:21Z (Playwright 55.8 min). Preflight 1 success, 0 failures. Restore ok.

### Deltas

Against the baseline 219-04-SUMMARY.md records, `tests/e2e-runs/221-full-2` (1041 passed, 138 projects), plus the phase's summed deltas (plans 02-08: 0; plan 09: +18 tests, +3 projects): expected 1059 tests and 141 projects. **Met.**

| Project | 221-full-2 | 219-full-2 | Delta | Plan |
|---------|-----------:|-----------:|------:|------|
| data-setup-perm-branding | 0 | 1 | +1 | 219-09 |
| data-teardown-perm-branding | 0 | 1 | +1 | 219-09 |
| perm-branding | 0 | 14 | +14 | 219-09 |
| perm-closed-project | 22 | 24 | +2 | 219-09 |
| every other project (137) | | | 0 | |

Against the user-named comparison run, `tests/e2e-runs/219-09-perm-closed-project/results.json` (1059 tests, 141 projects): **0 difference in every project's count, no title added, none removed.** Title pins over the phase: none renamed. The only titles added are plan 09's 18, and none was removed.

## Gates (final tree, 1c8f39366)

| Gate | Result |
|------|--------|
| `yarn build` | green |
| `yarn lint:check` | green |
| `yarn format:check` | green |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings |
| `yarn typecheck:tests` | green |
| `yarn test:unit` | 27/27 turbo tasks |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn workspace @openvaa/docs generate:docs` | exit 0, no further change after 114118c41 |
| `yarn workspace @openvaa/docs build` | exit 0 |

## Deviations from Plan

1. **[Rule 1 - Bug] Post-navigation focus reset took focus moved before its first frame.** Found by the first full run (`219-full`). Fixed in `focusNavigationTarget.ts` with red-first unit cases (bcab5bf47, 1c8f39366). The phase's evidence run is `219-full-2`, not `219-full`. The plan's Task 3 verify names `219-full`, which is the red run and stays as recorded evidence. The E2E test itself was neither changed nor rewritten. Its failure is a timing race, which cannot be reproduced red on demand, so the red evidence is the `219-full` failure with its trace.
2. **No Admin App customization editor exists.** The plan describes `validateStoredCustomization` as used by "the dev-seed writer and the Admin App editor". Only the dev-seed writer uses it, and the docs say so. The static-settings `logo` bullet's "uploaded in the Admin App" was corrected to point at App customization.
3. **Baseline naming.** The plan says `221-full` (expected 1041). 219-04-SUMMARY.md records `221-full-2` (1041) as the baseline, and that is the one used. Per the operator's brief, the run is also judged against `219-09-perm-closed-project` (1059).

## Open post-deploy items

- **Hosted Storage CORS for fonts (T-219-A1):** not run. It needs a deployment, and the hosted project is not reachable from this session. After deploying and uploading a branding font, run the curl check now in the developers' customization page (§ Hosting checks). Expect `200`, `access-control-allow-origin: *` (or the requesting origin), `content-type: font/woff2` and `cache-control: max-age=31536000, immutable`. If the header is missing, the fallback face renders instead of the font. No result is recorded here.
- Dark favicon in Safari (A5): Safari ignores `media` on icons, so it shows the light favicon in both schemes. This is accepted per D-05 and documented.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-219-02 (the docs state the third-party request and its GDPR consequence and recommend uploads), T-219-CSP (the docs state the hash or nonce requirement) and T-219-A1 (the docs carry the curl check, which remains an open post-deploy item) are mitigated as planned.

## Self-Check: PASSED

- FOUND: commits 114118c41, 301ce8a38, bcab5bf47, 1c8f39366
- FOUND: `.planning/todos/done/2026-11-28-runtime-theme-colors-and-font.md` (with `resolves_phase: 219` and `## Resolution`); the pending copy is gone
- FOUND: the generated `ProjectTheme` page
- FOUND: `tests/e2e-runs/219-10-visual-check` (exit 0), `tests/e2e-runs/219-full` (wrapper-exit 1, the recorded red run), `tests/e2e-runs/219-full-2` (wrapper-exit 0, 1059 passed, no VOID marker)
