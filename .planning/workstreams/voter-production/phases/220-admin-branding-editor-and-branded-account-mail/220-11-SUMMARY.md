---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 11
subsystem: tests (E2E perm chain, dev-seed template, test admin client)
tags: [branding, admin, e2e, playwright, a11y, axe, rls, storage, perm-chain]
status: complete
requires:
  - 220-08 (route `AdminAppBranding`, the five actions, `requireBrandingEditor` 401/403 `{ type: 'forbidden' }`)
  - 220-09 (`adminApp.branding` catalogue, `ColourForm`, `ContrastCheck`)
  - 220-10 (`FontForm`, `ImageSlot`, the page, its test ids)
  - 219-09 (`perm-branding` triad, `tests/tests/utils/branding.ts`, `setupFromTemplate` step 3c)
provides:
  - "`perm-branding-editor` dev-seed template (no customization, header on base-200, prefix `e2e-perm-brand-editor-`)"
  - "`perm-branding-editor` triad in `PERM_CHAIN` directly after `perm-branding`"
  - "`SupabaseAdminClient.forceRegisterProjectEditor(email, password)` (project `editor` grant typed by `ADMIN_GRANTS`)"
  - "`testIds.admin.branding` and `BRANDING_EDITOR_ADDRESS_PREFIX` (`e2e-branding-editor-`, in `INVITATION_ADDRESS_PREFIXES`)"
  - "`tests/tests/specs/perm/perm-branding-editor.spec.ts`: 13 tests, the browser proof of BRAND-05"
affects: [220-12, 220-13]
tech-stack:
  added: []
  patterns:
    - "A save is awaited by polling the stored customization until it differs from the value read before the press, then the status line's notice, so an earlier save's notice is never taken for this one's"
    - "The next load of an app is a fresh browser context (`browser.newContext({ baseURL, colorScheme })`), one per scheme"
    - "A third-party stylesheet is answered by `context.route` in every context that loads it, the admin's included"
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-branding-editor.ts
    - tests/tests/setup/perm/perm-branding-editor.setup.ts
    - tests/tests/setup/perm/perm-branding-editor.teardown.ts
    - tests/tests/specs/perm/perm-branding-editor.spec.ts
  modified:
    - packages/dev-seed/src/templates/index.ts
    - tests/tests/utils/supabaseAdminClient.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/utils/invitationConstants.ts
    - tests/playwright.config.ts
    - tests/README.md
decisions:
  - "220-11: the editor dataset's external-id prefix is `e2e-perm-brand-editor-`, not `e2e-perm-branding-editor-`: the `perm-branding` teardown deletes `e2e-perm-branding-%`, and Playwright runs a chain entry's teardown only after every transitive dependent, so both teardowns become runnable together at the end of a targeted run and would delete one dataset's rows concurrently"
  - "220-11: test 6 proves D-06 as implemented in 220-06: an SVG with an external reference is refused and stores nothing, and an SVG with a script and an `onload` handler is stored with both stripped (the stored object is read back); the plan's 'a script SVG is refused' contradicts the sanitiser's strip-then-decide design"
  - "220-11: the candidate's direct writes (test 9) go through `restAs` (REST, the candidate's access token) and a Storage upload by `fetch` with that token, because the dev-seed census `serviceRoleClientCallSites.test.ts` forbids any supabase-js client construction under `tests/`"
  - "220-11: test 12's red mutation removes the font family field's label instead of the first light colour field's: the colour fields are located by their labels in tests 1, 2, 7 and 11, so a missing colour label would also fail them for a cause outside their behaviour"
  - "220-11: red A also skips the early 409 check in `brandingActions.readForSave`: with only the writer's write disabled, the early version check still answers 409 and test 11 passes"
metrics:
  duration: about 3 h 30 min, mostly five wrapper E2E runs (3 red, 2 green; 2 h 30 min)
  completed: 2026-12-15
  tasks: 3 of 3
  files: 10
---

# Phase 220 Plan 11: The branding editor's browser proof Summary

`perm-branding-editor` is a new perm-chain dataset directly after `perm-branding`. Its spec drives `/admin/branding` as a project admin and a project editor, checks the voter and Contestant apps on their next load in fresh browser contexts, proves the refusals for a candidate and a user with no project grant through the editor action and through the REST and Storage APIs, and scans the editor with axe in light and dark. Every one of its 13 tests was shown red by a mutation of the behaviour it pins and is green in a targeted run and in the whole-suite closure of `perm-closed-project`.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | Template, triad, chain entry, README and the project-editor helper | b07e62367 `[dev-seed]`, 74634664e | `perm-branding-editor.ts`, `templates/index.ts`, `perm-branding-editor.{setup,teardown}.ts`, `supabaseAdminClient.ts`, `playwright.config.ts`, `README.md` |
| 2 | The perm-branding-editor spec | ff8d32fc8, 26145e4ed | `perm-branding-editor.spec.ts`, `testIds.ts`, `invitationConstants.ts` |
| 3 | Red-first and green targeted runs | none (run artefacts only) | `tests/e2e-runs/220-11-*` |

## The spec's tests

1. A palette whose light primary equals its background: Save colours is `aria-disabled="true"`, its accessible description names `primary on base-100`, pressing it moves focus away, announces nothing and stores nothing.
2. The brand's light inputs are saved (`{ theme: { light } }` stored exactly); fresh light and dark voter contexts paint `deriveTheme({ light })` of their scheme.
3. Regular and Bold woff2 uploads store two face paths; a fresh voter page uses the family from storage, has loaded a face and requests no host but the app and Supabase. Swapped files store two new paths and the old two are gone from `public-assets`. The stylesheet source stores `{ source: 'stylesheet', family, style: 'sans', stylesheetUrl }`, leaves no `.woff2` object, and a fresh voter page links it once and requests it once (answered by `context.route` in the voter's and the admin's contexts).
4. Light and dark logo and favicon, the voter poster with `PERM_BRANDING_POSTER_ALT` and the Contestant App poster with its own en/fi/sv alt: fresh voter pages show the logo per scheme, the favicon links and the poster with its English alt; the contestant login under `/`, `/fi` and `/sv` shows the stored contestant poster with that locale's alt. A new light logo replaces the stored one and the replaced object is deleted.
5. All three groups arranged by the service role (validated with `validateStoredCustomization`, font metrics from `readWoff2Metrics`); each Reset, confirmed in its dialog, removes its members and its objects; the voter page then paints `deriveTheme(staticSettings.colors)`.
6. An SVG with an external `<use href>` is refused with the `svgUnsafe` notice naming the file, storing nothing; an SVG with `<script>` and `onload` is saved and the stored object holds neither (D-06 as implemented).
7. A project editor saves the colours (D-10).
8. A candidate and a user with no project grant, each in a context holding their own session cookie, POST `?/saveColours` with a passing palette on the current version: `{ httpStatus: 403, type: 'failure', status: 403 }` and the column is still `{}`.
9. The candidate's own session: a REST `PATCH` of `app_settings.customization` answers 200 with `[]` and changes nothing; a Storage upload to `<project>/project/branding/<uuid>.png` answers a 4xx and stores nothing.
10. A stored `{ contestantAppFAQ: 'invalid' }`: the alert names it, Save colours is `aria-disabled` and described by it, a crafted save on the current version answers 400 and the stored value is unchanged (D-11).
11. The service role changes the row after the page loaded: the save is refused, the changed alert shows and takes focus, and the service role's value stays.
12. axe on the loaded editor with both contrast tables expanded, then in a born-dark context after `assertDarkThemeApplied` (labels `branding-editor`, `branding-editor-dark`).
13. At 320x640 the document's `scrollWidth` is at most 320.

Restore layers: `beforeEach` empties the column and removes the branding objects; `afterAll` does it again, removes the users and the candidate and asserts that none is left, the column is `{}` and no branding object exists; the teardown empties and removes once more; `setupFromTemplate` step 3c empties the column for every later dataset without a customization. The tests are not serial: each signs in and starts from the empty customization.

## Chain effect

`PERM_CHAIN_PROJECTS` builds each entry's setup with `after: PERM_CHAIN[i - 1].name`. Read back from the loaded config:

- `data-setup-perm-branding-editor` depends on `perm-branding` (teardown `data-teardown-perm-branding-editor`), and `perm-branding-editor` on `data-setup-perm-branding-editor`.
- `data-setup-perm-2e-shared` now depends on `perm-branding-editor` (was `perm-branding`). No other entry's own config changed; every later entry, `PERM_CHAIN_TAIL`'s dependants and `perm-closed-project` start later by this triad's duration.
- `playwright test --list --project perm-2e-shared` resolves (411 tests in 40 files, the new setup and teardown among them). `assert:e2e-coverage-tags` lists 1074 tests in the default run.

## E2E

All runs through `tests/scripts/e2e-run.sh --no-db-reset --no-watch`, under the lock; none void, every restore `ok`.

| Run | Tree | Result |
|-----|------|--------|
| `220-11-perm-branding-editor-red-a` (`--project perm-branding-editor --grep perm-branding-editor`; the grep narrowed nothing, dependency projects run whole) | ff8d32fc8 + source mutations A | exit 1; 409 passed, 11 failed, 0 flaky, 0 did not run, 37 projects |
| `220-11-perm-branding-editor-red-b` | ff8d32fc8 + test mutation B | exit 1; 418 passed, 2 failed |
| `220-11-perm-branding-editor-red-b2` | 26145e4ed + test mutation B on the rewritten test 9 | exit 1; 419 passed, 1 failed |
| `220-11-perm-branding-editor` | 26145e4ed, clean | exit 0; **420/420**, 37 projects, 0 failed/flaky/skipped/did not run |
| `220-11-perm-closed-project` (whole suite) | 26145e4ed, clean | exit 0; **1074/1074**, 144 projects, 0 failed/flaky/skipped/did not run, 3618 s |

**Red A** (all at once, uncommitted, restored with `git checkout -- apps/frontend/src`): the writer's `saveBranding` answers `saved` with the posted version and writes nothing; `readForSave` skips its 409; `ColourForm`'s Save is never disabled and has no reason id; `sanitizeSvg` returns its input as `ok`; the page never shows the invalid-member alert and blocks no Save; the font family's label points at no input; the page column gets `min-w-[480px]`. Failing tests and their failing assertion:
- 1: `toHaveAttribute('aria-disabled', 'true')` received `""`.
- 2, 3, 4, 7: the stored customization never changed from `{}` within the save poll.
- 5: the stored customization never changed from the arranged value within the save poll.
- 6: the status line said "The Logo was saved." instead of the `svgUnsafe` refusal for `external-logo.svg`.
- 10: `branding-invalid-stored` not found.
- 11: `branding-changed` not shown.
- 12: one axe violation, `label` ("Ensure every form element has a label").
- 13: `scrollWidth` 400, expected at most 320.
- Tests 8 and 9 and every other project in the closure passed.

**Red B** (tests 8 and 9 act as the project editor; restored with `git checkout` of the spec): 8 failed on the stored customization (`{}` expected, the editor's theme received) and 9 failed on its `update.data` (`[]` expected, the editor's row received). Test 9 was then rewritten (see Deviations), and **red B2** re-ran its mutation: only test 9 failed, on `update.body` (`[]` expected, the row received).

**Deltas against `tests/e2e-runs/219-full-2` (1059 tests, 141 projects):** +15 tests, +3 projects, nothing else.
- `data-setup-perm-branding-editor` +1: "import perm-branding-editor dataset"
- `data-teardown-perm-branding-editor` +1: "delete perm-branding-editor dataset and its branding"
- `perm-branding-editor` +13, under "perm-branding-editor: the branding editor and the apps on their next load":
  - "a palette that fails contrast cannot be saved, and the failing pair is named"
  - "a passing palette is saved, and a fresh voter page paints its derived theme in light and dark"
  - "uploaded faces are the voter app font, replaced faces are deleted, and a stylesheet font is linked"
  - "uploaded logos, favicons and posters are shown on the next load, and a replaced logo is deleted"
  - "each Reset removes its group and its files, and the voter page then paints the default theme"
  - "an SVG with an external reference is refused and stores nothing, and a script is stripped from a stored SVG"
  - "a project editor saves the colours"
  - "a candidate and a user with no project grant are refused by the editor action"
  - "a candidate’s own session changes neither the customization nor the branding storage"
  - "an invalid stored member outside the group is named and blocks the colours, and a crafted save is refused"
  - "a save over a row changed since the page loaded is refused with the changed notice"
  - "axe accessibility scan — branding-editor, in light and in dark"
  - "the editor does not overflow a 320 px wide viewport"
- Every other project's count is unchanged; no title was removed or renamed (title pins: none changed).
- Against `tests/e2e-runs/220-10-perm-closed-project` (1059, 141): the same +15 and +3, nothing else.
- The targeted green run's 34 pre-existing projects carry the same 405 tests as in 219-full-2.

No new browser storage key: `privacyAllowlists.ts` unchanged, so `voter-prefs-tracking` needed no run of its own (it ran green in the whole-suite closure).

## Gates

All exit 0 on the final tree (26145e4ed):
- `yarn build`; `yarn lint:check` (with every assert in its chain: `assert:a11y-scan-wiring` 0, `assert:comment-hygiene` 0, `assert:grant-permission-enum` 0 findings, `assert:declared-imports` 0); `yarn format:check`; `yarn typecheck:tests`.
- Frontend `check`: 0 errors, 0 warnings over 4119 files (no frontend change in this plan).
- `yarn test:unit`: 27/27 tasks; dev-seed 81 files / 1337 tests; frontend 13172 passed, 33 skipped.
- `yarn assert:e2e-coverage-tags`: 1074 tests, 6 of 6 tags.
- Plan acceptance greps: the chain entry follows `perm-branding` and precedes `perm-2e-shared`; `data-setup-perm-branding-editor` twice in the README; `'perm-branding-editor'` once in `templates/index.ts`; `deriveTheme(` 2 and no `'#rrggbb'` literal in the spec; no `expect.soft`, `.catch(` or serial mode; no `AxeBuilder`; 13 `test(` calls.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Overlapping teardown prefixes**
- **Found during:** Task 1
- **Issue:** The planned prefix `e2e-perm-branding-editor-` begins with `perm-branding`'s `e2e-perm-branding-`. Playwright runs a setup's teardown only after all its transitive dependents, so in a `--project perm-branding-editor` run both teardowns start together and would delete and count the editor's rows concurrently.
- **Fix:** Prefix `e2e-perm-brand-editor-`, which no other dataset's prefix begins with; the template's docblock says why.
- **Commit:** b07e62367

**2. [Rule 1 - Bug in the plan's expectation] An SVG with a script is stripped, not refused**
- **Found during:** Task 2 (first local run)
- **Issue:** The sanitiser of 220-06 (D-06: "stripped (or rejected)") removes scripts and event handlers and stores the cleaned file; it refuses only what remains unsafe after cleaning, such as an external reference. The planned test 6 expected a refusal and failed against correct behaviour.
- **Fix:** Test 6 uploads an SVG with an external `<use href>` (refused, nothing stored) and then an SVG with `<script>` and `onload` (stored, and the stored object read back holds neither). Red A's `sanitizeSvg` mutation fails it.
- **Commit:** ff8d32fc8

**3. [Rule 2 - Missing critical] The admin's own page requested the third-party stylesheet**
- **Found during:** Task 2 (first local run; the agent proxy refused a request to `fonts.example.org`)
- **Issue:** After the stylesheet save the Admin App itself renders in the project font, so the admin's page requested the URL from the network.
- **Fix:** `fulfilStylesheet` answers the URL in the admin's context before the save as well as in the voter's.
- **Commit:** ff8d32fc8

**4. [Rule 3 - Blocking] No supabase-js client under `tests/`**
- **Found during:** gates after red B (`yarn test:unit`)
- **Issue:** dev-seed's `serviceRoleClientCallSites.test.ts` allows no `createClient(` under `tests/`; test 9 built the candidate's own supabase-js client.
- **Fix:** Test 9 uses `restAs` (REST with the candidate's access token, `Prefer: return=representation`) and a Storage upload by `fetch` with that token. Re-shown red in `220-11-perm-branding-editor-red-b2`.
- **Commit:** 26145e4ed

**5. [Red-run method] Mutations adjusted**
- Red A also disables the early 409 in `brandingActions.readForSave`; with only the writer's write disabled, test 11 would still pass on the early check.
- Test 12's mutation removes the font family's label instead of the first light colour's: tests 1, 2, 7 and 11 find the colour fields by their labels, so that mutation would fail them for a cause outside their behaviour.

**6. [Additions] Test ids and the address prefix**
- `testIds.admin.branding` registers the page's test ids the spec uses (the registry's rule), and `BRANDING_EDITOR_ADDRESS_PREFIX` joins `INVITATION_ADDRESS_PREFIXES`, whose unit test checks that no prefix begins another.

## Known Stubs

None.

## Threat Flags

None. The plan's register:
- T-220-04 is mitigated: tests 8 and 9, shown red with the project editor swapped in.
- T-220-01 is mitigated: test 6, shown red with the sanitiser disabled.
- T-220-12 is mitigated: chain entry after `perm-branding`, `beforeEach`/`afterAll` resets, the teardown and step 3c; the prefix no longer overlaps `perm-branding`'s.
- T-220-S1 stays accepted.

## Self-Check: PASSED

- Created files present: the template, the setup, the teardown and the spec.
- Commits b07e62367, 74634664e, ff8d32fc8 and 26145e4ed are on `feat/voter-production-readiness`.
- `220-11-perm-branding-editor/wrapper-exit` is 0 with no `VOID-host-suspend.txt`; the three red runs' `wrapper-exit` is 1; `git status --short apps packages tests` is empty.
