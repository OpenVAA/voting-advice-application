---
phase: 208-admin-candidate-management
plan: 02
subsystem: e2e
tags: [playwright, dev-seed, e2e, admin, fixtures]
requires: []
provides:
  - "e2e/base reserved rows: test-e2e-base-ca-admin-contestants-{a,b,c,fix,idp}, test-e2e-base-or-admin-contestants and six unconfirmed nominations (symbols 801-806)"
  - "Playwright project admin-contestants (leaf on data-setup-base, empty session, serial, in PERM_CHAIN_ANCHOR)"
  - "tests/tests/fixtures/admin/adminContestants.fixture.ts: createPersonas, removeEverythingUnderPrefix, restoreReservedRows, leftoversUnderPrefix, readEntity, readNominations, identityAccount, personaExists"
  - "tests/tests/utils/adminContestantsData.ts: reserved ids, names, symbols, IDENTITY_MATCH_VALUE / _MASKED, OTHER_PROJECT_ID"
  - "ADMIN_CONTESTANTS_ADDRESS_PREFIX = 'e2e-admin-contestants-' in INVITATION_ADDRESS_PREFIXES"
affects: [208-06, 208-09, 208-10, 208-11]
tech-stack:
  added: []
  patterns:
    - "Worker-scoped service-role steps fixture with a private SupabaseAdminClient subclass for the one auth write the shared client lacks (an identity-provider account with app_metadata and no password)"
key-files:
  created:
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - tests/tests/fixtures/admin/adminContestants.fixture.ts
    - tests/tests/utils/adminContestantsData.ts
  modified:
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/tests/templates/base.test.ts
    - tests/playwright.config.ts
    - tests/tests/utils/invitationConstants.ts
decisions:
  - "admin-contestants is a LEAF on data-setup-base with an empty stored session, fullyParallel false, testMatch /admin-contestants\\.spec\\.ts/ (it shares testDir ./tests/specs/admin with admin-access and admin-account-flows), and is in PERM_CHAIN_ANCHOR because it writes reserved base rows the perm head's test- pre-clear deletes and its pages read the settings row every perm setup replaces"
  - "The spec writes only on its reserved rows and its own users, restoring names, images, confirmed (entities and nominations), invitations and editor grants in its hooks; no teardown project"
  - "Personas: project admin and candidate editor through SupabaseAdminClient.forceRegisterAdmin / forceRegisterUser, the other project's admin through new SupabaseAdminClient(undefined, undefined, OTHER_PROJECT_ID); the identity-provider account is created as identity-callback creates one (placeholder address 010190-123X@bank-auth.placeholder, no password, app_metadata identity_provider 'signicat-ftn', identity_match_prop 'sub', identity_match_value '010190-123X') and holds the editor grant on ca-admin-contestants-idp"
  - "Every new nomination states confirmed: false explicitly: the dev-seed writer defaults an unstated confirmed to true on nominations as on entities"
  - "The reserved-rows dataset test sits in a describe of its own with no hooks, so in a red run its body executes and fails on its own assertion; the persona test is in the serial describe whose beforeAll needs the reserved rows"
  - "This plan's base-dataset change is covered in the browser by 208-06's perm-closed-project covering run; 208-06 records that git log 4a4e2b3e7..HEAD -- packages/dev-seed/src/templates/e2e/base.ts lists no other commit"
metrics:
  duration: "~25 min"
  completed: 2026-12-02
  tasks: 2
  files: 7
---

# Phase 208 Plan 02: E2E foundation for the admin contestant tests Summary

This plan lays the E2E foundation for the admin contestant tests. The base dataset now has five unconfirmed candidates and one unconfirmed organization reserved for these tests, each with unconfirmed nominations (or none). A new `admin-contestants` Playwright project and its fixture create four personas, and both of its `dataset:` tests are green.

## What was built

- **Task 1, the reserved base rows (`4a4e2b3e7`):**
  - Five candidates were added, each `confirmed: false`:
    - `ca-admin-contestants-a` (Listed Contestant Alpha, sort 27): nominations `801` in EL-Reg / CO-Reg-N under `nom-reg-n-or-aa`, and `802` in EL-Mun / CO-Mun-NE.
    - `-b` (Bravo, 28): `803` in CO-Mun-NE and `804` in CO-Mun-NW.
    - `-c` (Charlie, 29): an external id and no nomination.
    - `-fix` (Fixable Contestant Delta, 35): `805` in EL-Reg / CO-Reg-S.
    - `-idp` (Banked Contestant Echo, 36): no nomination.
  - Organization `or-admin-contestants` ("Admin Contestants Party" / "ACP", sort 8): nomination `806` in EL-Reg / CO-Reg-N under `nom-reg-n-al-a`. That is the AL-A nomination base.ts already has in that contest.
  - Each of the six nominations states `confirmed: false`. Each row has a comment in the `ca-admin-flows` style, and the header naming list names the new stems.
  - The free candidate sort orders used were 27, 28, 29, 35 and 36. 30-34 are taken by the CO-Mun-NE candidates.
  - `base.test.ts` changes:
    - Both "only rows that state confirmed" lists now include the new rows.
    - A new describe pins the new rows' shape: unconfirmed, no answers or organization, the six nominations unconfirmed with symbols 801-806 (no other nomination reaches 801), A, B, Fix, C and Idp nominated as listed above, and the organization under AL-A.
- **Task 2, the project, data module, fixture and spec (`35b4ea1fb`):**
  - The project entry comes after `admin-account-flows`, with its `// admin-contestants — LEAF.` paragraph.
  - `'admin-contestants'` is in `PERM_CHAIN_ANCHOR`, and the anchor's doc block has a paragraph for it. The default-run project list in the file's header doc also names it.
  - The spec has the header block, the empty session and the two `dataset:` tests. Its afterAll asserts `{ users: 0, grants: 0, invitations: 0 }`.

## Voter-facing counts checked (Task 1)

- `git grep -nE "toHaveCount\((1[0-9]|2[0-9]|3[0-9])\)" -- tests/tests/specs` finds one hit, `voter-journey.spec.ts:999` (`cards` 13). That count is of anonymous voter results, and an unconfirmed entity or nomination never reaches them.
- No spec counts base rows by an external-id prefix through the service role. Election symbols 801-806 collide with none in use: the highest elsewhere is 32, and the perm specs use 7, 8 and 42 in their own datasets.

## Commands run

- `cd packages/dev-seed && yarn vitest run`: 74 files, 1165 tests, green. It was 1156 before this plan: 1 test name changed, 9 tests were added, and the 2 tests that failed on the new rows were updated.
- `yarn typecheck:tests`: exit 0. `npx vitest run --config tests/vitest.config.ts tests/tests/utils/invitationConstants.test.ts`: 2/2 (the new prefix collides with no other).
- `cd tests && npx eslint tests/specs/admin/admin-contestants.spec.ts tests/fixtures/admin/adminContestants.fixture.ts tests/utils/adminContestantsData.ts`: exit 0. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `npx playwright test --list --project admin-contestants`: only the spec's 2 tests, plus `data-setup-base` and `data-teardown-base`.
  - `--project admin-account-flows`: no test from the new spec.
  - `--project admin-access`: no test from the new spec under `[admin-access]`. `admin-access` pulls in the perm chain and so `PERM_CHAIN_ANCHOR`, so the 2 tests do appear in that listing, but only as the `[admin-contestants]` dependency project, as every other anchor member does.
- The comment-hygiene grep of the plan's added lines (`packages` and `tests`, including the new files) prints nothing. `yarn assert:comment-hygiene` reports 0 violations, and `node scripts/assert-a11y-scan-wiring.mjs` reports 0 violations.

## Browser proof

The DB check is `tests/e2e-runs/208-db-check.sh`, from 208-01.

- **Red:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/208-02-red.sh`, started 2026-12-02T19:34:06Z, 51 s, script exit 1.
  - The script (git-ignored) sets `F=("packages/dev-seed/src/templates/e2e/base.ts")` and `FIRST=LAST=4a4e2b3e7`, sets the restore trap, reverse-applies `git diff "$FIRST^" "$LAST" -- "${F[@]}"`, runs the DB check, then runs `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-02-red --no-db-reset --no-watch --project admin-contestants --grep 'dataset:'`.
  - Result: 2 failed, 2 passed (the two setups). The run is not void.
    - `dataset: the reserved contestants are seeded unconfirmed…` failed on its own assertion (`test-e2e-base-ca-admin-contestants-a`, received `undefined`).
    - `dataset: the personas exist…` failed in `beforeAll`, at `restoreReservedRows: no candidate with external_id test-e2e-base-ca-admin-contestants-a`.
  - Afterwards, `git status --porcelain -- apps packages tests` printed nothing.
- **Green:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-02-admin-contestants --no-db-reset --no-watch --project admin-contestants'`, started 2026-12-02T19:35:07Z, 47 s.
  - Wrapper exit 0, head `35b4ea1fb`, 4 passed (the 2 tests and the 2 setups), 0 failed, 0 did not run, no void marker.
  - The tree was clean at start, and no red window was open.

## Test-count deltas (against `merge-kit3-full`, 872)

- 208-01 and 208-03 add no E2E test.
- This plan: `admin-contestants` +2 (new project). Every other project +0.
- Expected at phase end from the plans so far: 874.
- Title pins:
  - `the reserved contestants › dataset: the reserved contestants are seeded unconfirmed, with their nominations`
  - `the Admin App's contestant management › dataset: the personas exist and the identity-provider account carries its identifier`
- The base-dataset change reaches every project that seeds `e2e/base`. Its browser proof is 208-06's `perm-closed-project` covering run (decided in the plan).

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] The persona test cannot pass in the red run**
- **Found during:** Task 2 (red design)
- **Issue:** The plan expected the persona `dataset:` test to pass as the red run's control while the reserved rows are absent. Its `beforeAll` cannot finish without them: the candidate persona's editor grant is on `ca-admin-contestants-fix`, the identity-provider account's is on `-idp`, and `restoreReservedRows` writes those rows. Making the hooks tolerate missing rows would hide a broken dataset.
- **Fix:** The reserved-rows test was moved into its own describe with no hooks. In the red run its body executes and fails on its own assertion, which proves the spec bodies ran against a live server, and the persona test fails in `beforeAll`, naming the missing row. The green run passes both.
- **Files modified:** `tests/tests/specs/admin/admin-contestants.spec.ts`
- **Commit:** `35b4ea1fb`

**2. [Rule 2 - Convention] The address prefix joins `INVITATION_ADDRESS_PREFIXES`**
- **Found during:** Task 2
- **Issue:** `tests/README.md` requires every spec address prefix to join `INVITATION_ADDRESS_PREFIXES`, whose unit test guards against one prefix being the start of another.
- **Fix:** `ADMIN_CONTESTANTS_ADDRESS_PREFIX = 'e2e-admin-contestants-'` is declared in `tests/tests/utils/invitationConstants.ts` and re-exported by `adminContestantsData.ts`. `invitationConstants.ts` is outside the plan's file list.
- **Commit:** `35b4ea1fb`

**3. [Rule 1 - Correctness] The identity-provider persona has no password**
- **Found during:** Task 2
- **Issue:** The plan listed every persona "with email and password". `identity-callback` creates such an account by invite, with no password (its flow-conformance test forbids `createUser` there).
- **Fix:** `idpUser` is `{ email, matchValue }` and is created with `auth.admin.createUser({ email, email_confirm: true, app_metadata })`, with no password. A private `SupabaseAdminClient` subclass in the fixture does this, so `supabaseAdminClient.ts` is unchanged.
- **Commit:** `35b4ea1fb`

**4. [Rule 2] The nominations are restored too**
- `restoreReservedRows` also puts the six reserved nominations back to `confirmed: false`. It throws if any of the six is missing. `removeEverythingUnderPrefix` also removes every editor grant on a reserved row, and `leftoversUnderPrefix` counts editor grants on reserved rows as `grants`.

## Known Stubs

None. Plans 09 and 10 add page objects to the fixture and their cases to the serial describe.

## Threat surface

There is no new surface. T-208-08: every reserved entity and nomination is unconfirmed, pinned by `base.test.ts` and by the green `dataset:` test. T-208-09: the hooks restore everything and assert there are no leftovers, and the project is in `PERM_CHAIN_ANCHOR`. T-208-10 is accepted: the value is a synthetic code.

## Self-Check: PASSED

- FOUND: tests/tests/specs/admin/admin-contestants.spec.ts, tests/tests/fixtures/admin/adminContestants.fixture.ts, tests/tests/utils/adminContestantsData.ts
- FOUND: commits 4a4e2b3e7, 35b4ea1fb
- FOUND: tests/e2e-runs/208-02-red (exit 1 as designed), tests/e2e-runs/208-02-admin-contestants (exit 0)
