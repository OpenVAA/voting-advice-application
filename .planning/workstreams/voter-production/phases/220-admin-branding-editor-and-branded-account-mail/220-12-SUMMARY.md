---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 12
subsystem: tests (E2E perm chain, dev-seed template and assets)
tags: [branding, mail, account-access, mailpit, e2e, playwright, perm-chain]
status: complete
requires:
  - 220-05 (`mailBranding.ts`: raster light logo by `PUBLIC_ASSETS_URL`, SVG gives the app-name line, button colours; the wrapper's edge env carries `PUBLIC_ASSETS_URL`)
  - 220-11 (`perm-branding-editor` triad, the chain position, the prefix-collision rule)
provides:
  - "`packages/dev-seed/src/assets/branding/logo.png`: a 180x48 transparent rendering of `logo.svg`"
  - "`perm-branding-mail` dev-seed template (prefix `e2e-perm-brand-mail-`), `PERM_BRANDING_MAIL_APP_NAMES`, `PERM_BRANDING_MAIL_CUSTOMIZATION` exported from `@openvaa/dev-seed`"
  - "`perm-branding-mail` triad in `PERM_CHAIN` directly after `perm-branding-editor`"
  - "`BRANDING_MAIL_ADDRESS_PREFIX` (`e2e-branding-mail-`) in `INVITATION_ADDRESS_PREFIXES`"
  - "`tests/tests/specs/perm/perm-branding-mail.spec.ts`: 9 tests, the Mailpit proof of BRAND-06 (SC4)"
affects: [220-13]
tech-stack:
  added: []
  patterns:
    - "A spec whose tests change a shared column re-establishes its own starting state in `beforeAll` (upload the template's asset, write the template's customization), so a worker restarted after a failure, whose old worker's `afterAll` already emptied the column, starts from the same state"
key-files:
  created:
    - packages/dev-seed/src/assets/branding/logo.png
    - packages/dev-seed/src/templates/e2e/perm/perm-branding-mail.ts
    - tests/tests/setup/perm/perm-branding-mail.setup.ts
    - tests/tests/setup/perm/perm-branding-mail.teardown.ts
    - tests/tests/specs/perm/perm-branding-mail.spec.ts
  modified:
    - packages/dev-seed/src/assets/branding/LICENSE.md
    - packages/dev-seed/src/templates/index.ts
    - packages/dev-seed/src/index.ts
    - packages/dev-seed/tests/brandingAssets.test.ts
    - tests/playwright.config.ts
    - tests/README.md
    - tests/tests/utils/invitationConstants.ts
decisions:
  - "220-12: the dataset prefix is `e2e-perm-brand-mail-`, not `e2e-perm-branding-mail-`, for the reason 220-11 recorded: `perm-branding`'s teardown deletes `e2e-perm-branding-%`"
  - "220-12: the spec's `beforeAll` brands the project itself from `PERM_BRANDING_MAIL_CUSTOMIZATION` (removes the branding objects, uploads `logo.png`, validates, writes, reads back), instead of only reading what the setup stored: after a failed test Playwright runs `afterAll` (which restores `{}`) before restarting the worker, so a later test would otherwise start unbranded and the red runs would show cascades instead of each test's own cause"
  - "220-12: red B's unbranded-mail mutation is applied in `mailTemplates.render` for `en` only: the plan's `parseMailBranding` mutation also brands candidate-mail's unbranded sv mail, and candidate-mail is in the chain anchor's closure, so the first red B run failed candidate-mail and skipped the whole perm chain (41 did not run)"
metrics:
  duration: about 2 h 40 min, mostly five wrapper E2E runs (3 red, 2 green; 2 h 15 min)
  completed: 2026-12-15
  tasks: 3 of 3
  files: 12
---

# Phase 220 Plan 12: The branded mail's browser proof Summary

The `perm-branding-mail` triad brands the project with the `perm-branding` theme, a PNG light logo and an app name in en, fi and sv, then reads the `account-access` sign-in and recovery mails in Mailpit in every supported locale: logo `src` is the browser-facing public URL of the stored PNG, `alt` the locale's app name, the link a button in the light primary with `deriveTheme`'s light `primary-content`. It also proves the logo loads as `image/png` from the browser-facing origin, the SVG-only fallback (app name in text, button kept) and the plain html of an unbranded project.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | Raster logo, template, triad and chain entry | bf9eb0efb `[dev-seed]`, c35c632c1 | `logo.png`, `LICENSE.md`, `brandingAssets.test.ts`, `perm-branding-mail.ts`, `templates/index.ts`, `src/index.ts`, setup, teardown, `playwright.config.ts`, `README.md`, `invitationConstants.ts` |
| 2 | The perm-branding-mail spec | 8f396b20a | `perm-branding-mail.spec.ts` |
| 3 | Red-first and green targeted runs | none (run artefacts only) | `tests/e2e-runs/220-12-*` |

`logo.png` was rendered from `logo.svg` with Playwright's Chromium (180x48, `omitBackground`) by a throwaway scratchpad script; `file` reports `PNG image data, 180 x 48, 8-bit/color RGBA`. The asset inventory test now lists it and checks its PNG signature and 48 px height.

## The spec's tests

Titles under "perm-branding-mail: the account mails in the project’s brand":
1. "the sign-in mail is branded in en" / "… fi" / "… sv": `inviteByEmail` for `e2e-perm-brand-mail-cand-1` with a fresh address; the newest mail's html is one `div[lang=<locale>]` whose first `p` holds only an `img` with `src === publicAssetUrl(<stored path>)`, `alt` the locale's app name and `height="48"`; one `td[bgcolor]` equal to the light primary; one `a[href]`, inside that cell, whose `href` is the text part's link and whose `style` holds `background:<primary>` and `color:<primary-content>`; the text part holds no `<`.
2. "the recovery mail is branded in en" / "… fi" / "… sv": a user with a password and a candidate it edits, `requestRecovery` with a witness awaited as `sent`, the same assertions.
3. "the mail’s logo loads from the browser-facing origin": origin equals `browserSupabaseUrl()`'s; `request.get` is 200 with `content-type: image/png`.
4. "an SVG-only logo shows the app name instead": `logo.svg` uploaded, customization written with it as the light logo (validated, read back), English sign-in mail: no `img`, first paragraph is the English app name, the button as in 1; branded customization restored and read back.
5. "an unbranded project’s mail is plain": `{}` written, English sign-in mail: no `img`, no `[bgcolor]`, no `table`, four paragraphs, one `a[href]` alone in the second; branded customization restored.

Restore layers: `beforeAll` removes users/candidates under `e2e-branding-mail-` and rebrands the project; tests 4 and 5 put the brand back; `afterAll` writes `{}`, removes users and candidates and asserts the column is `{}` and nothing is left; the teardown empties the column, removes the branding objects and deletes the prefix; `setupFromTemplate` step 3c empties the column for later datasets. Not serial; no `expect.soft`, no `.catch(`, no colour or URL literal (acceptance greps 0 and 0).

## Chain effect

`data-setup-perm-branding-mail` depends on `perm-branding-editor`; `perm-branding-mail` on its setup; `data-setup-perm-2e-shared` now depends on `perm-branding-mail` (was `perm-branding-editor`). No other entry's config changed; every later chain entry, `PERM_CHAIN_TAIL`'s dependants and `perm-closed-project` start later by the triad's duration, about 4 s in the green whole-closure run (setup 0.3 s, nine tests 3.0 s). `playwright test --list --project perm-branding-mail`: 431 tests in 41 files.

## E2E

All through `tests/scripts/e2e-run.sh --no-db-reset --no-watch` under the lock; none void, every restore `ok`.

| Run | Tree | Result |
|-----|------|--------|
| `220-12-perm-branding-mail-red-a` | 8f396b20a + `parseMailBranding` returns null | exit 1; 424 passed, 7 failed, 0 flaky, 0 did not run |
| `220-12-perm-branding-mail-red-b` | 8f396b20a + `parseMailBranding` returns a black/white button for every input, + test 3 pointed at `http://kong:8000` | exit 1; candidate-mail's account-access test failed (`<table` in its plain sv mail), 389 passed, 41 did not run (the perm chain): not evidence for this spec, see Deviations |
| `220-12-perm-branding-mail-red-b2` | 8f396b20a + `render()` brands every unbranded `en` mail with a black/white button, + the same test 3 mutation | exit 1; 429 passed, 2 failed, 0 did not run |
| `220-12-perm-branding-mail` | 8f396b20a, clean | exit 0; **431/431**, 0 failed/flaky/skipped/did not run |
| `220-12-perm-closed-project` (whole closure) | 8f396b20a, clean | exit 0; **1085/1085**, 147 projects, 0 failed/flaky/skipped/did not run, 3524 s |

Red A failures: the six branded tests on `toHaveLength(1)` of the header image (received 0); the SVG test on the first paragraph (`"Open this link to sign in:"` instead of `"E2E Brand Mail"`). Tests 3 and 5 passed. Red B2 failures: test 3 on the origin (`http://kong:8000` vs `http://127.0.0.1:54321`), test 5 on `[bgcolor]` length (received 1). Every other test passed. Every new test was thus red for its own cause. Mutations were restored with `git checkout -- apps/supabase tests/tests/specs/perm/perm-branding-mail.spec.ts`; `git status --short apps packages tests` is empty.

**Deltas against `tests/e2e-runs/219-full-2` (1059 tests, 141 projects):** +26 tests, +6 projects (1085, 147), nothing else: plan 11's `data-setup-perm-branding-editor` +1, `data-teardown-perm-branding-editor` +1, `perm-branding-editor` +13 (titles as recorded in 220-11-SUMMARY), and this plan's:
- `data-setup-perm-branding-mail` +1: "import perm-branding-mail dataset"
- `data-teardown-perm-branding-mail` +1: "delete perm-branding-mail dataset and its branding"
- `perm-branding-mail` +9: the nine titles above.

**Against `tests/e2e-runs/220-11-perm-closed-project` (1074, 144):** +11 tests, +3 projects (the three above); every other project's count and title set unchanged (title pins: none changed).

## Gates

All exit 0 on 8f396b20a: `yarn build`; `yarn lint:check`; `yarn format:check`; frontend `check` (4119 files, 0 errors, 0 warnings); `yarn typecheck:tests`; `yarn test:unit` (27/27 tasks; dev-seed 1342 tests; frontend 13172 passed, 33 skipped); `yarn assert:comment-hygiene`; `yarn assert:e2e-coverage-tags` (1085 tests, 6 of 6 tags). Plan greps: `grep -A2 "name: 'perm-branding-editor'" tests/playwright.config.ts | grep -c perm-branding-mail` = 1; `data-setup-perm-branding-mail` twice in the README.

## Deviations from Plan

**1. [Rule 1 - Bug] Prefix collision avoided**
- The planned `e2e-perm-branding-mail-` begins with `perm-branding`'s teardown prefix `e2e-perm-branding-`; used `e2e-perm-brand-mail-` (as 220-11 did). Commit bf9eb0efb.

**2. [Rule 1 - Bug] `beforeAll` brands the project itself**
- With only "read the stored customization", a failed test's `afterAll` (run before the worker restarts) writes `{}`, and the next worker's `beforeAll` would find no logo, failing every later test for that cause. `beforeAll` now removes the branding objects, uploads the template's `logo.png` and writes `PERM_BRANDING_MAIL_CUSTOMIZATION` with that path (validated, read back with `toEqual`). The template's customization is exported for that. Commit 8f396b20a.

**3. [Additions] Address prefix and asset test**
- `BRANDING_MAIL_ADDRESS_PREFIX` joins `INVITATION_ADDRESS_PREFIXES` (its unit test checks that no prefix begins another); `brandingAssets.test.ts` lists `logo.png` (its inventory test would otherwise fail).

**4. [Red-run method] Red B mutation moved**
- The plan's red B (`parseMailBranding` always returns a button) also brands candidate-mail's unbranded sv recovery mail; candidate-mail is in the chain anchor's closure, so run `-red-b` failed there and 41 perm tests did not run. `-red-b2` applies the mutation in `mailTemplates.render` to unbranded `en` mails only (candidate-mail reads sv and fi), which reaches test 5 by the same cause (an unbranded mail rendered with a button). `-red-b` also showed candidate-mail's own plain-html guard catching the mutation.

## Known Stubs

None.

## Threat Flags

None. T-220-09 mitigated by test 3 (red in B2); T-220-05 by the attribute-level assertions; T-220-12 by the chain position, the distinct prefix, the restore layers and step 3c; T-220-S1 stays accepted.

## Self-Check: PASSED

- Created files present: `logo.png`, the template, setup, teardown and spec.
- Commits bf9eb0efb, c35c632c1, 8f396b20a are on `feat/voter-production-readiness`.
- `220-12-perm-branding-mail/wrapper-exit` and `220-12-perm-closed-project/wrapper-exit` are 0 with no `VOID-host-suspend.txt`; the three red runs' `wrapper-exit` is 1; `git status --short apps packages tests` is empty.
