---
phase: 219-runtime-per-project-branding
plan: 04
subsystem: frontend / supabase data provider
tags: [branding, theme, fonts, favicon, provider, anon, closed-project, tdd]
status: blocked (code committed and unit-green; the targeted E2E run is blocked by the host)
requires:
  - 219-02 (StoredFont, StoredCustomization theme/font/favicon, fontFallbackFace, ThemeContrastError)
  - 219-03 (get_public_app_settings answers the customization branding subset)
provides:
  - AppCustomization members theme (ResolvedTheme), font (ResolvedFont), favicon (Image); types ResolvedFont, ResolvedFontFace
  - storageUrl.toPublicAssetUrl, storageUrl.parseStoredFont
  - SupabaseDataProvider.resolveCustomization (protected); the closed-project branding ladder in _getAppCustomization
  - THEME_CONTRAST_FAILURE_MESSAGE, THEME_DERIVATION_FAILURE_MESSAGE
affects: [219-05, 219-06, 219-07, 219-09, 219-10]
tech-stack:
  added: []
  patterns:
    - "A stored theme is derived on read in a never-throwing helper: a contrast failure logs pair names (`light:secondary/base-200`), any other error logs its name only, and the theme alone is dropped"
    - "The closed-project ladder of _getAppSettings repeated in _getAppCustomization, feeding a five-key picker into the same resolve path as a readable row"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/app/appCustomization.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parseFailureMessages.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parseStoredCustomization.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
decisions:
  - "219-04: the preload URL is the normal-style static 400 face, else the normal-style variable face covering 400, else the first face"
  - "219-04: the second project_open_for_voters call per anon request on a closed project is accepted, not memoised (that path serves only a closed project's entry screens)"
  - "219-04: parseStoredCustomization takes `unknown` (as parseWithPartialPreserve does), so the RPC picker's output needs no cast"
metrics:
  duration: ~25 min of code and checks; the E2E attempt ran 35 min before a container restart killed it
  completed: not yet (E2E blocked)
  tasks: 2 of 3 (Task 3's run is blocked)
  files: 7
---

# Phase 219 Plan 04: Provider Derives the Theme, Resolves Font and Favicon, Reads a Closed Project's Branding Summary

`getAppCustomization()` now returns `theme` (from `deriveTheme`), `font` (a `ResolvedFont`: storage URLs, the preload URL and the computed fallback face, or the stylesheet URL) and `favicon`. A theme that fails contrast, or that `deriveTheme` cannot derive for any other reason, is dropped alone with one ERROR record that carries pair names or the error name and never a colour. A font or favicon that fails the schema is dropped alone by the partial preserve. If a caller can read no settings row and the project is closed for voters, the provider asks `project_open_for_voters` and then `get_public_app_settings`, copies only the five branding members and resolves them the same way as a readable row. An open project with no readable row still answers `{}`.

**Status: blocked on the host, not the tree.** Tasks 1 and 2 are committed and every unit, lint, format, check and hygiene gate is green. The targeted `perm-closed-project` run was killed by a container restart at 644/1041 with no failures up to that point. After the restart, local Supabase cannot start because the raw table holds stale iptables rules from a Docker bridge that no longer exists. See § E2E.

## Baseline

Precondition check: `221-15-SUMMARY.md` exists and records a green, non-void full run. Its Tasks 4 and 5 (the CI webkit-video push and result) are still pending the user, and the operator brief says that does not block this plan.

- **Run dir:** `tests/e2e-runs/221-full-2`, `wrapper-exit` 0, no `VOID-host-suspend.txt`
- **Head:** `358deb2da` (`358deb2da50c8469726bd0e69a9e1b7487fccfd8`)
- **Window:** 2026-12-14T02:47:27Z to 03:40:31Z
- **Result:** 1041 passed, 0 failed, 0 flaky, 0 skipped, across 138 projects
- **Confirmation after 219-01..03:** `tests/e2e-runs/219-03-perm-closed-project-4` (d1f704928) has 1041/1041 and the same per-project counts. The tally of both `results.json` files shows no project delta, no title gone and no title new.

Per-project counts (expected tests, from `221-full-2/results.json`):

a11y-smoke 24; admin-access 17; admin-account-flows 25; admin-contestants 46; admin-nomination-review 47; auth-service-contract 2; auth-setup 2; bank-auth 14; candidate-mail 3; client-error-reporting 5; cold-entry-dataroot 3; cold-entry-dataroot-contestant 1; contestant-a11y-scan 45; contestant-code-registration 6; contestant-email-registration 17; contestant-entity-selection 48; contestant-entry-phone 67; contestant-entry-scan 45; contestant-identity-provider 48; contestant-journey 3; contestant-password-recovery 6; contestant-terms-gate-phone 2; eperm07-term-trigger 1; invitation-contract 16; invitation-landing 8; performance 1; perm-1e1cg1co 1; perm-2e-asymmetric 1; perm-2e-shared 2; perm-access-disable 3; perm-answers-locked 6; perm-candidate-editing 37; perm-closed-project 22; perm-contestant-nominations 164; perm-disable-allow-open 3; perm-disable-election-1co 1; perm-disable-election-2co 1; perm-disjoint-1co 2; perm-header-show-help 1; perm-hide-all-nominations 1; perm-hide-category-tags 1; perm-hide-election-tags 1; perm-hide-hero 1; perm-hide-if-missing-answers 1; perm-interactive-info 4; perm-localisation-positive 2; perm-missing-nominations 1; perm-not-located-2e2cg 5; perm-org-matching 3; perm-organization-editing 47; perm-per-app-notifications 2; perm-question-video 18; perm-show-feedback-survey 6; perm-startfromcg 6; perm-unnominated-entities 76; storage-cleanup 3; voter-alliance 1; voter-dark-mode 1; voter-journey 3; voter-journey-mobile 1; voter-locale-prefix 3; voter-nominations 1; voter-pageview-only 1; voter-portrait-cache 1; voter-prefs-tracking 26; voter-results-redraw 5. The 72 `data-setup-*` and `data-teardown-*` projects count 1 each, except `data-setup-entity-selection`, which counts 3.

Plans 06-10 compare against this baseline plus 219's summed deltas. Through 219-04 the deltas sum to 0: no plan so far adds, renames or removes an E2E test.

## Tasks

| Task | Name | Commits (RED, GREEN) | Files |
|------|------|----------------------|-------|
| 1 | AppCustomization members and the font and favicon resolvers | df2e2c081, 5f3301ef6 | appCustomization.type.ts, storageUrl(.test).ts |
| 2 | Provider derive, drop-and-log, and the closed-project branding ladder | da19607a3, c523f05ef | supabaseDataProvider(.test).ts, parseFailureMessages.ts, parseStoredCustomization.ts, appCustomization.type.ts (TSDoc wording) |
| 3 | Baseline and targeted E2E | none (run artefacts only) | `## Baseline` above; the run is **blocked** |

### RED runs

- **Task 1 (df2e2c081):** 6 failed and the 8 existing `parseStoredImage` cases passed. The failures were `toPublicAssetUrl` and `parseStoredFont` is not a function, for each of the five font cases.
- **Task 2 (da19607a3):** 12 failed and 130 passed. The failures:
  - Open project, no row: `expected [] to deeply equal ['project_open_for_voters']`.
  - Readable row: the theme was `undefined`.
  - Contrast drop: `expected [] to have a length of 1`.
  - Other derive error: the font family was `undefined`.
  - Font drop: the theme was `undefined`.
  - Closed subset: `expected [] to deeply equal ['project_open_for_voters', …]`.
  - Closed "invalid" theme: the favicon was `undefined`.
  - Five-key picker: the publisher name was `undefined`.
  - The four throw cases: the promise resolved `{}` instead of rejecting.

### GREEN

- `storageUrl` has 14 tests. `supabaseDataProvider` has 142 tests: the 131 from before, plus 11 new and 1 rewritten.
- The full frontend unit suite has 440 files: 12612 passed and 33 skipped.

## Deviations from Plan

1. **[Rule 1 - Bug] TSDoc text tripped the font-class guard.** The `ResolvedFontFace` TSDoc first read "One `@font-face` of …". `apps/frontend/fontUtilities.test.ts` treats `font-face` as a font utility class the theme does not declare, so that test was red from 5f3301ef6 until the next commit. The TSDoc was reworded in c523f05ef, and the full suite is green.
2. **[Rule 3 - Blocking, minimal] `parseStoredCustomization` takes `unknown`.** Before, it took `Json | undefined`. The RPC picker returns `Record<string, unknown>`, and the helper's own parser, `parseWithPartialPreserve`, already takes `unknown`, so widening the parameter avoids a cast. The file is not in the plan's `files_modified`.
3. **Shape of the theme catch.** The try/catch is in a module function, `deriveStoredTheme`, which `resolveCustomization` calls. It is not inline. The behaviour is what the plan describes. The catch block handles every error, contains no `throw` and leaves the theme unset.
4. **A rewritten existing test.** "returns an empty customization without asking the openness RPC when zero rows come back" pinned the old behaviour (`rpc` not called). It became "returns an empty customization for an open project with no readable row, asking no second RPC", which is the plan's bullet. It was red in the Task 2 RED run.
5. **Test helpers hoisted.** `mockClosedProject` and `rpcNamesCalled` moved from `describe('getAppSettings')` up to the outer `describe`, so both blocks use them. Their text is unchanged.
6. **A pass-through module mock.** `vi.mock('@openvaa/app-shared')` wraps `deriveTheme` in `vi.fn(actual.deriveTheme)`, and the branding block resets it in `beforeEach`. One case swaps in a `RangeError` through `mockImplementationOnce`. Every other case runs the real `deriveTheme`, and `ThemeContrastError` stays the real class.
7. **Extra cases:** a `project_open_for_voters` RPC error, a non-boolean openness, and an italic 400 not being chosen as the preload.

## Checks

- `yarn workspace @openvaa/frontend check`: 2744 files, 0 errors, 0 warnings.
- `yarn workspace @openvaa/frontend test:unit`: 440 files passed (1 skipped), 12612 tests passed.
- `yarn lint:check`: exit 0. `yarn format:check`: exit 0. `yarn assert:comment-hygiene`: 2943 files, 0 violations.
- `yarn build`: 14 of 14 tasks successful.
- No package changed, so `yarn test:unit` across all workspaces was not rerun (frontend only).
- Acceptance greps: `toPublicAssetUrl` and `parseStoredFont` are both exported. The three members are in `appCustomization.type.ts`. `deriveTheme(`, both message constants, `get_public_app_settings` and `storedPublicCustomization` are all in the provider.
- No new device storage key, so `privacyAllowlists.ts` is untouched.

## E2E

**Blocked by the host.** The plan's one targeted run is `--project perm-closed-project`, whose closure is every project.

| Run dir | Head | Result | Cause |
|---------|------|--------|-------|
| `tests/e2e-runs/219-04-perm-closed-project` | c523f05ef | killed at 644/1041, exit 143, no wrapper-exit, no VOID marker | A container restart at about 08:00Z. stdout.log prints no failure before the kill: no `✘` and no numbered failure block, and the only lines matching `failed` are test titles. Not evidence. |

After the restart, `openvaa-stack-up` exits 1. `/tmp/openvaa-db-start.log` shows storage timing out connecting to Postgres (`pg ... timeout expired`), then `HealthCheckTimeoutError` for auth and storage, on both of the script's attempts and on a second invocation. `iptables -t raw -S` shows two stale rules:

```
-A PREROUTING -d 172.18.0.10/32 ! -i br-d864f6bc82e2 -j DROP
-A PREROUTING -d 172.18.0.6/32 ! -i br-d864f6bc82e2 -j DROP
```

No Docker network with that bridge exists (`docker network ls` shows only bridge, host and none). Each `db:start` creates the Supabase network under a new bridge id, so these rules drop traffic to the containers at .10 and .6. This is the fault 219-03 met, where it hit imgproxy. Under the operator rules no firewall rule was edited. To unblock, either remove the two rules or restart the container, then rerun `openvaa-stack-up`, `yarn build` and `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/219-04-perm-closed-project-2 --no-db-reset --no-watch --project perm-closed-project'`. The expected deltas against 221-full-2 are 0 for every project.

The plan adds no E2E test, so no red-first run applies. There are no title pins.

## Known Stubs

None. The new members are read by no component yet; plan 06 consumes them (ProjectTheme, the font head, the favicon).

## Threat Flags

None beyond the register:

- **T-219-05:** strict parse with partial preserve, then the contrast check. A failing theme is dropped and logged.
- **T-219-01:** only schema-accepted `BRANDING_ASSET_PATH` paths become font URLs.
- **T-219-06:** the picker copies exactly five keys, and a unit test proves that posters, overrides and the FAQ are not copied.
- **T-219-L:** constant messages and pair or error names only. Both drop tests assert that there is no `#rrggbb` anywhere in the records.

## Requirements

None ticked. BRAND-01..03 close when serving lands (plan 06 onward). BRAND-04's read side is done here, but its write paths beyond app-shared (the dev-seed writer, plan 08) are still open.

## Self-Check: PASSED (code); E2E pending

- FOUND: commits df2e2c081, 5f3301ef6, da19607a3, c523f05ef
- FOUND: the modified files listed above
- PENDING: a green `219-04-perm-closed-project-*` run
