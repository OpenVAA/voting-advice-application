---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 04
subsystem: e2e-tests
tags: [e2e, i18n, layout, 320px, identity-provider, I18N-11]
requires:
  - "206-01: pageGeometry.expectNothingClipped, evidence/206-run-check.py, tests/e2e-runs/206-db-check.sh"
  - "206-02: localePath, expectDocumentLocale, contestantRegisterPage.open(locale)"
  - "206-03: the per-locale group pattern, the covering map"
provides:
  - "contestant-identity-provider 48 tests: the returning identity's pending-address view and the new party's view at 320 px in fi and sv, each asserting nothing clipped"
  - "identityProviderFlow.startIdentityProviderFlow waits for the locale's document lang after the provider's round trip; registerWithIdentityProvider takes a locale"
  - "contestantIdentityProviderGate.expectAwaitingAddress(address, locale)"
  - "a red-run plant scoped by project name (evidence/206-04-red-2.sh), for a project whose closure holds other planted steps"
affects: [206-06, 206-10, 206-11, every consumer of identityProviderFlow.fixture.ts]
tech-stack:
  added: []
  patterns:
    - "a red plant in a shared fixture is gated on test.info().project.name when the target project's closure runs the same step in another project"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-04-runs.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-04-red.sh
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-04-red-2.sh
  modified:
    - tests/tests/fixtures/shared/identityProviderFlow.fixture.ts
    - tests/tests/fixtures/contestant/contestantIdentityProviderGate.fixture.ts
    - tests/tests/specs/contestant/contestant-identity-provider.spec.ts
decisions:
  - "206-04: the fi/sv 320 px tests sit in a describe of their own inside each en twin's parent describe (the pending-address describe and the both-entity-types describe), so the matrix hooks are the twins'"
  - "206-04: the lang poll after the provider's round trip lives in startIdentityProviderFlow (expectDocumentLocale, a no-op for en), so every caller of the flow gets it"
  - "206-04: no CI1 view was clipped unplanted in fi or sv; no screen fix, no string shortened, no covering-map run"
metrics:
  duration: "about 2 h 50 min (three E2E runs of 26, 53 and 55 min)"
  completed: 2026-12-05
  tasks: 2
  files: 6
---

# Phase 206 Plan 04: The identity provider's views at 320 px in Finnish and Swedish Summary

`contestant-identity-provider` grew from 44 to 48 tests. Two views are new under test, each in fi and sv at 320 px: the view a returning identity with a pending address meets, and the view a new party arrives at with every locale of its names shown. Each test reaches its view through the provider's round trip in its locale and asserts page width and `expectNothingClipped`. All four were seen red under a project-scoped clip plant. Unplanted, they pass, so neither view needed a fix: the targeted run `206-04-identity-provider` is 896/896 with `contestant-identity-provider` 48/48.

## What was done

- **Task 1** (`c9a0acc57`):
  - `identityProviderFlow.startIdentityProviderFlow` already opened the registration screen in `options.locale` through `contestantRegisterPage.open(locale)`, which builds the address with `localePath`. After the round trip it now calls `expectDocumentLocale(page, locale)`, which returns at once for en.
  - `RegisterWithIdentityProviderOptions` gets `locale`, passed through to the flow.
  - The spec's `arriveAsNewParty`, `registerWithPendingAddress` and `returnWithPendingAddress` take `locale = 'en'`.
  - `contestantIdentityProviderGate.expectAwaitingAddress(address, locale = 'en')` reads its label from the locale's catalogue, and the unused `awaitingConfirmation` member is gone from the `MESSAGES` cast.
  - Two describes, `the identity provider's views in Finnish and Swedish, 320px wide`, loop over `FIT_LOCALES = ['fi', 'sv']`. Each one sits inside its en twin's parent describe.
  - The spec's docblock (what it covers, and the auth-verification count) is updated.
- **Task 1 red** (`59250eec5`): `206-04-red` was superseded (see Deviations). `206-04-red-2`, run with the project-scoped plant, has the four new tests red at the clip step, 848 green and 0 did not run.
- **Task 2** (`3f6955491`): the green run and the delta table, in `evidence/206-04-runs.md`.

## Checks

| Check | Result |
|---|---|
| `yarn typecheck:tests` | exit 0 |
| eslint on the three touched files | clean (one import order fixed by `--fix`) |
| prettier `--check` on the three files | clean |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn assert:e2e-coverage-tags` | 1016 tests in the default run, 6 of 6 tags have a test |
| `--list --project contestant-identity-provider`, counted by project | 44 → 48; `diff` of the stripped, sorted titles shows 4 added and none changed or removed |
| `206-run-check.py 206-04-runs.md red --red --project contestant-identity-provider=4` | PASS |
| `206-run-check.py 206-04-runs.md green --green --project contestant-identity-provider=48` | PASS |
| `git status --porcelain -- apps packages tests` | empty after each run and at the end |

## E2E

| Run | Head | Result |
|---|---|---|
| `tests/e2e-runs/206-04-red` (unscoped plant; `run-dir red-cascade`) | `c9a0acc57` | exit 1, non-void. 57 of `contestant-entry-phone` failed under the plant and 442 did not run, the 4 new tests among them. **Superseded, not evidence** |
| `tests/e2e-runs/206-04-red-2` (plant scoped to the project; `run-dir red`) | `c9a0acc57` | exit 1, non-void, restore ok. Closure 852: 848 passed, 4 failed (the four new tests, at `pageGeometry.fixture.ts:195` planted), 0 did not run. 52.9 min |
| `tests/e2e-runs/206-04-identity-provider` (`run-dir green`) | `c9a0acc57` | exit 0, non-void, restore ok. 896/896 in 117 projects, 0 failed, flaky, skipped or did not run. `contestant-identity-provider` 48/48, its setup 1/1 and its teardown 1/1. 55.0 min |

**Deltas against `209-full-2` (973):** `contestant-identity-provider` +4 (44 → 48). Every other project of the closure is +0, apart from 206-03's `contestant-entry-phone` +39.
- **Phase total:** 206-01 +0, 206-02 +0, 206-03 +39, 206-04 +4. No 207 plan has a SUMMARY. The total is **+43**, so 973 → 1016 (the default run's `--list` gives 1016).
- **Title pins:** 44 titles unchanged, 4 added (`phone 320 in fi|sv: …`, two per view).
- **`admin-account-flows.spec.ts:161`:** did not recur (25/25 in both the red-2 and the green closures).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The red plant had to be scoped to the project**
- **Found during:** Task 1 red, `206-04-red`
- **Issue:** the `contestant-identity-provider` closure holds 852 tests, `contestant-entry-phone` among them, and `--grep` narrows only the named project. Playwright runs every test of the dependency projects. The unscoped plant therefore failed entry-phone's 57 planted clip steps. That stopped every dependent project, and the four new tests never ran.
- **Fix:** `206-04-red-2.sh` applies the same plant only when `test.info().project.name === 'contestant-identity-provider'`, which also adds `test` to the fixture's import for the duration of the run. The red evidence line is `run-dir red: tests/e2e-runs/206-04-red-2`, and the first run is recorded as `run-dir red-cascade` and superseded. The plan had named `206-04-red` for that line.
- **Commit:** `59250eec5`

**2. [Rule 3 - Test step] `contestantIdentityProviderGate.expectAwaitingAddress` takes a locale**
- **Found during:** Task 1
- **Issue:** the en twin reaches its view and then asserts the address under "Awaiting confirmation". That label was read from the en catalogue, so a fi or sv twin reaching its view "as its twin does" could not pass the step. The fixture is not in `files_modified`.
- **Fix:** a trailing `locale = 'en'`, and the label is read with `messageOf('contestantApp.identityProvider', 'awaitingConfirmation', locale)`. en callers are unchanged.
- **Commit:** `c9a0acc57`

**3. [Plan wording] The plan's `--list` count reads 30, not 48**
- The verify counts `contestant-identity-provider.spec.ts` lines in the list. The project's 14 axe scans are declared by `declareLightAndDarkScans` and are listed at `tests/tests/utils/themedAxeScans.ts`, so that count is 26 before this plan and 30 after. Counted by project (`[contestant-identity-provider]`), the list is 44 before and 48 after. The green run agrees: 48.

**4. [Plan wording] Where the lang poll lives**
- The plan has the flow "start from `localePath(locale)`". `startIdentityProviderFlow` reaches it through `contestantRegisterPage.open(locale)`, so the fixture file has no `localePath(` call of its own. The plan's key-link pattern holds through that delegate rather than textually in `identityProviderFlow.fixture.ts`.
- Likewise the artifact's `contains: "phone 320 in ${locale}"`: the titles are written `phone ${NARROW_PHONE.width} in ${locale}`, as in 206-03's `contestant-entry-phone.spec.ts`. They render to the same text, and `--list` shows `phone 320 in fi|sv`.

## Operator decisions

None. No entry was added to `206-OPERATOR-DECISIONS.md`.

## Requirements

I18N-11 is **not** marked complete. Its own automated coverage is now complete (plans 01, 03 and 04). The phase closes after its review and gap round, so REQUIREMENTS.md stays Pending, as in 206-03.

## Notes for later plans

- **Red runs in deep closures:** a red run for a project at the tail of the perm chain, such as `contestant-identity-provider`, must gate a shared-fixture plant on `test.info().project.name`. Without the gate, the closure's other planted steps fail first and the target does not run (`evidence/206-04-red-2.sh`).
- **Run timing:** a targeted `contestant-identity-provider` run is the 896-test closure and takes about 55 min here. With `--grep` it is 852 tests and about 53 min.
- **Phase-end full run (206-10/11):** the expected deltas against `209-full-2` are `contestant-entry-phone` +39 and `contestant-identity-provider` +4, a total of 1016.
- **Review sheet (206-06):** the CI1 views' fi and sv strings are those named in `206-04-runs.md`'s red table: the gate's titles, the lead for the pending address, the party-name hint and the address prompt. All four fit at 320 px unplanted.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/specs/contestant/contestant-identity-provider.spec.ts (`phone ${NARROW_PHONE.width} in ${locale}` ×2, 4 titles in `--list`)
- FOUND: evidence/206-04-runs.md (`run-dir red`, `red-cascade`, `green`, `209-full-2`), evidence/206-04-red.sh, evidence/206-04-red-2.sh
- FOUND commits: c9a0acc57, 59250eec5, 3f6955491
- `206-run-check.py` red and green: PASS
- `evidence/206-03-shortened.md`: still `none`
